import { lazy, Suspense, useEffect } from "react";
import { Redirect, Route, Switch, useLocation } from "wouter";
import { SiteShell } from "@/components/content-ui";
import { GuideDetailPage } from "@/pages/guide-detail-page";
import { GuideIndexPage } from "@/pages/guide-index-page";
import { HomePage } from "@/pages/home-page";
import { NotFoundPage } from "@/pages/not-found-page";
import { PrworaPage } from "@/pages/prwora-page";

const PrintGuidePage = lazy(() =>
  import("@/pages/print-guide-page").then((m) => ({ default: m.PrintGuidePage })),
);
const ErrataPage = lazy(() =>
  import("@/pages/errata-page").then((m) => ({ default: m.ErrataPage })),
);
const FilesPage = lazy(() =>
  import("@/pages/files-page").then((m) => ({ default: m.FilesPage })),
);
const SiteOpsPage = lazy(() =>
  import("@/pages/site-ops-page").then((m) => ({ default: m.SiteOpsPage })),
);
const AssistantPage = lazy(() =>
  import("@/pages/assistant-page").then((m) => ({ default: m.AssistantPage })),
);
const AdminPage = lazy(() =>
  import("@/pages/admin-pages").then((m) => ({ default: m.AdminPage })),
);
const SignInPage = lazy(() =>
  import("@/pages/admin-pages").then((m) => ({ default: m.SignInPage })),
);
const NeonSignInPage = lazy(() =>
  import("@/pages/auth-pages").then((m) => ({ default: m.NeonSignInPage })),
);
const NeonSignUpPage = lazy(() =>
  import("@/pages/auth-pages").then((m) => ({ default: m.NeonSignUpPage })),
);
const AdminEventsPage = lazy(() =>
  import("@/pages/admin-events-page").then((m) => ({ default: m.AdminEventsPage })),
);
const CalendarPage = lazy(() =>
  import("@/pages/calendar-page").then((m) => ({ default: m.CalendarPage })),
);
const CalendarSubmitPage = lazy(() =>
  import("@/pages/calendar-submit-page").then((m) => ({ default: m.CalendarSubmitPage })),
);
const FiguresPage = lazy(() =>
  import("@/pages/figures-page").then((m) => ({ default: m.FiguresPage })),
);
const LettersAndRejectsPage = lazy(() =>
  import("@/pages/letters-and-rejects-page").then((m) => ({ default: m.LettersAndRejectsPage })),
);
const AboutTheSitePage = lazy(() =>
  import("@/pages/about-the-site-page").then((m) => ({ default: m.AboutTheSitePage })),
);
const SearchPage = lazy(() =>
  import("@/pages/search-page").then((m) => ({ default: m.SearchPage })),
);
const HandoutsPage = lazy(() =>
  import("@/pages/handouts-page").then((m) => ({ default: m.HandoutsPage })),
);
const HandoutPage = lazy(() =>
  import("@/pages/handouts-page").then((m) => ({ default: m.HandoutPage })),
);
const TrainingPage = lazy(() =>
  import("@/pages/training-page").then((m) => ({ default: m.TrainingPage })),
);
const ToolsPage = lazy(() =>
  import("@/pages/tools-page").then((m) => ({ default: m.ToolsPage })),
);
const TaxpayerResourcesPage = lazy(() =>
  import("@/pages/taxpayer-resources-page").then((m) => ({ default: m.TaxpayerResourcesPage })),
);
const MobileAppPage = lazy(() =>
  import("@/pages/mobile-app-page").then((m) => ({ default: m.MobileAppPage })),
);
const LawWatchPage = lazy(() =>
  import("@/pages/law-watch-page").then((m) => ({ default: m.LawWatchPage })),
);

function RouteLoadingFallback() {
  return (
    <SiteShell isFallback>
      <div className="wrap page">
        <div className="card" role="status" aria-live="polite">
          <p>Loading page…</p>
        </div>
      </div>
    </SiteShell>
  );
}
function ScrollToTop() {
  const [location] = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);
  return null;
}


export function RouteTable() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <ScrollToTop />
      <Switch>
        <Route path="/" component={HomePage} />
        <Route path="/guides/" component={GuideIndexPage} />
        <Route path="/guides/:slug/print/" component={PrintGuidePage} />
        <Route path="/guides/:slug/" component={GuideDetailPage} />
        <Route path="/site-ops/" component={SiteOpsPage} />
        <Route path="/search/" component={SearchPage} />
        <Route path="/errata/" component={ErrataPage} />
        <Route path="/files/" component={FilesPage} />
        <Route path="/handouts/" component={HandoutsPage} />
        <Route path="/handouts/:id/" component={HandoutPage} />
        <Route path="/figures/" component={FiguresPage} />
        <Route path="/letters-and-rejects/" component={LettersAndRejectsPage} />
        {/* The old address, still linked from printed sheets and bookmarks. */}
        <Route path="/reject-codes/">
          <Redirect to="/letters-and-rejects/" replace />
        </Route>
        <Route path="/prwora/" component={PrworaPage} />
        <Route path="/law-watch/" component={LawWatchPage} />
        <Route path="/tools/" component={ToolsPage} />
        <Route path="/mobile/" component={MobileAppPage} />
        <Route path="/taxpayer-resources/" component={TaxpayerResourcesPage} />
        <Route path="/training/" component={TrainingPage} />
        <Route path="/privacy/">
          <AboutTheSitePage id="privacy" />
        </Route>
        <Route path="/accessibility/">
          <AboutTheSitePage id="accessibility" />
        </Route>
        <Route path="/assistant/" component={AssistantPage} />
        <Route path="/calendar/" component={CalendarPage} />
        <Route path="/calendar/submit/" component={CalendarSubmitPage} />
        <Route path="/admin/" component={AdminPage} />
        <Route path="/admin/events/" component={AdminEventsPage} />
        <Route path="/admin/sign-in/" component={SignInPage} />
        <Route path="/sign-in/*?" component={NeonSignInPage} />
        <Route path="/sign-up/*?" component={NeonSignUpPage} />
        <Route component={NotFoundPage} />
      </Switch>
    </Suspense>
  );
}
