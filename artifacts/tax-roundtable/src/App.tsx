import { useEffect, useRef } from "react";
import { ClerkProvider, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { useQueryClient } from "@tanstack/react-query";
import { Router as WouterRouter, useLocation } from "wouter";
import { RouteTable } from "@/components/route-table";
import { SiteDataProvider } from "@/lib/site-data";

// REQUIRED — copy verbatim. Resolves the key from window.location.hostname so the
// same build serves multiple Clerk custom domains. Do not inline the env var, leave
// publishableKey undefined, or replace publishableKeyFromHost with anything else.
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

// REQUIRED — copy verbatim. Empty in dev (Clerk hits dev FAPI directly), auto-set
// in prod. Do NOT gate on import.meta.env.PROD / NODE_ENV — the empty dev value
// is intentional, and any branching breaks the prod proxy.
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

export const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

// Clerk passes full paths to routerPush/routerReplace, but wouter's
// setLocation prepends the base — strip it to avoid doubling.
function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#005EA2",
    colorForeground: "#1B1B1B",
    colorMutedForeground: "#565C65",
    colorDanger: "#B50909",
    colorBackground: "#FFFFFF",
    colorInput: "#FFFFFF",
    colorInputForeground: "#1B1B1B",
    colorNeutral: "#1B1B1B",
    fontFamily: '"Public Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    borderRadius: "0.625rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox:
      "bg-white border border-[#CFD0CA] rounded-xl w-[440px] max-w-full overflow-hidden shadow-sm",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-[#162E51] font-serif text-2xl font-semibold",
    headerSubtitle: "text-[#565C65] text-sm",
    socialButtonsBlockButtonText: "text-[#1B1B1B] font-medium",
    formFieldLabel: "text-[#1B1B1B] font-semibold",
    footerActionLink: "text-[#005EA2] font-semibold hover:text-[#1A4480]",
    footerActionText: "text-[#565C65]",
    dividerText: "text-[#565C65]",
    identityPreviewEditButton: "text-[#005EA2] font-medium",
    formFieldSuccessText: "text-[#008817]",
    alertText: "text-[#1B1B1B]",
    logoBox: "justify-center mb-2",
    logoImage: "h-12 w-12 rounded-xl",
    socialButtonsBlockButton: "bg-white border border-[#CFD0CA] hover:bg-[#EEEEE9]",
    formButtonPrimary: "bg-[#005EA2] hover:bg-[#1A4480] text-white font-semibold",
    formFieldInput: "bg-white border border-[#71767A] text-[#1B1B1B]",
    footerAction: "border-t border-[#E4E4DF]",
    dividerLine: "bg-[#E4E4DF]",
    alert: "bg-[#FAF3D1] border border-[#E9C766]",
    otpCodeFieldInput: "bg-white border border-[#71767A] text-[#1B1B1B]",
    formFieldRow: "gap-2",
    main: "gap-4",
  },
};

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Partner & moderator sign-in",
            subtitle: "Use the email address subscribed to the Roundtable Groups.io group",
          },
        },
        signUp: {
          start: {
            title: "Create your partner account",
            subtitle: "Verify your Groups.io email to submit or moderate partner events",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <SiteDataProvider>
        <ClerkQueryClientCacheInvalidator />
        <RouteTable />
      </SiteDataProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
