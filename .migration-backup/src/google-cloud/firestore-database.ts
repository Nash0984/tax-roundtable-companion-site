import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { Database } from "@/storage/document-database";
import { readServiceAccountKey } from "./service-account-key";

// One Firebase Admin app per process. On Cloud Run it signs in as the service's own
// service account (Application Default Credentials), so no key is needed. On any other host,
// set FIREBASE_SERVICE_ACCOUNT_JSON to a service account key.

export function getFirebaseAdminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const key = readServiceAccountKey(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  return initializeApp({
    credential: key ? cert({ projectId: key.projectId, clientEmail: key.clientEmail, privateKey: key.privateKey }) : applicationDefault(),
    projectId: key?.projectId ?? process.env.GOOGLE_CLOUD_PROJECT,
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
