declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (res: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type: string; message?: string }) => void;
          }) => { requestAccessToken: (cfg?: { prompt?: string }) => void };
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export const SCOPES: string[] = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
];

const DEFAULT_EXPIRY_S = 3599;
const EXPIRY_BUFFER_S = 300;
const AUTH_TIMEOUT_MS = 60_000;

let tokenClient: { requestAccessToken: (cfg?: { prompt?: string }) => void } | null = null;
let inFlightRequest: Promise<string> | null = null;
let authInitialized = false;
// In-memory only: NEVER localStorage, sessionStorage, or IndexedDB.
let cachedAccessToken: string | null = null;
let tokenExpiryTime: number | null = null;
let pendingResolve: ((token: string) => void) | null = null;
let pendingReject: ((err: Error) => void) | null = null;

function resolveClientId(): string {
  return (
    import.meta.env?.VITE_GOOGLE_CLIENT_ID ||
    (typeof process !== "undefined" ? process.env?.GOOGLE_CLIENT_ID : "") ||
    ""
  );
}

export function isWorkspaceAuthConfigured(): boolean {
  const id = resolveClientId().trim();
  return Boolean(id && !id.startsWith("YOUR_CLIENT_ID"));
}

export function setAccessToken(token: string, expiresInSeconds = DEFAULT_EXPIRY_S): void {
  cachedAccessToken = token;
  tokenExpiryTime = Date.now() + (expiresInSeconds - EXPIRY_BUFFER_S) * 1000;
}

const SIGN_IN_SCRIPT = "https://accounts.google.com/gsi/client";
let scriptLoad: Promise<void> | null = null;

/** Loads Google's sign-in script the first time it is needed, so other pages never contact Google. */
export function loadGoogleSignIn(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  scriptLoad ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SIGN_IN_SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoad = null;
      reject(new Error("Google sign-in could not load. Check the connection and try again."));
    };
    document.head.append(script);
  });
  return scriptLoad;
}

export function initGoogleAuth(clientId = resolveClientId()): void {
  if (authInitialized || typeof window === "undefined" || !window.google?.accounts?.oauth2) return;
  if (!clientId || clientId.startsWith("YOUR_CLIENT_ID")) {
    return;
  }

  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: SCOPES.join(" "),
    callback: (res) => {
      const [resolve, reject] = [pendingResolve, pendingReject];
      pendingResolve = pendingReject = null;
      if (res.error) return reject?.(new Error(res.error_description || res.error));
      if (!res.access_token) return reject?.(new Error("No access_token returned by GSI."));
      if (!resolve) return;
      setAccessToken(res.access_token, res.expires_in || DEFAULT_EXPIRY_S);
      resolve(res.access_token);
    },
    error_callback: (err) => {
      const reject = pendingReject;
      pendingResolve = pendingReject = null;
      reject?.(new Error(err.message || err.type || "popup_closed_or_blocked"));
    },
  });
  authInitialized = true;
}

export function hasValidAccessToken(): boolean {
  return Boolean(cachedAccessToken && tokenExpiryTime && Date.now() < tokenExpiryTime);
}

export function clearAccessToken(): void {
  cachedAccessToken = tokenExpiryTime = null;
  const reject = pendingReject;
  pendingResolve = pendingReject = inFlightRequest = null;
  reject?.(new Error("Authentication cleared"));
}

export function revokeAccessToken(): void {
  const token = cachedAccessToken;
  clearAccessToken();
  if (token && typeof window !== "undefined" && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(token, () => {});
  }
}

export async function getAccessToken(
  options: { interactive?: boolean; prompt?: string } = { interactive: true },
): Promise<string> {
  if (hasValidAccessToken() && cachedAccessToken) return cachedAccessToken;
  if (!options.interactive) throw new Error("Not authenticated");
  if (!authInitialized && isWorkspaceAuthConfigured()) {
    await loadGoogleSignIn();
    initGoogleAuth();
  }
  if (!tokenClient) {
    throw new Error(
      "Google Workspace sign-in is not configured (missing VITE_GOOGLE_CLIENT_ID or GSI script).",
    );
  }
  if (inFlightRequest) return inFlightRequest;

  const client = tokenClient;
  inFlightRequest = new Promise<string>((resolve, reject) => {
    const tid = window.setTimeout(() => {
      if (!pendingReject) return;
      pendingResolve = pendingReject = inFlightRequest = null;
      reject(new Error("timeout: Google authorization popup timed out."));
    }, AUTH_TIMEOUT_MS);

    pendingResolve = (t) => {
      window.clearTimeout(tid);
      inFlightRequest = null;
      resolve(t);
    };
    pendingReject = (e) => {
      window.clearTimeout(tid);
      inFlightRequest = null;
      reject(e);
    };
    try {
      client.requestAccessToken(options.prompt !== undefined ? { prompt: options.prompt } : {});
    } catch (err) {
      window.clearTimeout(tid);
      pendingResolve = pendingReject = inFlightRequest = null;
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
  return inFlightRequest;
}

export async function fetchWorkspaceApi<T = unknown>(
  url: string,
  init: RequestInit = {},
  options: { interactive?: boolean } = { interactive: true },
): Promise<T> {
  const token = await getAccessToken({ interactive: options.interactive });
  const headers = new Headers(init.headers || {});
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearAccessToken();
    throw new Error("401 Unauthorized: Google Workspace session expired. Please authorize again.");
  }
  if (!res.ok) {
    throw new Error(
      `Google Workspace API Error (${res.status}): ${(await res.text()) || res.statusText}`,
    );
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}
