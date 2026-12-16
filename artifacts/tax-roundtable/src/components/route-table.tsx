import { useEffect } from "react";
import { SignIn, SignUp } from "@clerk/react";
import { Route, Switch, useLocation } from "wouter";
import { basePath } from "@/App";
import { Breadcrumbs, SiteShell } from "@/components/content-ui";
import { AssistantPage } from "@/pages/assistant-page";
import { AdminPage, SignInPage } from "@/pages/admin-pages";
import { AdminEventsPage, CalendarPage, CalendarSubmitPage } from "@/pages/calendar-pages";
import { TrainingPage } from "@/pages/training-page";
import {
  ErrataPage,
  FilesPage,
  GuideDetailPage,
  GuideIndexPage,
  HomePage,
  NotFoundPage,
  PrintGuidePage,
  SiteOpsPage,
  SiteSearchPage,
} from "@/pages/public-pages";
import { useSiteData } from "@/lib/site-data";

function ClerkSignInPage() {
  return (
    <SiteShell>
      <div className="wrap page signin-box">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Sign in" }]} />
        <div className="flex flex-col items-center py-6">
          <SignIn
            routing="path"
            path={`${basePath}/sign-in`}
            signUpUrl={`${basePath}/sign-up`}
            fallbackRedirectUrl={`${basePath}/calendar/submit/`}
          />
        </div>
      </div>
    </SiteShell>
  );
}

function ClerkSignUpPage() {
  return (
    <SiteShell>
      <div className="wrap page signin-box">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Create account" }]} />
        <div className="flex flex-col items-center py-6">
          <SignUp
            routing="path"
            path={`${basePath}/sign-up`}
            signInUrl={`${basePath}/sign-in`}
            fallbackRedirectUrl={`${basePath}/calendar/submit/`}
          />
        </div>
      </div>
    </SiteShell>
  );
}

export function RouteTable() {
  const [location] = useLocation();
  const { data } = useSiteData();

  useEffect(() => {
    const slug = location.match(/^\/guides\/([^/]+)/)?.[1];
    const guide = slug ? data?.guides.find((item) => item.slug === slug) : undefined;
    const title =
      location.startsWith("/guides") && guide
        ? `${location.includes("/print/") ? "Print: " : ""}${guide.title}`
        : location.startsWith("/guides")
          ? "Tax Prep Reference"
          : location.startsWith("/site-ops")
            ? "Site Operations"
            : location.startsWith("/search")
              ? "Search"
              : location.startsWith("/errata")
                ? "Pub corrections"
                : location.startsWith("/files")
                  ? "Forms & IRS pubs"
                  : location.startsWith("/training")
                    ? "Learn & Certify"
                    : location.startsWith("/assistant")
                      ? "Ask"
                  : location.startsWith("/calendar/submit")
                    ? "Submit a partner event"
                    : location.startsWith("/calendar")
                      ? "Tax-season calendar"
                      : location.startsWith("/admin/events")
                        ? "Partner event review"
                        : location.startsWith("/admin/sign-in")
                          ? "Moderator sign-in"
                          : location.startsWith("/admin")
                            ? "Moderator desk"
                            : location.startsWith("/sign-in")
                              ? "Sign in"
                              : location.startsWith("/sign-up")
                                ? "Create account"
                                : location === "/"
                                  ? data?.settings.site_title || data?.settings.site_name || ""
                                  : "Page not found";
    const siteTitle = data?.settings.site_title || data?.settings.site_name || "";
    if (siteTitle) {
      document.title = !title || title === siteTitle ? siteTitle : `${title} | ${siteTitle}`;
    } else if (title) {
      document.title = title;
    }
  }, [location, data?.guides, data?.settings]);

  return (
    <Switch>
      <Route path="/" component={HomePage} />
      <Route path="/guides/" component={GuideIndexPage} />
      <Route path="/guides/:slug/print/" component={PrintGuidePage} />
      <Route path="/guides/:slug/" component={GuideDetailPage} />
      <Route path="/site-ops/" component={SiteOpsPage} />
      <Route path="/search/" component={SiteSearchPage} />
      <Route path="/errata/" component={ErrataPage} />
      <Route path="/files/" component={FilesPage} />
      <Route path="/training/" component={TrainingPage} />
      <Route path="/assistant/" component={AssistantPage} />
      <Route path="/calendar/" component={CalendarPage} />
      <Route path="/calendar/submit/" component={CalendarSubmitPage} />
      <Route path="/admin/" component={AdminPage} />
      <Route path="/admin/events/" component={AdminEventsPage} />
      <Route path="/admin/sign-in/" component={SignInPage} />
      <Route path="/sign-in/*?" component={ClerkSignInPage} />
      <Route path="/sign-up/*?" component={ClerkSignUpPage} />
      <Route component={NotFoundPage} />
    </Switch>
  );
}
