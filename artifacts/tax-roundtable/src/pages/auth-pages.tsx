import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Breadcrumbs, SiteShell } from "@/components/content-ui";
import { signInWithGoogle, useAuth } from "@/lib/auth";

function readErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object") {
    const record = err as { code?: unknown; message?: unknown };
    if (record.code === "auth/popup-closed-by-user") {
      return "Sign-in was canceled before completing.";
    }
    if (record.code === "auth/unauthorized-domain") {
      return "This domain is still being authorized for Google Sign-In. Please wait a minute and reload.";
    }
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message.trim();
    }
  }
  return fallback;
}

function PartnerGoogleAuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const [, navigate] = useLocation();
  const { user, isSignedIn, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const heading = mode === "sign-in" ? "Partner & Moderator Sign In" : "Create Partner Account";
  const crumb = mode === "sign-in" ? "Sign in" : "Sign up";

  async function handleGoogleSignIn() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      navigate("/calendar");
    } catch (err) {
      setError(readErrorMessage(err, "Google sign-in could not be completed right now."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SiteShell>
      <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: crumb }]} />
      <section className="section">
        <div className="container flex justify-center">
          <div className="bg-white border border-[#CFD0CA] rounded-xl p-6 w-[460px] max-w-full shadow-sm space-y-4">
            <div>
              <h1 className="text-[#162E51] font-serif text-2xl font-semibold m-0">{heading}</h1>
              <p className="text-[#565C65] text-sm mt-1">
                Public guides, forms, corrections, and search require no sign-in. Sign in with the
                Google account matching your Free Tax Prep Roundtable Groups.io email to submit
                partner calendar events or access the moderator desk.
              </p>
            </div>

            {error && (
              <div className="alert alert-warn" role="alert">
                {error}
              </div>
            )}

            {isSignedIn && user ? (
              <div className="space-y-3">
                <div className="alert alert-info" role="status">
                  Signed in as <strong>{user.email}</strong>.
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href="/calendar" className="btn btn-primary">
                    Go to Calendar
                  </Link>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void signOut("/")}
                  >
                    Sign out
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary w-full"
                disabled={busy}
                onClick={() => void handleGoogleSignIn()}
              >
                {busy ? "Signing in…" : "Continue with Google"}
              </button>
            )}
          </div>
        </div>
      </section>
    </SiteShell>
  );
}

export function NeonSignInPage() {
  return <PartnerGoogleAuthPage mode="sign-in" />;
}

export function NeonSignUpPage() {
  return <PartnerGoogleAuthPage mode="sign-up" />;
}
