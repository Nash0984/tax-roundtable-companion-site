import { SignIn, SignUp } from "@clerk/react";
import { Route, Switch } from "wouter";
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
