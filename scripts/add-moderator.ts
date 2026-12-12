// Adds a Google account to the moderator allowlist (the "members" collection).
//   GOOGLE_CLOUD_PROJECT=your-project npm run moderators:add -- someone@example.org
// To remove someone, set "active" to false on their document in the Firebase console.

import { FieldValue } from "firebase-admin/firestore";
import { COLLECTIONS, getDatabase } from "../src/google-cloud/firestore-database";

async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!/^[^@\s]{1,64}@[^@\s.]+(?:\.[^@\s.]+)+$/.test(email)) throw new Error("Give the moderator's Google account email address.");
  await getDatabase().collection(COLLECTIONS.members).doc(email).set({ active: true, role: "moderator", addedAt: FieldValue.serverTimestamp() }, { merge: true });
  console.log("Added to the moderator allowlist.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
