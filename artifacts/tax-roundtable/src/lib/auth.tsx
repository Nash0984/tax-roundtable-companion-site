import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { FirebaseOptions } from "firebase/app";
import type { Auth, User } from "firebase/auth";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { clearAccessToken } from "@/services/googleAuth";
const firebaseConfigModules =
  typeof import.meta.glob === "function"
    ? import.meta.glob<{
        default?: FirebaseOptions & {
          apiKey?: string;
          projectId?: string;
          appId?: string;
          authDomain?: string;
          storageBucket?: string;
          messagingSenderId?: string;
        };
      }>("../../../../firebase-applet-config.json", { eager: true })
    : {};
const firebaseAppletConfig = Object.values(firebaseConfigModules)[0]?.default;

export interface AuthUser {
  id: string;
  email: string;
  name?: string | null;
  emailVerified: boolean;
}

/**
 * Public pages never need Firebase, so the SDK is loaded on demand. A small
 * localStorage hint remembers that someone signed in on this browser, which
 * lets returning moderators restore their session without loading Firebase
 * for every anonymous visitor.
 */
const SIGNED_IN_HINT_KEY = "roundtable.auth.signedIn";
const AUTH_PATH_PREFIXES = ["/admin", "/sign-in", "/sign-up", "/calendar/submit"];

type FirebaseModules = [typeof import("firebase/app"), typeof import("firebase/auth")];

let cachedModulesPromise: Promise<FirebaseModules> | null = null;
let cachedAuthPromise: Promise<Auth | null> | null = null;
let cachedAuthInstance: Auth | null = null;

function loadFirebaseModules(): Promise<FirebaseModules> {
  if (!cachedModulesPromise) {
    cachedModulesPromise = Promise.all([import("firebase/app"), import("firebase/auth")]);
    cachedModulesPromise.catch(() => {
      cachedModulesPromise = null;
    });
  }
  return cachedModulesPromise;
}

function readSignedInHint(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIGNED_IN_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

function writeSignedInHint(signedIn: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (signedIn) {
      window.localStorage.setItem(SIGNED_IN_HINT_KEY, "1");
    } else {
      window.localStorage.removeItem(SIGNED_IN_HINT_KEY);
    }
  } catch {
    // Storage can be blocked (private mode); sign-in still works for this page.
  }
}

