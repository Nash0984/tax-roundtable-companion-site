import { applicationDefault, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { Database } from "@/storage/document-database";

// One Firebase Admin app per process. On Cloud Run it signs in as the service's own
// service account (Application Default Credentials), so no key file is needed.

export function getFirebaseAdminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  return initializeApp({
    credential: applicationDefault(),
    projectId: process.env.GOOGLE_CLOUD_PROJECT,
    storageBucket: process.env.SHARED_FILES_BUCKET,
  });
}

let database: Firestore | undefined;

/**
 * The Firestore database as the Database type the rest of the site uses. Firestore has the same
 * calls (collection, doc, where, get, set, update, create, delete, transactions, bulk writes).
 */
export function getFirestoreDatabase(): Database {
  if (!database) {
    database = getFirestore(getFirebaseAdminApp());
    database.settings({ ignoreUndefinedProperties: true });
  }
  return database as unknown as Database;
}
