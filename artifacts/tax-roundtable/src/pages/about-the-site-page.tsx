import { Breadcrumbs, ContentSections, SiteShell } from "@/components/content-ui";
import { formatApiError, formatDate, useSitePages } from "@/lib/site-data";
import { NotFoundPage } from "@/pages/not-found-page";

/** Privacy and accessibility. The wording comes from the database. */
export function AboutTheSitePage({ id }: { id: string }) {
  const { data, error, refetch } = useSitePages();
  const page = data?.pages.find((item) => item.id === id);
  if (data && !page) return <NotFoundPage />;
  const apiError = error && !data ? formatApiError(error) : null;
  return (
    <SiteShell>
      <div className="wrap page article about-page">
        {page ? (
          <>
            <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: page.title }]} />
            <h1>{page.title}</h1>
            <p className="lead">{page.intro}</p>
            <ContentSections sections={page.sections} />
            <p className="small muted">Last updated {formatDate(page.updatedOn)}.</p>
          </>
        ) : apiError ? (
          <div className="alert alert-warn" role="alert">
            <p>
              <strong>{apiError.title}.</strong> {apiError.message}
            </p>
            <button type="button" className="btn btn-outline" onClick={() => void refetch()}>
              Retry
            </button>
          </div>
        ) : (
          <p role="status">Loading page…</p>
        )}
      </div>
    </SiteShell>
  );
}
