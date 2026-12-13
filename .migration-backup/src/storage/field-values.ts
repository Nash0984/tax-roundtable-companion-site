import { FieldValue as FirestoreFieldValue } from "firebase-admin/firestore";

// Write instructions that need the value already stored: add one, add to a list, stamp the time.
// Cloud Firestore has its own versions. The Postgres store (Neon) has the plain classes below,
// and `applyWrite` in document-writes.ts resolves them while it holds the row lock.

export class Increment {
  constructor(readonly by: number) {}
}

export class ArrayUnion {
  constructor(readonly items: unknown[]) {}
}

export class ServerTimestamp {}

/** True when the site stores its data in Postgres (Neon). DATABASE_URL turns it on. */
export function usesPostgres(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export const FieldValue = {
  increment: (by: number): unknown => (usesPostgres() ? new Increment(by) : FirestoreFieldValue.increment(by)),
  arrayUnion: (...items: unknown[]): unknown => (usesPostgres() ? new ArrayUnion(items) : FirestoreFieldValue.arrayUnion(...items)),
  serverTimestamp: (): unknown => (usesPostgres() ? new ServerTimestamp() : FirestoreFieldValue.serverTimestamp()),
};
