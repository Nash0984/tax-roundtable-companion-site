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
import { getApp, getApps, initializeApp, type FirebaseOptions } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from "firebase/auth";
import { useQueryClient } from "@tanstack/react-query";
import { clearAccessToken } from "@/services/googleAuth";

export interface AuthUser {
  id: string;
  email: string;
  name?: string | null;
  emailVerified: boolean;
}

let cachedAuthPromise: Promise<Auth | null> | null = null;
let cachedAuthInstance: Auth | null = null;

function readBuildTimeFirebaseConfig(): FirebaseOptions | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();
  if (!apiKey || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket:
      import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || `${projectId}.firebasestorage.app`,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || "",
    appId,
  };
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
      const app = getApps().length > 0 ? getApp() : initializeApp(config);
      cachedAuthInstance = getAuth(app);
      return cachedAuthInstance;
    })();
  }

  return cachedAuthPromise;
}

export async function getAuthIdToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const auth = cachedAuthInstance ?? (await resolveFirebaseAuth());
    const user = auth?.currentUser;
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
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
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
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: false,
  isSignedIn: false,
  refreshSession: async () => null,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  const syncUser = useCallback(
    (nextUser: AuthUser | null) => {
      const nextId = nextUser?.id ?? null;
      if (!nextUser) {
        clearAccessToken();
      }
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
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void resolveFirebaseAuth().then((auth) => {
      if (!active) return;
      if (!auth) {
        syncUser(null);
        setIsLoading(false);
        return;
      }
      unsubscribe = onAuthStateChanged(auth, (fbUser) => {
        syncUser(mapFirebaseUser(fbUser));
        setIsLoading(false);
      });
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [syncUser]);

  const signOut = useCallback(
    async (redirectTo?: string) => {
      try {
        const auth = await resolveFirebaseAuth();
        if (auth) {
          await firebaseSignOut(auth);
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

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isSignedIn: Boolean(user),
      refreshSession,
      signOut,
    }),
    [user, isLoading, refreshSession, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
