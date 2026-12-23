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
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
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

export interface AuthUser {
  id: string;
  email: string;
  name?: string | null;
  emailVerified: boolean;
}

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    "AIzaSyAIVZw76Ps245_qO02TuqgLdUpt0Bh8XPE",
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    "tax-roundtable-prod.firebaseapp.com",
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID || "tax-roundtable-prod",
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    "tax-roundtable-prod.firebasestorage.app",
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "388959868944",
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    "1:388959868944:web:2023ff5db383986f15d295",
};

function getFirebaseApp(): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

let cachedAuth: Auth | null = null;

export function getFirebaseAuth(): Auth {
  if (!cachedAuth) {
    cachedAuth = getAuth(getFirebaseApp());
  }
  return cachedAuth;
}

export async function getAuthIdToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const user = getFirebaseAuth().currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<AuthUser | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(getFirebaseAuth(), provider);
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
      const current = getFirebaseAuth().currentUser;
      if (current) {
        await current.reload();
        await current.getIdToken(true);
      }
      const mapped = mapFirebaseUser(getFirebaseAuth().currentUser);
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
    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      syncUser(mapFirebaseUser(fbUser));
      setIsLoading(false);
    });
    return unsubscribe;
  }, [syncUser]);

  const signOut = useCallback(
    async (redirectTo?: string) => {
      try {
        await firebaseSignOut(getFirebaseAuth());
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
