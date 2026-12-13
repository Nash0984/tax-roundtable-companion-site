import { applySet, applyUpdate, readField, type Fields } from "./document-writes";

// A small document database on top of Postgres (Neon). It has the same calls the site uses
// on Cloud Firestore (collection, doc, where, get, set, update, create, delete, transactions,
// bulk writes), so the code that stores guides, counts and settings does not change.
// Every document is one row in the "documents" table: collection, id and a jsonb body.
// A write holds a lock on its document, so two jobs that add one to the same count never
// lose an update.

export interface SqlConnection {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

export interface SqlPool extends SqlConnection {
  /** Runs the work on one connection between BEGIN and COMMIT, and rolls back if it throws. */
  transaction<T>(work: (connection: SqlConnection) => Promise<T>): Promise<T>;
}

/** Error codes match Cloud Firestore's, so code that checks them works on both stores. */
export const NOT_FOUND = 5;
export const ALREADY_EXISTS = 6;

export class DocumentStoreError extends Error {
  constructor(
    message: string,
    readonly code: typeof NOT_FOUND | typeof ALREADY_EXISTS,
  ) {
    super(message);
    this.name = "DocumentStoreError";
  }
}

export interface DocumentSnapshot {
  readonly id: string;
  readonly exists: boolean;
  readonly ref: DocumentReference;
  data(): Fields | undefined;
  get(field: string): unknown;
}

/** A document found by a query always exists, so its data is never undefined. */
export interface QueryDocumentSnapshot extends DocumentSnapshot {
  data(): Fields;
}

export interface QuerySnapshot {
  readonly docs: QueryDocumentSnapshot[];
  readonly size: number;
}

export interface Query {
  where(field: string, operator: "==", value: unknown): Query;
  /** Cloud Firestore uses select() to skip field values. Here every read returns the whole row. */
  select(): Query;
  get(): Promise<QuerySnapshot>;
}

export interface DocumentReference {
  readonly id: string;
  readonly collectionName: string;
  get(): Promise<DocumentSnapshot>;
  set(data: Fields, options?: { merge?: boolean }): Promise<void>;
  update(data: Fields): Promise<void>;
  create(data: Fields): Promise<void>;
  delete(): Promise<void>;
}

export interface CollectionReference extends Query {
  doc(id: string): DocumentReference;
}

export interface Transaction {
  get(reference: DocumentReference): Promise<DocumentSnapshot>;
  update(reference: DocumentReference, data: Fields): Transaction;
}

export interface BulkWriter {
  set(reference: DocumentReference, data: Fields): Promise<void>;
  delete(reference: DocumentReference): Promise<void>;
  close(): Promise<void>;
}

export interface Database {
  collection(name: string): CollectionReference;
  runTransaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T>;
  bulkWriter(): BulkWriter;
}

// --- Rows -------------------------------------------------------------------------------

const lockDocument = (connection: SqlConnection, collection: string, id: string) =>
  connection.query("select pg_advisory_xact_lock(hashtext($1))", [`${collection}/${id}`]);

async function readRow(connection: SqlConnection, collection: string, id: string): Promise<Fields | undefined> {
  const result = await connection.query("select data from documents where collection = $1 and id = $2", [collection, id]);
  return result.rows[0]?.data as Fields | undefined;
}

const writeRow = (connection: SqlConnection, collection: string, id: string, data: Fields) =>
  connection.query(
    `insert into documents (collection, id, data, updated_at) values ($1, $2, $3::jsonb, now())
     on conflict (collection, id) do update set data = excluded.data, updated_at = now()`,
    [collection, id, JSON.stringify(data)],
  );

// Each change below takes the document's lock first, then reads, changes and writes it.

async function setDocument(connection: SqlConnection, reference: DocumentReference, data: Fields, merge: boolean) {
  await lockDocument(connection, reference.collectionName, reference.id);
  const existing = await readRow(connection, reference.collectionName, reference.id);
  await writeRow(connection, reference.collectionName, reference.id, applySet(existing, data, merge, new Date()));
}

async function updateDocument(connection: SqlConnection, reference: DocumentReference, data: Fields) {
  await lockDocument(connection, reference.collectionName, reference.id);
  const existing = await readRow(connection, reference.collectionName, reference.id);
  if (!existing) throw new DocumentStoreError(`No document ${reference.collectionName}/${reference.id} to update.`, NOT_FOUND);
  await writeRow(connection, reference.collectionName, reference.id, applyUpdate(existing, data, new Date()));
}

async function createDocument(connection: SqlConnection, reference: DocumentReference, data: Fields) {
  await lockDocument(connection, reference.collectionName, reference.id);
  if (await readRow(connection, reference.collectionName, reference.id)) {
    throw new DocumentStoreError(`Document ${reference.collectionName}/${reference.id} already exists.`, ALREADY_EXISTS);
  }
  await writeRow(connection, reference.collectionName, reference.id, applySet(undefined, data, false, new Date()));
}

async function deleteDocument(connection: SqlConnection, reference: DocumentReference) {
  await connection.query("delete from documents where collection = $1 and id = $2", [reference.collectionName, reference.id]);
}

/** Runs one after another, so each sees the rows the one before it wrote. */
async function inOrder(steps: (() => Promise<unknown>)[]): Promise<void> {
  await steps.reduce(async (previous, step) => {
    await previous;
    await step();
  }, Promise.resolve());
}

// --- References and snapshots -----------------------------------------------------------

class StoredDocument implements DocumentSnapshot {
  constructor(
    readonly ref: DocumentReference,
    private readonly body: Fields | undefined,
  ) {}
  get id() {
    return this.ref.id;
  }
  get exists() {
    return this.body !== undefined;
  }
  data() {
    return this.body;
  }
  get(field: string) {
    return readField(this.body, field);
  }
}

class StoredReference implements DocumentReference {
  constructor(
    private readonly pool: SqlPool,
    readonly collectionName: string,
    readonly id: string,
  ) {}
  async get() {
    return new StoredDocument(this, await readRow(this.pool, this.collectionName, this.id));
  }
  set(data: Fields, options?: { merge?: boolean }) {
    return this.pool.transaction((connection) => setDocument(connection, this, data, options?.merge === true));
  }
  update(data: Fields) {
    return this.pool.transaction((connection) => updateDocument(connection, this, data));
  }
  create(data: Fields) {
    return this.pool.transaction((connection) => createDocument(connection, this, data));
  }
  delete() {
    return this.pool.transaction((connection) => deleteDocument(connection, this));
  }
}

class StoredQuery implements Query {
  constructor(
    protected readonly pool: SqlPool,
    protected readonly collectionName: string,
    private readonly conditions: Fields = {},
  ) {}
  where(field: string, operator: "==", value: unknown): Query {
    if (operator !== "==") throw new Error(`The Postgres store supports only "==" in where(), not "${operator}".`);
    const condition = field.split(".").reduceRight<unknown>((inner, key) => ({ [key]: inner }), value) as Fields;
    return new StoredQuery(this.pool, this.collectionName, applySet(this.conditions, condition, true, new Date()));
  }
  select(): Query {
    return this;
  }
  async get(): Promise<QuerySnapshot> {
    const result = await this.pool.query("select id, data from documents where collection = $1 and data @> $2::jsonb order by id", [
      this.collectionName,
      JSON.stringify(this.conditions),
    ]);
    const docs = result.rows.map((row) => new StoredDocument(new StoredReference(this.pool, this.collectionName, String(row.id)), row.data as Fields) as QueryDocumentSnapshot);
    return { docs, size: docs.length };
  }
}

class StoredCollection extends StoredQuery implements CollectionReference {
  doc(id: string): DocumentReference {
    return new StoredReference(this.pool, this.collectionName, id);
  }
}

// --- Transactions and bulk writes -------------------------------------------------------

/** Like Cloud Firestore, reads come first and writes run together when the work finishes. */
class StoredTransaction implements Transaction {
  readonly writes: (() => Promise<unknown>)[] = [];
  constructor(private readonly connection: SqlConnection) {}
  async get(reference: DocumentReference) {
    await lockDocument(this.connection, reference.collectionName, reference.id);
    return new StoredDocument(reference, await readRow(this.connection, reference.collectionName, reference.id));
  }
  update(reference: DocumentReference, data: Fields) {
    this.writes.push(() => updateDocument(this.connection, reference, data));
    return this;
  }
}

class StoredBulkWriter implements BulkWriter {
  private readonly operations: ((connection: SqlConnection) => Promise<unknown>)[] = [];
  constructor(private readonly pool: SqlPool) {}
  set(reference: DocumentReference, data: Fields) {
    this.operations.push((connection) => setDocument(connection, reference, data, false));
    return Promise.resolve();
  }
  delete(reference: DocumentReference) {
    this.operations.push((connection) => deleteDocument(connection, reference));
    return Promise.resolve();
  }
  close() {
    return this.pool.transaction((connection) => inOrder(this.operations.map((operation) => () => operation(connection))));
  }
}

export class PostgresDatabase implements Database {
  constructor(private readonly pool: SqlPool) {}
  collection(name: string): CollectionReference {
    return new StoredCollection(this.pool, name);
  }
  runTransaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> {
    return this.pool.transaction(async (connection) => {
      const transaction = new StoredTransaction(connection);
      const result = await work(transaction);
      await inOrder(transaction.writes);
      return result;
    });
  }
  bulkWriter(): BulkWriter {
    return new StoredBulkWriter(this.pool);
  }
}
