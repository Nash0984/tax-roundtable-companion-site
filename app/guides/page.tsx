import type { Metadata } from "next";
import { GuideCard } from "@/page-parts/guide-card";
import { ExternalLink } from "@/page-parts/inline-text";
import { Breadcrumbs, SitePage } from "@/page-parts/site-page";
import { readPageQuery, type PageSearchParams } from "@/page-requests/read-page-query";
import { countLabel, guideMatchesFilters, readGuideFilters } from "@/search/site-search";
import { loadPublicSiteContent } from "@/site-content/load-site-content";
import { CURRENT_TAX_YEAR, ROUNDTABLE_DISCUSSION_URL, STARTER_SETS, TAX_YEAR_CHOICES } from "@/site-settings/site-settings";
import { TOPIC_AREAS, TOPIC_AREA_IDS } from "@/topic-areas/topic-areas";

export const metadata: Metadata = { title: "Topic guides" };

export default async function TopicGuidesPage({ searchParams }: { searchParams: PageSearchParams }) {
  const [content, query] = await Promise.all([loadPublicSiteContent(), readPageQuery(searchParams)]);
  const references = [...new Set(content.guides.flatMap((guide) => guide.references))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  const years = TAX_YEAR_CHOICES.map(String);
  const filters = readGuideFilters(query, { years, topics: TOPIC_AREA_IDS, references, starterSets: STARTER_SETS }, String(CURRENT_TAX_YEAR));
  const shown = content.guides.filter((guide) => guideMatchesFilters(guide, filters));
  const topicName = TOPIC_AREAS.find((topic) => topic.id === filters.topic)?.name ?? "";
  let emptyReason = topicName ? "topic" : "other";
  if (filters.starterSet === "State tax law") emptyReason = "starter";

  return (
    <SitePage section="guides" contentAsOf={content.contentAsOf}>
      <div className="wrap page" data-guide-browser="" data-default-year={CURRENT_TAX_YEAR}>
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Topic guides" }]} />
        <h1>Topic guides</h1>
        <p className="lead">How-to pages written from IRS sources. Each one answers one question and says what it means at your site.</p>
        <div className="browse">
          <form className="card filter-card js-guide-filters" method="get" action="/guides/">
            <h2 className="sr-only">Filter guides</h2>
            <div className="filters">
              <div>
                <label className="label" htmlFor="filter-year">
                  Tax year
                </label>
                <select className="input" id="filter-year" name="year" defaultValue={filters.year}>
                  {years.map((year) => (
                    <option value={year} key={year}>
                      {year} returns
                    </option>
                  ))}
                  <option value="all">All tax years</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="filter-topic">
                  Topic area
                </label>
                <select className="input" id="filter-topic" name="topic" defaultValue={filters.topic}>
                  <option value="">All topic areas</option>
                  {TOPIC_AREAS.map((topic) => (
                    <option value={topic.id} key={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="filter-reference">
                  Form or publication
                </label>
                <select className="input" id="filter-reference" name="reference" defaultValue={filters.reference}>
                  <option value="">All forms and publications</option>
                  {references.map((reference) => (
                    <option value={reference} key={reference}>
                      {reference}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="label" id="starter-sets-label">
              Starter sets
            </p>
            <ul className="chips" aria-labelledby="starter-sets-label">
              {STARTER_SETS.map((starterSet) => {
                const pressed = filters.starterSet === starterSet;
                return (
                  <li key={starterSet}>
                    <button className="chip" type="submit" name="starter" value={pressed ? "" : starterSet} data-starter-set={starterSet} aria-pressed={pressed}>
                      {starterSet}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="btn-row hide-with-script">
              <button className="btn" type="submit">
                Apply filters
              </button>
            </div>
            <a className="linkbtn" href="/guides/" data-clear-filters="">
              Clear all filters
            </a>
          </form>
          <div className="results">
            <p className="result-note" id="guide-count" role="status" aria-live="polite">
              {countLabel(shown.length, "guide", "guides")}.
            </p>
            {TOPIC_AREAS.map((topic) => {
              const guides = content.guides.filter((guide) => guide.topicArea === topic.id);
              if (guides.length === 0) return null;
              const anyShown = guides.some((guide) => shown.includes(guide));
              return (
                <section data-topic-group={topic.id} hidden={!anyShown} key={topic.id} aria-labelledby={`group-${topic.id}`}>
                  <h2 id={`group-${topic.id}`}>{topic.name}</h2>
                  <ul className="glist">
                    {guides.map((guide) => (
                      <GuideCard guide={guide} hidden={!shown.includes(guide)} key={guide.slug} />
                    ))}
                  </ul>
                </section>
              );
            })}
            <div className="card no-results-box" data-guide-empty="" hidden={shown.length > 0}>
              <h2>No guides match these filters</h2>
              <p data-empty-reason="starter" hidden={emptyReason !== "starter"}>
                No guides are in the State tax law starter set yet.
              </p>
              <p data-empty-reason="topic" hidden={emptyReason !== "topic"}>
                There are no <span data-empty-topic-name="">{topicName}</span> guides for these filters yet. Check{" "}
                <a href="/errata/">guide updates</a> or <ExternalLink href={ROUNDTABLE_DISCUSSION_URL}>ask on Groups.io</ExternalLink>.
              </p>
              <p data-empty-reason="other" hidden={emptyReason !== "other"}>
                Try another tax year, topic area or form.
              </p>
              <a className="btn btn-outline" href="/guides/">
                Clear all filters
              </a>
            </div>
          </div>
        </div>
      </div>
    </SitePage>
  );
}