export function isAuthPath(pathname: string): boolean {
  return AUTH_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function readBuildTimeFirebaseConfig(): FirebaseOptions | null {
  if (
    firebaseAppletConfig?.apiKey &&
    firebaseAppletConfig?.projectId &&
    firebaseAppletConfig?.appId
  ) {
    return {
      apiKey: firebaseAppletConfig.apiKey,
      authDomain: firebaseAppletConfig.authDomain || `${firebaseAppletConfig.projectId}.firebaseapp.com`,
      projectId: firebaseAppletConfig.projectId,
      storageBucket:
        firebaseAppletConfig.storageBucket || `${firebaseAppletConfig.projectId}.firebasestorage.app`,
      messagingSenderId: firebaseAppletConfig.messagingSenderId || "",
      appId: firebaseAppletConfig.appId,
    };
  }
  return null;
}

function getAuthConfigUrl(): string {
  const base = (import.meta.env.BASE_URL || "/").endsWith("/")
    ? import.meta.env.BASE_URL || "/"
    : `${import.meta.env.BASE_URL}/`;
  return `${base}api/auth/config`;
}

async function resolveFirebaseAuth(): Promise<Auth | null> {
  if (cachedAuthInstance) return cachedAuthInstance;
  if (typeof window === "undefined") return null;

  if (!cachedAuthPromise) {
    cachedAuthPromise = (async () => {
      let config = readBuildTimeFirebaseConfig();
      if (!config) {
        try {
          const res = await fetch(getAuthConfigUrl(), {
            headers: { Accept: "application/json" },
          });
          if (!res.ok) return null;
          const payload = (await res.json()) as Partial<FirebaseOptions> | null;
          if (payload?.apiKey && payload?.projectId && payload?.appId) {
            config = payload as FirebaseOptions;
          }
        } catch {
          return null;
        }
      }
      if (!config) return null;
      const [{ getApp, getApps, initializeApp }, { getAuth }] = await loadFirebaseModules();
      const app = getApps().length > 0 ? getApp() : initializeApp(config);
      cachedAuthInstance = getAuth(app);
      return cachedAuthInstance;
    })();
    cachedAuthPromise.catch(() => {
      cachedAuthPromise = null;
    });
  }

  return cachedAuthPromise;
}

function currentPathname(): string {
  if (typeof window === "undefined") return "/";
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  const path = window.location.pathname;
  return base && path.startsWith(base) ? path.slice(base.length) || "/" : path;
}

export async function getAuthIdToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  // Anonymous visitors never load Firebase just to learn they have no token.
  if (
    !cachedAuthInstance &&
    !cachedAuthPromise &&
    !readSignedInHint() &&
    !isAuthPath(currentPathname())
  ) {
    return null;
  }
  try {
    const auth = cachedAuthInstance ?? (await resolveFirebaseAuth());
    if (!auth) return null;
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<AuthUser | null> {
  const auth = await resolveFirebaseAuth();
  if (!auth) {
    throw new Error("Sign-in is not configured on this server yet.");
  }
  const [, { GoogleAuthProvider, signInWithPopup }] = await loadFirebaseModules();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  writeSignedInHint(true);
  return mapFirebaseUser(cred.user);
}

function mapFirebaseUser(user: User | null): AuthUser | null {
  if (!user) return null;
  return {
    id: user.uid,
    email: user.email ?? "",
    name: user.displayName ?? null,
    emailVerified: user.emailVerified,
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isSignedIn: boolean;
  refreshSession: () => Promise<AuthUser | null>;
  signOut: (redirectTo?: string) => Promise<void>;
  activate: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: false,
  isSignedIn: false,
  refreshSession: async () => null,
  signOut: async () => {},
  activate: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [location] = useLocation();
  const [requested, setRequested] = useState(false);
  const active = requested || readSignedInHint() || isAuthPath(location);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(active);
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  const syncUser = useCallback(
    (nextUser: AuthUser | null) => {
      const nextId = nextUser?.id ?? null;
      if (!nextUser) {
        clearAccessToken();
      }
      writeSignedInHint(Boolean(nextUser));
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== nextId) {
        queryClient.clear();
      }
      prevUserIdRef.current = nextId;
      setUser(nextUser);
    },
    [queryClient],
  );

  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const auth = await resolveFirebaseAuth();
      const current = auth?.currentUser ?? null;
      if (current) {
        await current.reload();
        await current.getIdToken(true);
      }
      const mapped = mapFirebaseUser(auth?.currentUser ?? null);
      syncUser(mapped);
      return mapped;
    } catch {
      syncUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [syncUser]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    setIsLoading(true);

    void Promise.all([resolveFirebaseAuth(), loadFirebaseModules()])
      .then(([auth, [, { onAuthStateChanged }]]) => {
        if (cancelled) return;
        if (!auth) {
          syncUser(null);
          setIsLoading(false);
          return;
        }
        unsubscribe = onAuthStateChanged(auth, (fbUser) => {
          syncUser(mapFirebaseUser(fbUser));
          setIsLoading(false);
        });
      })
      .catch(() => {
        if (cancelled) return;
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [active, syncUser]);

  const signOut = useCallback(
    async (redirectTo?: string) => {
      try {
        if (cachedAuthInstance || cachedAuthPromise) {
          const auth = await resolveFirebaseAuth();
          if (auth) {
            const [, { signOut: firebaseSignOut }] = await loadFirebaseModules();
            await firebaseSignOut(auth);
          }
        }
      } finally {
        syncUser(null);
        if (redirectTo && typeof window !== "undefined") {
          window.location.assign(redirectTo);
        }
      }
    },
    [syncUser],
  );

  const activate = useCallback(() => setRequested(true), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isSignedIn: Boolean(user),
      refreshSession,
      signOut,
      activate,
    }),
    [user, isLoading, refreshSession, signOut, activate],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Reading auth state starts Firebase for the page that asked for it. */
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  const { activate } = value;
  useEffect(() => {
    activate();
  }, [activate]);
  return value;
}
