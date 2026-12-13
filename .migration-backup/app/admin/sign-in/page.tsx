import type { Metadata } from "next";
import { connection } from "next/server";
import { SitePage } from "@/page-parts/site-page";
import { usesSampleContent } from "@/site-content/load-site-content";

export const metadata: Metadata = { title: "Moderator sign-in", robots: { index: false, follow: false } };

// The Firebase web settings below are public by design (Firebase documents them as safe to
// share). They are read when the page is requested, so one built image works in any project.
export default async function ModeratorSignInPage() {
  const sample = usesSampleContent();
  // Read the settings at request time, not at build time.
  if (!sample) await connection();
  const firebaseSettings = sample
    ? null
    : {
        apiKey: process.env.FIREBASE_WEB_API_KEY ?? "",
        authDomain: process.env.FIREBASE_AUTH_DOMAIN ?? "",
        projectId: process.env.GOOGLE_CLOUD_PROJECT ?? "",
      };

  return (
    <SitePage section="admin">
      <div className="wrap page signin-box">
        <h1>Moderator sign-in</h1>
        {sample ? (
          <p>
            This copy of the site uses sample content, so there is nothing to sign in to. See the <a href="/admin/">read-only sample</a>{" "}
            of the moderator desk.
          </p>
        ) : (
          <>
            <p>Moderators sign in with the Google account on the moderator list.</p>
            <div className="js-sign-in-result" role="status" aria-live="polite" />
            <button className="btn btn-lg js-google-sign-in" type="button" data-firebase-settings={JSON.stringify(firebaseSettings)} disabled>
              Sign in with Google
            </button>
            <noscript>
              <p>Signing in needs JavaScript. Turn it on in your browser, then reload this page.</p>
            </noscript>
            <script src="/moderator-sign-in.js" defer />
          </>
        )}
      </div>
    </SitePage>
  );
}
