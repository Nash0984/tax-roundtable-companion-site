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
import { createAuthClient } from "@neon/neon-js/auth";
import { BetterAuthReactAdapter } from "@neon/neon-js/auth/react/adapters";
import { useQueryClient } from "@tanstack/react-query";

export interface AuthUser {
  id: string;
  email: string;
  name?: string | null;
  emailVerified: boolean;
}

function makeAuthClient() {
  return createAuthClient(getAuthBaseUrl(), {
    adapter: BetterAuthReactAdapter(),
  });
}

type NeonAuthClient = ReturnType<typeof makeAuthClient>;

let cachedClient: NeonAuthClient | null = null;

export function getAuthBaseUrl(): string {
  const basePath = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${basePath}/api/auth`;
  }
  return `${basePath}/api/auth`;
}

export function getAuthClient(): NeonAuthClient {
  if (!cachedClient) {
    cachedClient = makeAuthClient();
  }
  return cachedClient;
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
      const result = await getAuthClient().getSession();
      const rawUser = result?.data?.user;
      const nextUser: AuthUser | null =
        result?.data?.session && rawUser?.id
          ? {
              id: String(rawUser.id),
              email: String(rawUser.email ?? ""),
              name: typeof rawUser.name === "string" ? rawUser.name : null,
              emailVerified: Boolean(rawUser.emailVerified),
            }
          : null;
      syncUser(nextUser);
      return nextUser;
    } catch {
      syncUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [syncUser]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const signOut = useCallback(
    async (redirectTo?: string) => {
      try {
        await getAuthClient().signOut();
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
