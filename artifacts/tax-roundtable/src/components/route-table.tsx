import { useEffect } from "react";
import { Route, Switch, useLocation } from "wouter";
import { AssistantPage } from "@/pages/assistant-page";
import { AdminPage, SignInPage } from "@/pages/admin-pages";
import { ErrataPage, FilesPage, GuideDetailPage, GuideIndexPage, HomePage, NotFoundPage, PrintGuidePage, SiteSearchPage } from "@/pages/public-pages";
import { PUBLISHED } from "@/lib/sample-content";
import { getSearchAskLabel, useSiteData } from "@/lib/site-data";

export function RouteTable() {
  const [location] = useLocation();
  const { data } = useSiteData();
  const searchAskLabel = getSearchAskLabel(data?.settings);
  useEffect(() => {
    const slug = location.match(/^\/guides\/([^/]+)/)?.[1];
    const guide = slug ? PUBLISHED.find((item) => item.slug === slug) : undefined;
    const title = location.startsWith("/guides") && guide
      ? `${location.includes("/print/") ? "Print: " : ""}${guide.title}`
      : location.startsWith("/guides") ? "How-to guides"
      : location.startsWith("/search") ? "Search"
      : location.startsWith("/errata") ? "Pub corrections"
      : location.startsWith("/files") ? "Forms & desk aids"
      : location.startsWith("/ask") || location.startsWith("/assistant") ? searchAskLabel
      : location.startsWith("/admin/sign-in") ? "Admin sign-in"
      : location.startsWith("/admin") ? "Admin"
      : location === "/" ? "Free Tax Prep Roundtable" : "Page not found";
    document.title = `${title} | Free Tax Prep Roundtable`;
  }, [location, searchAskLabel]);
  return <Switch>
    <Route path="/" component={HomePage}/>
    <Route path="/guides/" component={GuideIndexPage}/>
    <Route path="/guides/:slug/print/" component={PrintGuidePage}/>
    <Route path="/guides/:slug/" component={GuideDetailPage}/>
    <Route path="/search/" component={SiteSearchPage}/>
    <Route path="/errata/" component={ErrataPage}/>
    <Route path="/files/" component={FilesPage}/>
    <Route path="/ask/" component={AssistantPage}/>
    <Route path="/assistant/" component={AssistantPage}/>
    <Route path="/admin/" component={AdminPage}/>
    <Route path="/admin/sign-in/" component={SignInPage}/>
    <Route component={NotFoundPage}/>
  </Switch>;
}
