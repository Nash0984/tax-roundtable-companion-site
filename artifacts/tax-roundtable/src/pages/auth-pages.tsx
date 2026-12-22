import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { basePath } from "@/App";
import { Breadcrumbs, SiteShell } from "@/components/content-ui";
import { getAuthBaseUrl, getAuthClient, useAuth } from "@/lib/auth";

function readErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object") {
    const record = err as { message?: unknown; error?: { message?: unknown } };
    if (typeof record.error?.message === "string" && record.error.message.trim()) {
      return record.error.message.trim();
    }
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message.trim();
    }
  }
  return fallback;
}

function VerificationStep({
  email,
  onVerified,
  onBack,
}: {
  email: string;
  onVerified: () => Promise<void>;
  onBack: () => void;
}) {
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    `We sent a 6-digit verification code to ${email}. Enter it below to verify this email address.`,
  );

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${getAuthBaseUrl()}/email-otp/verify-email`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          otp: otp.trim(),
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        setError(readErrorMessage(body, "That verification code was not accepted. Check the code and try again."));
        return;
      }
      await onVerified();
    } catch (err) {
      setError(readErrorMessage(err, "We could not verify that code right now. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    if (resending) return;
    setResending(true);
    setError(null);
    try {
      const response = await fetch(`${getAuthBaseUrl()}/email-otp/send-verification-otp`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          type: "email-verification",
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        setError(readErrorMessage(body, "Could not resend the verification code right now."));
      } else {
        setNotice(`A new verification code was sent to ${email}.`);
      }
    } catch (err) {
      setError(readErrorMessage(err, "Could not resend the verification code right now."));
    } finally {
      setResending(false);
    }
  }

  return (
    <form className="bg-white border border-[#CFD0CA] rounded-xl p-6 w-[440px] max-w-full shadow-sm space-y-4" onSubmit={(e) => void handleVerify(e)}>
      <div>
        <h1 className="text-[#162E51] font-serif text-2xl font-semibold m-0">Verify your email</h1>
        <p className="text-[#565C65] text-sm mt-1">
          Verify the email address associated with your partner account to continue.
        </p>
      </div>
      {notice && (
        <div className="alert alert-info" role="status" aria-live="polite">
          {notice}
        </div>
      )}
      {error && (
        <div className="alert alert-warn" role="alert">
          {error}
        </div>
      )}
      <div className="field">
        <label className="label" htmlFor="verify-otp">Verification code</label>
        <input
          id="verify-otp"
          className="input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          value={otp}
          onChange={(e) => setOtp(e.target.value)}
          placeholder="6-digit code"
        />
      </div>
      <button className="btn w-full" type="submit" disabled={busy}>
        {busy ? "Verifying…" : "Verify and continue"}
      </button>
      <div className="flex items-center justify-between text-sm pt-2 border-t border-[#E4E4DF]">
        <button className="linkbtn" type="button" onClick={() => void handleResend()} disabled={resending}>
          {resending ? "Sending…" : "Resend code"}
        </button>
        <button className="linkbtn" type="button" onClick={onBack}>
          Use a different email
        </button>
      </div>
    </form>
  );
}

export function NeonSignInPage() {
  const [, setLocation] = useLocation();
  const { refreshSession } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerifyEmail, setNeedsVerifyEmail] = useState<string | null>(null);

  async function finishSignIn() {
    await refreshSession();
    setLocation("/calendar/submit/");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await getAuthClient().signIn.email({
        email: email.trim(),
        password,
      });
      if (result.error) {
        const msg = readErrorMessage(result, "Sign-in failed. Check your email and password.");
        if (/verif/i.test(msg) || result.error.code === "EMAIL_NOT_VERIFIED") {
          setNeedsVerifyEmail(email.trim());
          return;
        }
        setError(msg);
        return;
      }
      await finishSignIn();
    } catch (err) {
      setError(readErrorMessage(err, "Sign-in failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    try {
      const callbackURL = `${window.location.origin}${basePath}/calendar/submit/`;
      const result = await getAuthClient().signIn.social({
        provider: "google",
        callbackURL,
      });
      if (result?.error) {
        setError(readErrorMessage(result, "Google sign-in could not start right now."));
      }
    } catch (err) {
      setError(readErrorMessage(err, "Google sign-in could not start right now."));
    }
  }

  return (
    <SiteShell>
      <div className="wrap page signin-box">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Sign in" }]} />
        <div className="flex flex-col items-center py-6">
          {needsVerifyEmail ? (
            <VerificationStep
              email={needsVerifyEmail}
              onVerified={finishSignIn}
              onBack={() => setNeedsVerifyEmail(null)}
            />
          ) : (
            <div className="bg-white border border-[#CFD0CA] rounded-xl p-6 w-[440px] max-w-full shadow-sm space-y-4">
              <div>
                <h1 className="text-[#162E51] font-serif text-2xl font-semibold m-0">
                  Sign in to your partner account
                </h1>
                <p className="text-[#565C65] text-sm mt-1">
                  Sign in with the email address associated with your partner account. Moderator access is checked separately.
                </p>
              </div>
              {error && (
                <div className="alert alert-warn" role="alert">
                  {error}
                </div>
              )}
              <button
                className="btn btn-outline w-full"
                type="button"
                onClick={() => void handleGoogle()}
              >
                Continue with Google
              </button>
              <div className="flex items-center gap-3 text-xs text-[#565C65]" aria-hidden="true">
                <span className="h-px flex-1 bg-[#E4E4DF]" />
                <span>or sign in with email</span>
                <span className="h-px flex-1 bg-[#E4E4DF]" />
              </div>
              <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
                <div className="field">
                  <label className="label" htmlFor="signin-email">Email address</label>
                  <input
                    id="signin-email"
                    className="input"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="signin-password">Password</label>
                  <input
                    id="signin-password"
                    className="input"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <button className="btn w-full" type="submit" disabled={busy}>
                  {busy ? "Signing in…" : "Sign in"}
                </button>
              </form>
              <p className="text-sm text-[#565C65] pt-3 border-t border-[#E4E4DF] m-0">
                Need a partner account?{" "}
                <Link href="/sign-up" className="text-[#005EA2] font-semibold">
                  Create an account
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </SiteShell>
  );
}

export function NeonSignUpPage() {
  const [, setLocation] = useLocation();
  const { refreshSession } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);

  async function finishSignUp() {
    await refreshSession();
    setLocation("/calendar/submit/");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const trimmedEmail = email.trim();
      const result = await getAuthClient().signUp.email({
        name: name.trim() || trimmedEmail.split("@")[0] || "Partner",
        email: trimmedEmail,
        password,
      });
      if (result.error) {
        setError(readErrorMessage(result, "Could not create your account. Check your details and try again."));
        return;
      }
      setVerifyEmail(trimmedEmail);
    } catch (err) {
      setError(readErrorMessage(err, "Could not create your account right now. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    try {
      const callbackURL = `${window.location.origin}${basePath}/calendar/submit/`;
      const result = await getAuthClient().signIn.social({
        provider: "google",
        callbackURL,
      });
      if (result?.error) {
        setError(readErrorMessage(result, "Google sign-up could not start right now."));
      }
    } catch (err) {
      setError(readErrorMessage(err, "Google sign-up could not start right now."));
    }
  }

  return (
    <SiteShell>
      <div className="wrap page signin-box">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Create account" }]} />
        <div className="flex flex-col items-center py-6">
          {verifyEmail ? (
            <VerificationStep
              email={verifyEmail}
              onVerified={finishSignUp}
              onBack={() => setVerifyEmail(null)}
            />
          ) : (
            <div className="bg-white border border-[#CFD0CA] rounded-xl p-6 w-[440px] max-w-full shadow-sm space-y-4">
              <div>
                <h1 className="text-[#162E51] font-serif text-2xl font-semibold m-0">
                  Create a partner account
                </h1>
                <p className="text-[#565C65] text-sm mt-1">
                  Create an account with the email address associated with your partner organization. Access to partner tools is verified separately.
                </p>
              </div>
              {error && (
                <div className="alert alert-warn" role="alert">
                  {error}
                </div>
              )}
              <button
                className="btn btn-outline w-full"
                type="button"
                onClick={() => void handleGoogle()}
              >
                Continue with Google
              </button>
              <div className="flex items-center gap-3 text-xs text-[#565C65]" aria-hidden="true">
                <span className="h-px flex-1 bg-[#E4E4DF]" />
                <span>or create with email</span>
                <span className="h-px flex-1 bg-[#E4E4DF]" />
              </div>
              <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
                <div className="field">
                  <label className="label" htmlFor="signup-name">Name</label>
                  <input
                    id="signup-name"
                    className="input"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="signup-email">Email address</label>
                  <input
                    id="signup-email"
                    className="input"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="signup-password">Password</label>
                  <input
                    id="signup-password"
                    className="input"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <p className="hint">Use at least 8 characters.</p>
                </div>
                <button className="btn w-full" type="submit" disabled={busy}>
                  {busy ? "Creating account…" : "Create account"}
                </button>
              </form>
              <p className="text-sm text-[#565C65] pt-3 border-t border-[#E4E4DF] m-0">
                Already have an account?{" "}
                <Link href="/sign-in" className="text-[#005EA2] font-semibold">
                  Sign in
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </SiteShell>
  );
}
