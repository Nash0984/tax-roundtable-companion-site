import { Link, useSearch } from "wouter";
import { Badge, Breadcrumbs, External, SiteDataGate, SiteShell } from "@/components/content-ui";
import { formatApiError, plain, type SiteShellData } from "@/lib/site-data";
import { useSearchIndex } from "@/lib/use-search-index";
import { SearchForm } from "@/components/search-form";
import { groupHits, searchSite, type SearchHit } from "@/tools/site-search";

const SHOWN_PER_GROUP = 6;

function HitList({ hits }: { hits: SearchHit[] }) {
  return (
    <ul className="search-hits">
      {hits.map((hit) => (
        <li key={hit.id}>
          <div className="search-hit-head">
            {hit.external ? (
              <External href={hit.href}>{hit.title}</External>
            ) : (
              <Link href={hit.href}>{hit.title}</Link>
            )}
            {hit.badge && <Badge tone="b-gray">{hit.badge}</Badge>}
          </div>
          {hit.summary && <p>{hit.summary}</p>}
        </li>
      ))}
    </ul>
  );
}

function HitGroups({ hits }: { hits: SearchHit[] }) {
  return groupHits(hits).map(({ group, hits: items }) => (
    <section key={group} className="stack-gap">
      <h2>{group}</h2>
      <HitList hits={items.slice(0, SHOWN_PER_GROUP)} />
      {items.length > SHOWN_PER_GROUP && (
        <details className="credits-all">
          <summary>Show {items.length - SHOWN_PER_GROUP} more</summary>
          <HitList hits={items.slice(SHOWN_PER_GROUP)} />
        </details>
      )}
    </section>
  ));
}

function SearchContent({ data }: { data: SiteShellData }) {
  const params = new URLSearchParams(useSearch());
  const q = (params.get("q") ?? "").trim();
  const requested = Number(params.get("year"));
  const allYears = params.get("year") === "all";
  const taxYear = data.taxSeasons.some((season) => season.taxYear === requested) ? requested : data.activeTaxYear;
  const { index, synonyms, loading, incomplete, error, refetch } = useSearchIndex(data, Boolean(q));
  const searchError = q && error ? formatApiError(error, "bootstrap") : null;
  const options = { synonyms, taxYear: allYears ? undefined : taxYear };
  const hits = q && !searchError ? searchSite(index, q, options) : [];
  const full = hits.filter((hit) => !hit.partial);
  const close = hits.filter((hit) => hit.partial);
  const otherYears =
    q && !allYears && !searchError
      ? searchSite(index, q, { synonyms }).filter((hit) => !hit.partial).length - full.length
      : 0;

  return (
    <SiteShell section="search">
      <div className="wrap page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Search" }]} />
        <h1>{q ? "Search results" : "Search the site"}</h1>
        <div className="card">
          <SearchForm
            key={q}
            label="Search tax numbers, letters, rejects, guides, handouts and training"
            defaultValue={q}
          />
        </div>
        {searchError && (
          <div className="alert alert-warn stack-gap" role="alert" data-testid="status-search-load-error">
            <p>
              <strong>{searchError.title}.</strong> {searchError.message}
            </p>
            <button type="button" className="btn btn-outline" onClick={refetch}>
              Retry
            </button>
          </div>
        )}
        {q && !searchError && (
          <p className="stack-gap" role="status" data-testid="status-search-results">
            {loading
              ? "Searching…"
              : `${full.length} ${full.length === 1 ? "result" : "results"} for “${q}”${allYears ? "" : ` for ${taxYear} returns`}.`}{" "}
            {!loading && otherYears > 0 && (
              <Link href={`/search/?q=${encodeURIComponent(q)}&year=all`}>
                Show {otherYears} more from other tax years
              </Link>
            )}
          </p>
        )}
        {incomplete && !searchError && (
          <p className="alert alert-warn">Handouts or training could not be loaded, so some results may be missing.</p>
        )}
        <HitGroups hits={full} />
        {!loading && !searchError && close.length > 0 && (
          <div className="stack-gap" data-testid="close-matches">
            <p className="lead">
              {full.length === 0
                ? "No page has all of those words. These have some of them, so check that they fit your question."
                : "These have only some of those words."}
            </p>
            <HitGroups hits={close} />
          </div>
        )}
        {q && !loading && !searchError && full.length === 0 && (
          <>
            {close.length === 0 && (
              <p className="lead">
                Try fewer words, a form number, or the number on an IRS letter. You can also ask the tax law assistant.
              </p>
            )}
            <div className="row-actions">
              <Link className="btn" href="/assistant/">
                Ask the tax law assistant
              </Link>
              {data.settings.groups_io_url && (
                <External href={data.settings.groups_io_url}>
                  {data.settings.groups_io_label || "Ask other volunteers on Groups.io"}
                </External>
              )}
            </div>
            <section className="stack-gap" aria-labelledby="browse-topics">
              <h2 id="browse-topics">Browse by topic</h2>
              <ul className="search-hits">
                {data.topics.map((topic) => (
                  <li key={topic.id}>
                    <Link href={`/guides/?topic=${encodeURIComponent(topic.id)}`}>{topic.name}</Link>
                    {topic.description && <p>{plain(topic.description)}</p>}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </SiteShell>
  );
}

export function SearchPage() {
  return <SiteDataGate section="search">{(data) => <SearchContent data={data} />}</SiteDataGate>;
}
