import { Route, Switch } from "wouter";
import { AssistantPage } from "@/pages/assistant-page";
import { AdminPage, SignInPage } from "@/pages/admin-pages";
import { NeonSignInPage, NeonSignUpPage } from "@/pages/auth-pages";
import { AdminEventsPage, CalendarPage, CalendarSubmitPage } from "@/pages/calendar-pages";
import { FiguresPage } from "@/pages/figures-page";
import { RejectCodesPage } from "@/pages/reject-codes-page";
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
      <Route path="/figures/" component={FiguresPage} />
      <Route path="/reject-codes/" component={RejectCodesPage} />
      <Route path="/training/" component={TrainingPage} />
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
  );
}
