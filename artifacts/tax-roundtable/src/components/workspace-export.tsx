import { useEffect, useState, type ReactNode } from "react";
import {
  clearAccessToken,
  fetchWorkspaceApi,
  getAccessToken,
  hasValidAccessToken,
  isWorkspaceAuthConfigured,
  loadGoogleSignIn,
} from "@/services/googleAuth";

export function GoogleAuthorizeButton({
  onClick,
  label = "Authorize Google Workspace",
  disabled = false,
}: {
  onClick: () => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="gsi-material-button"
    >
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        width="18"
        height="18"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export interface CalendarInsertPayload {
  summary: string;
  description?: string;
  location?: string;
  startsAt: string;
  endsAt?: string | null;
  timeZone?: string;
}

export async function addEventToGoogleCalendar(
  event: CalendarInsertPayload,
): Promise<{ htmlLink?: string }> {
  const startMs = Date.parse(event.startsAt);
  const endMs = event.endsAt ? Date.parse(event.endsAt) : startMs + 60 * 60 * 1000;
  const startIso = Number.isFinite(startMs) ? new Date(startMs).toISOString() : event.startsAt;
  const endIso = Number.isFinite(endMs)
    ? new Date(Math.max(endMs, startMs + 15 * 60 * 1000)).toISOString()
    : startIso;

  return fetchWorkspaceApi<{ htmlLink?: string }>(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    {
      method: "POST",
      body: JSON.stringify({
        summary: event.summary,
        description: event.description || undefined,
        location: event.location || undefined,
        start: {
          dateTime: startIso,
          ...(event.timeZone ? { timeZone: event.timeZone } : {}),
        },
        end: {
          dateTime: endIso,
          ...(event.timeZone ? { timeZone: event.timeZone } : {}),
        },
      }),
    },
    { interactive: true },
  );
}

export async function exportFiguresToGoogleSheet(
  title: string,
  rows: string[][],
): Promise<{ spreadsheetUrl: string }> {
  const created = await fetchWorkspaceApi<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    "https://sheets.googleapis.com/v4/spreadsheets",
    {
      method: "POST",
      body: JSON.stringify({
        properties: { title },
      }),
    },
    { interactive: true },
  );

  const id = encodeURIComponent(created.spreadsheetId);
  const sheetTitle = created.sheets?.[0]?.properties?.title;
  const range = sheetTitle
    ? `'${sheetTitle.replace(/'/g, "''")}'!A1`
    : "A1";

  await fetchWorkspaceApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      body: JSON.stringify({
        values: rows,
      }),
    },
    { interactive: true },
  );

  return {
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
  };
}

export function WorkspaceConfirmDialog({
  open,
  title,
  actionLabel,
  targetName,
  itemCountLabel,
  details,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  actionLabel: string;
  targetName: string;
  itemCountLabel: string;
  details?: ReactNode;
  onConfirm: () => Promise<{ url?: string; linkLabel?: string; message: string }>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(() => !hasValidAccessToken());
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ url?: string; linkLabel?: string; message: string } | null>(null);
  const configured = isWorkspaceAuthConfigured();

  useEffect(() => {
    if (!open) return;
    setError(null);
    setResult(null);
    setNeedsAuth(!hasValidAccessToken());
    // Load Google's script now, so the sign-in window opens at once on the click.
    // If it fails, the click tries again and shows the reason.
    if (isWorkspaceAuthConfigured()) void loadGoogleSignIn().catch(() => undefined);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  async function handleAuthorize() {
    setError(null);
    setBusy(true);
    try {
      await getAccessToken({ interactive: true });
      setNeedsAuth(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not authorize Google Workspace.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    setError(null);
    setBusy(true);
    try {
      const outcome = await onConfirm();
      setResult(outcome);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Workspace request failed.";
      if (msg.includes("401")) {
        clearAccessToken();
        setNeedsAuth(true);
      }
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="workspace-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="workspace-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-modal-title"
      >
        <h2 id="workspace-modal-title">{title}</h2>
        <p className="small muted">
          <strong>Action:</strong> {actionLabel}
        </p>
        <p className="small">
          <strong>Target:</strong> {targetName}
        </p>
        <p className="small">
          <strong>Items affected:</strong> {itemCountLabel}
        </p>
        {details}

        {!configured && (
          <div className="alert alert-warn" role="alert">
            Google Workspace export isn&apos;t enabled on this site yet.
          </div>
        )}

        {error && (
          <div className="alert alert-warn" role="alert">
            {error}
          </div>
        )}

        {result && (
          <div className="alert alert-ok" role="status">
            <p>{result.message}</p>
            {result.url && (
              <p>
                <a href={result.url} target="_blank" rel="noopener noreferrer">
                  {result.linkLabel || "Open in Google Workspace"} <span className="sr-only">(opens in a new tab)</span>
                </a>
              </p>
            )}
          </div>
        )}

        <div className="workspace-modal-actions">
          {!result && configured && needsAuth && (
            <GoogleAuthorizeButton
              onClick={() => void handleAuthorize()}
              disabled={busy}
              label={busy ? "Authorizing…" : "Authorize Google Workspace"}
            />
          )}
          {!result && configured && !needsAuth && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => void handleConfirm()}
            >
              {busy ? "Working…" : "Confirm"}
            </button>
          )}
          <button
            type="button"
            className="btn btn-outline"
            disabled={busy}
            onClick={onClose}
          >
            {result ? "Done" : "Cancel"}
          </button>
        </div>
      </div>
    </div>
  );
}
