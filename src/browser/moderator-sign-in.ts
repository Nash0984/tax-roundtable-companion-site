// Google sign-in for moderators, with the Firebase Authentication web SDK.
// After Google sign-in, the browser sends the ID token to the server once, gets back an
// httpOnly session cookie, and then signs out of the Firebase web SDK (Firebase's
// documented session cookie flow). The site never sees a password.

import { initializeApp } from "firebase/app";
import { GoogleAuthProvider, getAuth, inMemoryPersistence, setPersistence, signInWithPopup, signOut } from "firebase/auth";

const button = document.querySelector<HTMLButtonElement>(".js-google-sign-in");
const result = document.querySelector<HTMLElement>(".js-sign-in-result");

const MESSAGES: Record<string, string> = {
  "not-on-allowlist": "This Google account is not on the moderator list. Ask the site owner to add it, then sign in again.",
  "sign-in-too-old": "That sign-in took too long. Sign in again.",
  "invalid-token": "Google sign-in did not work. Try again.",
  refused: "Google sign-in did not work. Try again.",
};

function say(message: string) {
  if (!result) return;
  result.replaceChildren();
  const paragraph = document.createElement("p");
  paragraph.className = "alert alert-warn";
  paragraph.textContent = message;
  result.append(paragraph);
}

if (button && result) {
  const settings = JSON.parse(button.dataset.firebaseSettings ?? "{}") as { apiKey?: string; authDomain?: string; projectId?: string };
  if (!settings.apiKey || !settings.authDomain) {
    say("Sign-in is not set up yet. The site owner needs to finish the sign-in setup.");
  } else {
    const auth = getAuth(initializeApp(settings));
    button.disabled = false;
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await setPersistence(auth, inMemoryPersistence);
        const credential = await signInWithPopup(auth, new GoogleAuthProvider());
        const idToken = await credential.user.getIdToken();
        const response = await fetch("/api/moderator-session/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        });
        const body = (await response.json().catch(() => ({}))) as { result?: string };
        await signOut(auth);
        if (body.result === "signed-in") {
          location.assign("/admin/");
          return;
        }
        say(MESSAGES[body.result ?? ""] ?? MESSAGES.refused);
      } catch {
        say("Google sign-in was closed or did not finish. Try again.");
      }
      button.disabled = false;
    });
  }
}
