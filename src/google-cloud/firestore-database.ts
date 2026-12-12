import { applicationDefault, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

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

export function getDatabase(): Firestore {
  if (!database) {
    database = getFirestore(getFirebaseAdminApp());
    database.settings({ ignoreUndefinedProperties: true });
  }
  return database;
}

/** Firestore collection names. Each one is described in docs/automation.md and firestore.rules. */
export const COLLECTIONS = {
  guides: "guides",
  topicSignals: "topicSignals",
  guideSuggestions: "guideSuggestions",
  sourceChecks: "sourceChecks",
  errata: "errata",
  files: "files",
  members: "members",
  siteStatus: "siteStatus",
  automationState: "automationState",
} as const;
