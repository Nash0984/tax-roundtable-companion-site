import { SitePage } from "@/page-parts/site-page";
import { SearchForm } from "@/page-parts/search-form";

export default function PageNotFound() {
  return (
    <SitePage section="none">
      <div className="wrap page">
        <h1>Page not found</h1>
        <p className="lead">The page may have moved, or the guide may no longer be published.</p>
        <p>
          <a href="/guides/">Browse how-to guides</a> or search below.
        </p>
        <div className="card stack-gap">
          <SearchForm inputId="not-found-search" label="Search guides, updates and files" />
        </div>
      </div>
    </SitePage>
  );
}
