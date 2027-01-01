import { Link, useLocation, useSearch } from "wouter";
import {
  Breadcrumbs,
  GuideCard,
  PrepReferenceSubnav,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { type SiteShellData } from "@/lib/site-data";

function GuideIndexPageContent({ data }: { data: SiteShellData }) {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const validYears = new Set(data.taxSeasons.map((s) => String(s.taxYear)));
  const defaultYear = String(data.activeTaxYear);
  const rawYear = params.get("year");
  const year =
    rawYear === "all" || (rawYear && validYears.has(rawYear)) ? rawYear : defaultYear;

  const prepTopics = data.topics.filter((item) => item.section !== "site_ops");
  const prepTopicIds = new Set(prepTopics.map((item) => item.id));
  const rawTopic = params.get("topic") ?? "";
  const topic = prepTopics.some((item) => item.id === rawTopic) ? rawTopic : "";
  const refs = [...new Set(data.guides.flatMap((guide) => guide.references))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  const rawRef = params.get("reference") ?? "";
  const reference = refs.includes(rawRef) ? rawRef : "";
  const rawStarter = params.get("starter") ?? "";
  const starter = data.starterSets.some((item) => item.id === rawStarter) ? rawStarter : "";

  function updateFilters(next: {
    year?: string;
    topic?: string;
    reference?: string;
    starter?: string;
  }) {
    const nextYear = next.year ?? year;
    const nextTopic = next.topic ?? topic;
    const nextRef = next.reference ?? reference;
    const nextStarter = next.starter ?? starter;
    const nextParams = new URLSearchParams();
    if (nextYear && nextYear !== defaultYear) nextParams.set("year", nextYear);
    if (nextTopic) nextParams.set("topic", nextTopic);
    if (nextRef) nextParams.set("reference", nextRef);
    if (nextStarter) nextParams.set("starter", nextStarter);
    const qs = nextParams.toString();
    setLocation(qs ? `/guides/?${qs}` : "/guides/", { replace: true });
  }

  const shown = data.guides.filter(
    (guide) =>
      prepTopicIds.has(guide.topicArea) &&
      (year === "all" || String(guide.taxYear) === year) &&
      (!topic || guide.topicArea === topic) &&
      (!reference || guide.references.includes(reference)) &&
      (!starter || guide.starterSets.includes(starter)),
  );
  const clear = () => setLocation("/guides/", { replace: true });

  return (
    <SiteShell section="guides">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Tax prep reference" }]} />
          <p className="eyebrow">Return preparation &amp; IRS sources</p>
          <h1>Tax prep reference</h1>
          <p className="lead">
            Guides, e-file reject fixes, IRS forms, and publication corrections for answering
            questions during return preparation and quality review. Need coordinator rules, grants,
            or site setup? Visit <Link href="/site-ops/">Site operations</Link>.
          </p>
          <PrepReferenceSubnav active="guides" />
        </div>
      </section>
      <div className="wrap page section-body">
        <div className="browse">
          <form className="card filter-card" onSubmit={(event) => event.preventDefault()}>
            <h2 className="sr-only">Narrow the guides</h2>
            <div className="filters">
              <div>
                <label className="label" htmlFor="filter-year">
                  Tax year
                </label>
                <select
                  data-testid="select-guide-year"
                  id="filter-year"
                  className="input"
                  value={year}
                  onChange={(event) => updateFilters({ year: event.target.value })}
                >
                  {data.taxSeasons.map((season) => (
                    <option key={season.taxYear} value={String(season.taxYear)}>
                      {season.taxYear} returns
                    </option>
                  ))}
                  <option value="all">All tax years</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="filter-topic">
                  Topic
                </label>
                <select
                  data-testid="select-guide-topic"
                  id="filter-topic"
                  className="input"
                  value={topic}
                  onChange={(event) => updateFilters({ topic: event.target.value })}
                >
                  <option value="">All return-prep topics</option>
                  {prepTopics.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="filter-reference">
                  Form or publication
                </label>
                <select
                  data-testid="select-guide-reference"
                  id="filter-reference"
                  className="input"
                  value={reference}
                  onChange={(event) => updateFilters({ reference: event.target.value })}
                >
                  <option value="">All forms and publications</option>
                  {refs.map((ref) => (
                    <option key={ref}>{ref}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className="label">Start from your situation</p>
            <ul className="chips">
              {data.starterSets.map((item) => (
                <li key={item.id}>
                  <button
                    data-testid={`button-starter-${item.id.toLowerCase().replace(/\W+/g, "-")}`}
                    type="button"
                    className="chip"
                    aria-pressed={starter === item.id}
                    onClick={() => updateFilters({ starter: starter === item.id ? "" : item.id })}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
            <p className="hint">Results update when you change a filter.</p>
            <button className="linkbtn" type="button" onClick={clear}>
              Clear filters
            </button>
          </form>
          <div className="results">
            <p
              className="result-note"
              role="status"
              aria-live="polite"
              data-testid="status-guide-count"
            >
              {shown.length} {shown.length === 1 ? "guide" : "guides"}.
            </p>
            {data.topics.map((item) => {
              const group = shown.filter((guide) => guide.topicArea === item.id);
              return group.length ? (
                <section key={item.id}>
                  <h2>{item.name}</h2>
                  <ul className="glist">
                    {group.map((guide) => (
                      <GuideCard key={guide.slug} guide={guide} />
                    ))}
                  </ul>
                </section>
              ) : null;
            })}
            {shown.length === 0 && (
              <div className="card no-results-box">
                <h2>No guides match these filters</h2>
                <p>Change a filter or clear them to see all available guides.</p>
                <button
                  type="button"
                  data-testid="button-clear-guide-filters-empty"
                  className="btn btn-outline"
                  onClick={clear}
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </SiteShell>
  );
}

export function GuideIndexPage() {
  return (
    <SiteDataGate section="guides">{(data) => <GuideIndexPageContent data={data} />}</SiteDataGate>
  );
}
