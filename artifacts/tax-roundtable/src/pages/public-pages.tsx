import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useRoute, useSearch } from "wouter";
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  FileText,
  FolderOpen,
  GraduationCap,
  MessageCircle,
  Printer,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { PrworaEligibilityChecker } from "@/components/prwora-checker";
import {
  Badge,
  Breadcrumbs,
  CollapsibleNotice,
  External,
  GuideCard,
  GuideContent,
  InlineText,
  PrepReferenceSubnav,
  safeHttpsHref,
  SiteDataGate,
  SiteShell,
  Status,
} from "@/components/content-ui";
import {
  buildReportCorrectionHref,
  formatApiError,
  formatDate,
  formatTaxYearsRange,
  plain,
  submitErrataReport,
  submitGuideHelpful,
  textMatch,
  topicNameFromList,
  type LiveGuide,
  type SiteBootstrapData,
} from "@/lib/site-data";
import {
  containsPersonalDetails,
  TAXPAYER_ID_FORM_MESSAGE,
  TAXPAYER_ID_SEARCH_MESSAGE,
} from "@/privacy/find-taxpayer-id-numbers";

const ICON_MAP: Record<string, LucideIcon> = {
  Check,
  Search,
  FileText,
  BookOpen,
  ShieldCheck,
  FolderOpen,
};

function SearchForm({
  label = "Search volunteer references",
  defaultValue = "",
  large = false,
}: {
  label?: string;
  defaultValue?: string;
  large?: boolean;
}) {
  const [, setLocation] = useLocation();
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (containsPersonalDetails(value)) {
      setError(TAXPAYER_ID_SEARCH_MESSAGE);
      return;
    }
    setError("");
    setLocation(`/search/?q=${encodeURIComponent(value.trim())}`);
  }
  const id = `search-${label.replace(/\W/g, "").toLowerCase()}`;
  return (
    <form className="search" onSubmit={submit}>
      <label className="label label-lg" htmlFor={id}>
        {label}
      </label>
      <div className="search-row">
        <div className="search-field">
          <Search size={21} aria-hidden="true" />
          <input
            data-testid={`input-${id}`}
            id={id}
            className={`input${large ? " input-lg" : ""}`}
            type="search"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              if (error) setError("");
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            placeholder="Form, topic or IRS publication"
            maxLength={120}
          />
        </div>
        <button data-testid={`button-${id}`} className="btn" type="submit">
          Search
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} data-testid="status-search-error" role="alert" className="hint">
          {error}
        </p>
      )}
    </form>
  );
}

function HomePageContent({ data }: { data: SiteBootstrapData }) {
  const newest = [...data.guides]
    .sort((a, b) => b.lastReviewedOn.localeCompare(a.lastReviewedOn))
    .slice(0, 4);
  const tasks = [...data.prompts]
    .filter((p) => p.placement === "home_task")
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const primaryTasks = tasks.slice(0, 4);
  const secondaryTasks = tasks.slice(4);
  const groupsIoUrl = safeHttpsHref(data.settings.groups_io_url || "");
  const groupsIoLabel = data.settings.groups_io_label || groupsIoUrl;
  const locatorLink = data.links.find((item) => item.id === "irs-vita-tce-site-locator");
  const locatorHref = locatorLink ? safeHttpsHref(locatorLink.url) : "";
  const activeSeason = data.taxSeasons.find((season) => season.isActive);

  return (
    <SiteShell section="home">
      <section className="hero home-hero">
        <div className="wrap home-hero-grid">
          <div className="home-hero-purpose">
            <p className="eyebrow">
              Tax year {data.activeTaxYear}
              {activeSeason ? ` · ${activeSeason.filingSeasonYear} filing season` : ""}
            </p>
            <h1>A practical reference for community tax sites</h1>
            <p className="lead">
              Independent, source-cited guidance for VITA/TCE volunteers and site coordinators.
              Not an IRS service—does not prepare returns or schedule site visits.
            </p>
            <div className="home-learning-callout">
              <div className="home-learning-copy">
                <p className="home-learning-title">New or returning volunteer?</p>
                <p className="home-learning-desc">
                  Follow learning steps for your volunteer role and find official IRS training links.
                </p>
                <Link
                  data-testid="link-home-learn-certify"
                  className="home-learning-link"
                  href="/training/"
                >
                  View training <ChevronRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
          <div className="home-action-panel">
            <SearchForm />
            {primaryTasks.length > 0 && (
              <div className="home-primary-block">
                <h2 className="home-panel-h">Start with a task</h2>
                <ul className="home-primary-tasks">
                  {primaryTasks.map((task) => {
                    const Icon = ICON_MAP[task.iconName] ?? BookOpen;
                    return (
                      <li key={task.id}>
                        <Link
                          data-testid={`link-task-${task.label.toLowerCase().replace(/\W+/g, "-")}`}
                          className="home-primary-task"
                          href={task.href || "/guides/"}
                        >
                          <span className="task-ic" aria-hidden="true">
                            <Icon size={19} />
                          </span>
                          <span>{task.label}</span>
                          <ChevronRight className="home-task-chevron" size={18} aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>
      {data.hotTopics && data.hotTopics.length > 0 && (() => {
        const topTopics = data.hotTopics.slice(0, 4);
        const maxThreads = Math.max(...topTopics.map((t) => t.messagesCount), 1);
        const totalThreads = topTopics.reduce((sum, t) => sum + t.messagesCount, 0) || 1;
        return (
          <section className="wrap home-hot-topics" aria-labelledby="hot-topics-heading">
            <div className="head-row">
              <div>
                <h2 id="hot-topics-heading">What volunteers are talking about</h2>
                <p className="hint">
                  Live discussion volume and most-cited IRS forms from the Roundtable listserv (no
                  member names or message text).
                </p>
              </div>
              <Link href="/reject-codes/">Find e-file reject guidance</Link>
            </div>
            <div className="hot-topics-grid">
              {topTopics.map((topic) => {
                const barWidth = Math.max(12, Math.round((topic.messagesCount / maxThreads) * 100));
                const sharePct = Math.max(1, Math.round((topic.messagesCount / totalThreads) * 100));
                return (
                  <div key={topic.topicAreaId} className="hot-topic-card">
                    <div className="hot-topic-head">
                      <h3>{topic.topicName}</h3>
                      <Badge tone={topic.possibleErrorsCount > 0 ? "b-amber" : "b-blue"}>
                        {sharePct}% · {topic.messagesCount.toLocaleString()}
                      </Badge>
                    </div>
                    <div
                      className="hot-topic-meter"
                      role="img"
                      aria-label={`${topic.topicName}: ${topic.messagesCount.toLocaleString()} threads (${sharePct}% of top topics)`}
                    >
                      <div
                        className={`hot-topic-meter-fill${topic.possibleErrorsCount > 0 ? " is-alert" : ""}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    {topic.topicDescription && (
                      <p className="hot-topic-desc">{topic.topicDescription}</p>
                    )}
                    {topic.namedReferences.length > 0 && (
                      <div className="hot-topic-chips" aria-label={`Most cited in ${topic.topicName}`}>
                        {topic.namedReferences.slice(0, 4).map((reference) => {
                          const label = reference.replace(/\bPub\.?\s+/gi, "Publication ");
                          return (
                            <Link
                              key={reference}
                              className="hot-topic-chip"
                              href={`/search/?q=${encodeURIComponent(reference)}`}
                            >
                              {label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                    <div className="hot-topic-foot">
                      {topic.possibleErrorsCount > 0 ? (
                        <Link className="hot-topic-err" href="/errata/">
                          {topic.possibleErrorsCount} possible publication{" "}
                          {topic.possibleErrorsCount === 1 ? "issue" : "issues"}
                        </Link>
                      ) : (
                        <span className="hint">{topic.latestMonth}</span>
                      )}
                      <Link
                        href={
                          topic.topicAreaId === "software-and-efile"
                            ? "/reject-codes/"
                            : `/guides/?topic=${encodeURIComponent(topic.topicAreaId)}&year=all`
                        }
                      >
                        Open guides
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}
      {secondaryTasks.length > 0 && (
        <section className="wrap home-more-tasks" aria-labelledby="more-tasks-heading">
          <div className="head-row home-more-tasks-head">
            <h2 id="more-tasks-heading">More volunteer tasks</h2>
            <Link href="/guides/">Browse all reference guides</Link>
          </div>
          <ul className="tasks">
            {secondaryTasks.map((task) => {
              const Icon = ICON_MAP[task.iconName] ?? BookOpen;
              return (
                <li key={task.id}>
                  <Link
                    data-testid={`link-task-${task.label.toLowerCase().replace(/\W+/g, "-")}`}
                    className="task"
                    href={task.href || "/guides/"}
                  >
                    <span className="task-ic" aria-hidden="true">
                      <Icon size={21} />
                    </span>
                    <span>{task.label}</span>
                    <ChevronRight className="home-task-chevron" size={18} aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section className="wrap quick-reference-strip" aria-label="Calendar and free tax preparation">
        <div className="quick-ref-copy">
          <div>
            <h2>IRS dates and partner events</h2>
            <p>Review federal tax dates and approved partner learning events. No local appointments or shifts.</p>
          </div>
        </div>
        <div className="quick-ref-links">
          <Link className="btn btn-outline" href="/calendar/">View dates and events <ChevronRight size={17} aria-hidden="true" /></Link>
          {locatorHref && <External href={locatorHref}>{locatorLink?.title || "IRS VITA/TCE site locator"}</External>}
        </div>
      </section>
      <section className="wrap section">
        <details className="home-topics-disclosure">
          <summary>
            <span>Browse all {data.topics.length} reference topics</span>
            <span className="hint">{data.guides.length} published guides</span>
          </summary>
          <div className="grid grid-topics">
            {data.topics.map((topic) => {
              const count = data.guides.filter((guide) => guide.topicArea === topic.id).length;
              const topicHref =
                topic.section === "site_ops"
                  ? `/site-ops/#${topic.id}`
                  : `/guides/?topic=${topic.id}&year=all`;
              return (
                <article className="card topic" key={topic.id}>
                  <h3>
                    <Link href={topicHref}>{topic.name}</Link>
                  </h3>
                  <p>{topic.description}</p>
                  <p className="count" data-testid={`text-topic-count-${topic.id}`}>
                    {count ? `${count} ${count === 1 ? "guide" : "guides"}` : "No guides yet"}
                  </p>
                </article>
              );
            })}
          </div>
        </details>
      </section>
      <section className="wrap section">
        <div className="head-row">
          <h2>Recently reviewed guides</h2>
          <Link href="/guides/">Browse all guides</Link>
        </div>
        <ul className="glist glist-2">
          {newest.map((guide) => (
            <GuideCard guide={guide} key={guide.slug} />
          ))}
        </ul>
      </section>
      <section className="wrap section">
        <div className="split">
          <section className="card">
            <div className="head-row">
              <h2>Publication corrections</h2>
              <Link href="/errata/">Browse verified corrections</Link>
            </div>
            <ul className="ulist">
              {data.corrections.map((item) => (
                <li key={item.id}>
                  <span>
                    <span className="mono">{item.publication}</span> {item.page}:{" "}
                    {plain(item.whatIsWrong)}
                  </span>
                  <Status status={item.status} />
                </li>
              ))}
            </ul>
          </section>
          <section className="card howto">
            <h2>Where the answers come from</h2>
            <ul>
              <li>Published guides link to the IRS sources used to prepare them.</li>
              <li>Assistant answers are checked against the sources they cite.</li>
              <li>Listserv messages and member names are not published here.</li>
              <li>
                Correction entries are checked against cited IRS sources before they are marked
                Verified.
              </li>
            </ul>
          </section>
        </div>
        <p className="ask">
          <MessageCircle size={20} aria-hidden="true" /> Can&apos;t find your answer?{" "}
          <Link href="/assistant/">Ask the Tax law assistant</Link>
          {groupsIoUrl && (
            <>
              {" "}or <External href={groupsIoUrl}>{groupsIoLabel}</External>
            </>
          )}
        </p>
      </section>
    </SiteShell>
  );
}

export function HomePage() {
  return <SiteDataGate section="home">{(data) => <HomePageContent data={data} />}</SiteDataGate>;
}

function GuideIndexPageContent({ data }: { data: SiteBootstrapData }) {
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
            Return-preparation guides, e-file reject fixes, IRS forms, and publication corrections
            for answering questions at the desk. Looking for Quality Site Requirements (QSR),
            grants, or site setup? Visit <Link href="/site-ops/">Site operations</Link>.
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

function GuideDetailPageContent({ data }: { data: SiteBootstrapData }) {
  const [, params] = useRoute("/guides/:slug/");
  const guide = data.guides.find((item) => item.slug === params?.slug);
  const [feedbackStatus, setFeedbackStatus] = useState<{
    kind: "success" | "error";
    title?: string;
    message: string;
    code?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [counts, setCounts] = useState<{ yes: number; no: number } | null>(null);
  const groupsIoUrl = safeHttpsHref(data.settings.groups_io_url || "");
  const groupsIoLabel = data.settings.groups_io_label || groupsIoUrl;

  if (!guide) return <NotFoundPage />;
  const currentGuide = guide;

  const displayCounts = counts ?? currentGuide.helpful;

  async function recordHelpful(helpful: boolean) {
    setSubmitting(true);
    setFeedbackStatus(null);
    try {
      const updated = await submitGuideHelpful(currentGuide.slug, helpful);
      setCounts(updated.helpful);
      setFeedbackStatus({
        kind: "success",
        message: "Thank you — your feedback was saved.",
      });
    } catch (err) {
      const apiError = formatApiError(err, "helpful");
      setFeedbackStatus({
        kind: "error",
        title: apiError.title,
        message: apiError.message,
        code: apiError.code,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SiteShell section="guides">
      <article className="wrap page article">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "Tax prep guides", href: "/guides/" },
            {
              label: topicNameFromList(data.topics, currentGuide.topicArea),
              href: `/guides/?topic=${currentGuide.topicArea}&year=all`,
            },
            { label: currentGuide.title },
          ]}
        />
        <h1>{currentGuide.title}</h1>
        <ul className="meta">
          <li>
            <CalendarDays size={18} />
            Tax year {currentGuide.taxYear} returns
          </li>
          <li>
            <Check size={18} />
            Last reviewed {formatDate(currentGuide.lastReviewedOn)}
          </li>
          {currentGuide.nextReviewOn && (
            <li>
              Next review:{" "}
              {new Date(`${currentGuide.nextReviewOn}T12:00:00`).toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
              })}
              {currentGuide.reviewTrigger ? `, ${currentGuide.reviewTrigger}` : ""}
            </li>
          )}
        </ul>
        <GuideContent guide={currentGuide} />
        {currentGuide.slug === "itin-form-w7-and-prwora-refundable-credit-rules" && (
          <PrworaEligibilityChecker />
        )}
        <div className="btn-row actions">
          <Link
            data-testid="link-guide-print"
            className="btn btn-outline"
            href={`/guides/${currentGuide.slug}/print/`}
          >
            <Printer size={18} /> Print or save PDF
          </Link>
        </div>
        <section className="helpful">
          <h2>Was this guide helpful?</h2>
          <div className="btn-row" role="group" aria-label="Was this guide helpful?">
            <button
              data-testid="button-helpful-yes"
              className="btn btn-outline"
              type="button"
              disabled={submitting}
              aria-busy={submitting}
              onClick={() => void recordHelpful(true)}
            >
              {submitting ? "Saving…" : `Yes (${displayCounts.yes})`}
            </button>
            <button
              data-testid="button-helpful-no"
              className="btn btn-outline"
              type="button"
              disabled={submitting}
              aria-busy={submitting}
              onClick={() => void recordHelpful(false)}
            >
              {submitting ? "Saving…" : `No (${displayCounts.no})`}
            </button>
          </div>
          {feedbackStatus?.kind === "error" ? (
            <div
              className="alert alert-warn stack-gap"
              data-testid="status-helpful-response"
              data-error-code={feedbackStatus.code}
              role="alert"
            >
              <strong>{feedbackStatus.title}.</strong> {feedbackStatus.message}
            </div>
          ) : (
            <p
              className="thanks"
              data-testid="status-helpful-response"
              role="status"
              aria-live="polite"
            >
              {feedbackStatus?.message ?? ""}
            </p>
          )}
          <p>
            Found an outdated step or IRS change in this guide?{" "}
            <Link
              href={buildReportCorrectionHref({
                pub: `Guide: ${guide.title}`,
                page: `TY ${guide.taxYear}`,
                note: `Outdated guidance or source change in "${guide.title}": `,
                source: guide.sources[0]?.url,
              })}
              data-testid={`link-report-guide-${guide.slug}`}
            >
              Report a correction
            </Link>
            {groupsIoUrl && (
              <>
                {" "}· Or ask the community on <External href={groupsIoUrl}>{groupsIoLabel}</External>
              </>
            )}
          </p>
        </section>
      </article>
    </SiteShell>
  );
}

export function GuideDetailPage() {
  return (
    <SiteDataGate section="guides">{(data) => <GuideDetailPageContent data={data} />}</SiteDataGate>
  );
}

function PrintGuidePageContent({ data }: { data: SiteBootstrapData }) {
  const [, params] = useRoute("/guides/:slug/print/");
  const guide = data.guides.find((item) => item.slug === params?.slug);
  if (!guide) return <NotFoundPage />;
  type Block =
    | { kind: "paragraph"; text: string }
    | { kind: "steps"; items: string[] }
    | { kind: "table"; columns: string[]; rows: string[][] };

  const siteTitle = data.settings.site_title || "";
  const footerDisclaimer = data.settings.footer_disclaimer || "";

  return (
    <SiteShell section="guides">
      <div className="wrap">
        <div className="print-ctl">
          <p>
            <Link href={`/guides/${guide.slug}/`}>Back to guide</Link>
          </p>
          <p className="muted">
            To save as PDF, use your browser&apos;s Print or Share menu. This page is sized for US
            Letter paper.
          </p>
          <button
            data-testid="button-print"
            className="btn btn-outline"
            onClick={() => window.print()}
          >
            <Printer size={17} /> Print
          </button>
        </div>
        <article className="sheet">
          <div className="sh-top">
            <span>{siteTitle} | Topic guide</span>
            <span>Data as of {formatDate(data.contentAsOf)}</span>
          </div>
          <h1>{guide.title}</h1>
          <p>
            Tax year {guide.taxYear} returns | Last reviewed {formatDate(guide.lastReviewedOn)}
          </p>
          <div className="callout">
            <p>
              <strong>Short answer:</strong> {plain(guide.shortAnswer)}
            </p>
            <p>
              <strong>Scope:</strong> {plain(guide.scope)}
            </p>
            <p>
              <strong>Source:</strong> {plain(guide.sourceLine)}
            </p>
            <p>
              <strong>At your site:</strong> {plain(guide.atYourSite)}
            </p>
          </div>
          {guide.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {(section.blocks as Block[]).map((block, index) =>
                block.kind === "paragraph" ? (
                  <p key={index}>{plain(block.text)}</p>
                ) : block.kind === "steps" ? (
                  <ol key={index}>
                    {block.items.map((item) => (
                      <li key={item}>{plain(item)}</li>
                    ))}
                  </ol>
                ) : (
                  <table className="limits" key={index}>
                    <thead>
                      <tr>
                        {block.columns.map((column) => (
                          <th key={column}>{column}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row) => (
                        <tr key={row.join("|")}>
                          {row.map((cell) => (
                            <td key={cell}>{plain(cell)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ),
              )}
            </section>
          ))}
          <h2>Primary sources</h2>
          <ul className="steps">
            {guide.sources.map((source) => (
              <li key={source.url}>
                {source.label}: <span className="url">{source.url}</span>
              </li>
            ))}
          </ul>
          <div className="sh-foot">{footerDisclaimer}</div>
        </article>
      </div>
    </SiteShell>
  );
}

export function PrintGuidePage() {
  return (
    <SiteDataGate section="guides">{(data) => <PrintGuidePageContent data={data} />}</SiteDataGate>
  );
}

function guideSearchableText(guide: LiveGuide): string {
  const sectionText = guide.sections.flatMap((section) => [
    section.heading,
    ...section.blocks.map((block) =>
      block.kind === "paragraph"
        ? block.text
        : block.kind === "steps"
          ? block.items.join(" ")
          : `${block.caption} ${block.columns.join(" ")} ${block.rows.flat().join(" ")}`,
    ),
  ]);
  const optionText = (guide.options ?? []).flatMap((option) => [
    option.title,
    option.bestFor,
    option.whatToDo,
    option.downside,
  ]);
  const sourceText = guide.sources.flatMap((source) => [source.label, source.why]);
  return [
    guide.title,
    guide.summary,
    guide.shortAnswer,
    guide.scope,
    guide.sourceLine,
    guide.atYourSite,
    guide.references.join(" "),
    guide.keywords.join(" "),
    ...sectionText,
    ...optionText,
    ...sourceText,
  ].join(" ");
}

function SiteSearchPageContent({ data }: { data: SiteBootstrapData }) {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const q = (params.get("q") ?? "").trim();
  const defaultYear = String(data.activeTaxYear);
  const validYears = new Set(data.taxSeasons.map((s) => String(s.taxYear)));
  const rawYear = params.get("year");
  const year =
    rawYear === "all" || (rawYear && validYears.has(rawYear)) ? rawYear : defaultYear;
  const yearLabel =
    year === "all" ? formatTaxYearsRange(data.taxSeasons) : `${year} returns`;

  const guides = data.guides.filter(
    (guide) =>
      (year === "all" || String(guide.taxYear) === year) &&
      q &&
      textMatch(guideSearchableText(guide), q),
  );
  const corrections = q
    ? data.corrections.filter((item) =>
        textMatch(
          `${item.publication} ${item.page} ${item.alsoAffects} ${item.whatIsWrong} ${item.whatToDoInstead} ${item.primarySources.map((source) => source.label).join(" ")}`,
          q,
        ),
      )
    : [];
  const files = q
    ? data.files.filter(
        (file) =>
          Boolean(safeHttpsHref(file.externalUrl || "")) &&
          textMatch(`${file.title} ${file.tag} ${file.note}`, q),
      )
    : [];
  const links = q
    ? data.links.filter(
        (link) =>
          Boolean(safeHttpsHref(link.url)) &&
          textMatch(`${link.title} ${link.description}`, q),
      )
    : [];
  const parameters = q
    ? data.parameters.filter(
        (param) =>
          (year === "all" || String(param.taxYear) === year) &&
          textMatch(
            `${param.label} ${param.parameterKey} ${param.valueText} ${param.authorityCitation} ${param.notes} ${param.taxYear}`,
            q,
          ),
      )
    : [];
  const rejectCodes = q
    ? (data.rejectCodes ?? []).filter((rc) =>
        textMatch(
          `${rc.code} ${rc.title} ${rc.category} ${rc.summary} ${rc.taxslayerPath} ${rc.relatedForms.join(" ")} ${rc.fixSteps.join(" ")}`,
          q,
        ),
      )
    : [];
  const hits =
    guides.length +
    corrections.length +
    files.length +
    links.length +
    parameters.length +
    rejectCodes.length;

  return (
    <SiteShell section="search">
      <div className="wrap page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Search" }]} />
        {!q ? (
          <>
            <h1>Search volunteer references</h1>
            <div className="card">
              <SearchForm key="empty" label="Search guides, figures, forms and more" />
            </div>
          </>
        ) : hits ? (
          <>
            <h1>Search results</h1>
            <div className="alert" data-testid="status-search-results">
              Results for <strong>{q}</strong>, {yearLabel}.
            </div>
            {rejectCodes.length > 0 && (
              <section>
                <h2>E-file reject guidance</h2>
                <div className="card">
                  <ul className="ulist">
                    {rejectCodes.map((rc) => (
                      <li key={rc.code}>
                        <span>
                          <Link href="/reject-codes/">
                            <span className="mono">{rc.code}</span>
                          </Link>{" "}
                          — <strong>{rc.title}</strong>: {rc.summary}
                        </span>
                        <Badge tone={rc.severity === "very-common" ? "b-amber" : "b-gray"}>
                          {rc.category}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}
            {parameters.length > 0 && (
              <section>
                <h2>Tax-year figures and thresholds</h2>
                <div className="card">
                  <ul className="ulist">
                    {parameters.map((param) => (
                      <li key={param.id}>
                        <span>
                          <strong>{param.label}</strong> ({param.taxYear}):{" "}
                          <span className="mono">{param.valueText}</span> —{" "}
                          {param.authorityUrl ? (
                            <External href={param.authorityUrl}>
                              {param.authorityCitation}
                            </External>
                          ) : (
                            param.authorityCitation
                          )}
                        </span>
                        <Badge tone="b-blue">TY {param.taxYear}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}
            {guides.length > 0 && (
              <section>
                <h2>Tax prep guides</h2>
                <ul className="glist">
                  {guides.map((guide) => (
                    <GuideCard key={guide.slug} guide={guide} />
                  ))}
                </ul>
              </section>
            )}
            {corrections.length > 0 && (
              <section>
                <h2>Publication corrections</h2>
                <div className="card">
                  <ul className="ulist">
                    {corrections.map((item) => (
                      <li key={item.id}>
                        <span>
                          <Link href="/errata/">
                            <span className="mono">{item.publication}</span> {item.page}
                          </Link>
                          : {plain(item.whatIsWrong)}
                        </span>
                        <Status status={item.status} />
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}
            {files.length > 0 && (
              <section>
                <h2>Forms and desk aids</h2>
                <ul className="flist">
                  {files.map((file) => {
                    const externalUrl = safeHttpsHref(file.externalUrl || "");
                    return (
                      <li className="fitem" key={file.id}>
                        <FileText />
                        <div className="f-body">
                          <h3>
                            <External href={externalUrl}>{file.title}</External>
                          </h3>
                          <p>{file.note}</p>
                        </div>
                        <Badge tone="b-gray">{file.tag}</Badge>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            {links.length > 0 && (
              <section>
                <h2>Related reference links</h2>
                <ul className="flist">
                  {links.map((link) => (
                    <li className="fitem" key={link.id}>
                      <FolderOpen />
                      <div className="f-body">
                        <h3>
                          <External href={link.url}>{plain(link.title)}</External>
                        </h3>
                        {link.description && <p>{link.description}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="card stack-gap">
              <SearchForm key={q} label="Search again" defaultValue={q} />
            </div>
          </>
        ) : (
          <>
            <h1>
              Nothing found for ‘{q}’ in {yearLabel}.
            </h1>
            <p className="lead">
              Try a form number, publication page, or reject code. You can also ask the Tax law
              assistant a source-grounded question.
            </p>
            <div className="row-actions">
              <Link className="btn" href="/assistant/">
                Ask Tax law assistant
              </Link>
              <Link className="btn btn-outline" href="/errata/">
                Browse publication corrections
              </Link>
            </div>
            <div className="card stack-gap">
              <SearchForm key={q} label="Search again" defaultValue={q} />
            </div>
          </>
        )}
      </div>
    </SiteShell>
  );
}

export function SiteSearchPage() {
  return <SiteDataGate>{(data) => <SiteSearchPageContent data={data} />}</SiteDataGate>;
}

function ErrataPageContent({ data }: { data: SiteBootstrapData }) {
  const searchStr = useSearch();
  const [publication, setPublication] = useState("");
  const [page, setPage] = useState("");
  const [what, setWhat] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    title?: string;
    message: string;
    code?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(searchStr);
    const pubParam = sp.get("pub")?.trim() ?? "";
    const pageParam = sp.get("page")?.trim() ?? "";
    const noteParam = sp.get("note")?.trim() ?? "";
    const sourceParam = sp.get("source")?.trim() ?? "";
    if (pubParam || pageParam || noteParam || sourceParam) {
      if (pubParam) setPublication(pubParam.slice(0, 120));
      if (pageParam) setPage(pageParam.slice(0, 40));
      if (noteParam) setWhat(noteParam.slice(0, 1500));
      if (sourceParam && sourceParam.startsWith("https://")) {
        setSourceUrl(sourceParam.slice(0, 500));
      }
      const el = document.getElementById("report-correction");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [searchStr]);

  const corrections = data.corrections.filter((item) => item.showOnSite);
  const verifiedCount = corrections.filter((item) => item.status === "Verified").length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (containsPersonalDetails(`${publication} ${page} ${what} ${sourceUrl}`)) {
      setNotice({
        kind: "error",
        title: "Submission blocked for taxpayer privacy",
        message: TAXPAYER_ID_FORM_MESSAGE,
        code: "PII_BLOCKED",
      });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      const result = await submitErrataReport({
        publication,
        page,
        whatIsWrong: what,
        primarySourceUrl: sourceUrl,
      });
      setNotice({
        kind: "success",
        title: "Report saved",
        message: result.message,
      });
      setPublication("");
      setPage("");
      setWhat("");
      setSourceUrl("");
    } catch (err) {
      const apiError = formatApiError(err, "errata");
      setNotice({
        kind: "error",
        title: apiError.title,
        message: apiError.message,
        code: apiError.code,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SiteShell section="guides">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: "Tax prep reference", href: "/guides/" },
              { label: "Publication corrections" },
            ]}
          />
          <p className="eyebrow">Tax prep reference</p>
          <h1>Publication corrections</h1>
          <p className="lead">
            Check verified corrections to IRS volunteer publications before using a page during
            return preparation or review.
          </p>
          <PrepReferenceSubnav active="errata" />
        </div>
      </section>
      <div className="wrap page section-body">
        {verifiedCount === 0 && (
          <CollapsibleNotice
            tone="warn"
            title="No corrections are verified yet"
            summary="Entries remain unpublished until moderator verification"
          >
            <p>
              Listed entries are checked against cited IRS sources. They remain unverified until a
              moderator completes the review.
            </p>
          </CollapsibleNotice>
        )}
        <p>
          <a className="btn btn-outline" href="#report-correction">
            Report a publication issue
          </a>
        </p>
        <div className="tbl-wrap">
          <table className="tbl stack">
            <caption>Published corrections to IRS volunteer publications, with source and review status.</caption>
            <thead>
              <tr>
                {[
                  "Publication and page",
                  "What is wrong",
                  "Do this instead",
                  "Status",
                  "Verified on",
                  "IRS source",
                  "Action",
                ].map((value) => (
                  <th scope="col" key={value}>
                    {value}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {corrections.map((item) => (
                <tr key={item.id}>
                  <td data-label="Publication and page">
                    <span className="mono">{item.publication}</span> {item.page}
                    {item.taxYear ? <span className="small muted"> (TY {item.taxYear})</span> : null}
                  </td>
                  <td data-label="What is wrong">
                    <InlineText text={item.whatIsWrong} />
                  </td>
                  <td data-label="Do this instead">
                    <InlineText text={item.whatToDoInstead} />
                    {item.relatedGuideSlug && (
                      <>
                        {" "}
                        <Link href={`/guides/${item.relatedGuideSlug}/`}>Read the guide</Link>
                      </>
                    )}
                  </td>
                  <td data-label="Status">
                    <Status status={item.status} />
                  </td>
                  <td data-label="Verified on">
                    {item.verifiedOn ? formatDate(item.verifiedOn) : "Not yet verified"}
                  </td>
                  <td data-label="IRS source">
                    <ul className="srcs">
                      {item.primarySources.map((source) => (
                        <li key={source.url}>
                          <External href={source.url}>{source.label}</External>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td data-label="Action">
                    <a
                      className="btn btn-outline btn-sm"
                      href="#report-correction"
                      data-testid={`link-report-${item.id}`}
                      onClick={() => {
                        setPublication(item.publication);
                        setPage(item.page);
                      }}
                    >
                      Flag an update
                    </a>
                  </td>
                </tr>
              ))}
              {corrections.length === 0 && (
                <tr>
                  <td colSpan={7}>No published corrections are listed. You can report an issue for review below.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <section className="formbox" id="report-correction">
          <h2>Report a publication issue</h2>
          <CollapsibleNotice
            tone="info"
            title="Review & privacy details"
            summary="Reviewed before publishing; no taxpayer details"
          >
            <p>
              The publication, page, description, and optional IRS source link are saved for
              moderator review. A report appears publicly only after source verification. Do not
              include taxpayer or client details. The automatic filter checks common taxpayer-ID,
              email, and phone patterns; it does not reliably identify names or addresses.
            </p>
          </CollapsibleNotice>
          {notice && (
            <div
              className={`alert ${notice.kind === "error" ? "alert-warn" : "alert-ok"}`}
              data-testid="status-report-result"
              data-error-code={notice.code}
              role={notice.kind === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              {notice.title && <strong>{notice.title}. </strong>}
              {notice.message}
            </div>
          )}
          <form onSubmit={(e) => void submit(e)}>
            <div className="grid grid-2">
              <div className="field">
                <label className="label" htmlFor="report-publication">
                  Publication
                </label>
                <input
                  data-testid="input-report-publication"
                  className="input"
                  id="report-publication"
                  maxLength={120}
                  required
                  value={publication}
                  onChange={(event) => setPublication(event.target.value)}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="report-page">
                  Page or tab
                </label>
                <input
                  data-testid="input-report-page"
                  className="input"
                  id="report-page"
                  maxLength={40}
                  value={page}
                  onChange={(event) => setPage(event.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="report-what">
                What needs review?
              </label>
              <textarea
                data-testid="input-report-details"
                className="input"
                id="report-what"
                required
                maxLength={1500}
                value={what}
                onChange={(event) => setWhat(event.target.value)}
              />
              <p className="hint">
                Describe the publication error only. Never include taxpayer or client details;
                automatic checks do not reliably identify names or addresses.
              </p>
            </div>
            <div className="field">
              <label className="label" htmlFor="report-source">
                IRS source URL (optional)
              </label>
              <input
                data-testid="input-report-source"
                className="input"
                id="report-source"
                type="url"
                maxLength={500}
                value={sourceUrl}
                onChange={(event) => setSourceUrl(event.target.value)}
              />
            </div>
            <button
              data-testid="button-report-preview"
              className="btn"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Submitting…" : "Submit correction report"}
            </button>
          </form>
        </section>
      </div>
    </SiteShell>
  );
}

export function ErrataPage() {
  return (
    <SiteDataGate section="guides">{(data) => <ErrataPageContent data={data} />}</SiteDataGate>
  );
}

function FilesPageContent({ data }: { data: SiteBootstrapData }) {
  const [tag, setTag] = useState(new URLSearchParams(window.location.search).get("tag") ?? "");
  const eligibleFiles = data.files.filter((file) => Boolean(safeHttpsHref(file.externalUrl || "")));
  const fileTags = [...new Set(eligibleFiles.map((file) => file.tag).filter(Boolean))];
  const files = eligibleFiles.filter((file) => !tag || file.tag === tag);
  const tools = data.links.filter(
    (link) => link.kind === "tool" && Boolean(safeHttpsHref(link.url)),
  );

  return (
    <SiteShell section="guides">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: "Tax prep reference", href: "/guides/" },
              { label: "Forms and desk aids" },
            ]}
          />
          <p className="eyebrow">Tax prep reference</p>
          <h1>Forms and desk aids</h1>
          <p className="lead">
            Official IRS forms, publications, and return-prep desk aids linked directly to their
            primary sources. Looking for grant and coordinator links? Visit{" "}
            <Link href="/site-ops/">Site operations</Link>.
          </p>
          <PrepReferenceSubnav active="files" />
        </div>
      </section>
      <div className="wrap page section-body">
        <CollapsibleNotice
          tone="info"
          title="Direct IRS links"
          summary="Links open official IRS sources; no local PDF copies"
        >
          <p>
            External IRS publications link directly to their official source; no copy is stored in
            this app.
          </p>
        </CollapsibleNotice>
        {tools.length > 0 && (
          <section className="card files-top">
            <h2>Official directories and tools</h2>
            <ul className="flist">
              {tools.map((item) => (
                <li className="fitem" key={item.id}>
                  <FolderOpen />
                  <div className="f-body">
                    <h3>
                      <External href={item.url}>{plain(item.title)}</External>
                    </h3>
                    <p>{item.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="card files-card">
          <h2>Desk aids and checklists</h2>
          <fieldset className="seg">
            <legend className="label">Show</legend>
            <div className="seg-opts">
              {["", ...fileTags].map((value) => (
                <label className="seg-opt" key={value || "all"}>
                  <input
                    data-testid={`radio-file-tag-${value || "all"}`}
                    type="radio"
                    name="tag"
                    value={value}
                    checked={tag === value}
                    onChange={() => setTag(value)}
                  />
                  <span>
                    {value === "" ? "All" : value === "Evergreen" ? "Works every year" : value}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="result-note" role="status" data-testid="status-file-count">
            {files.length} {files.length === 1 ? "item" : "items"}
            {tag ? `: ${tag}` : ""}.
          </p>
          {files.length ? (
            <ul className="flist">
              {files.map((file) => {
                const externalUrl = safeHttpsHref(file.externalUrl || "");
                let cleanNote = file.note || "";
                while (cleanNote.endsWith(".")) {
                  cleanNote = cleanNote.slice(0, -1);
                }
                return (
                  <li className="fitem" key={file.id}>
                    <div className="f-body">
                      <h3>
                        <a
                          data-testid={`link-external-file-${file.id}`}
                          href={externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {file.title}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      </h3>
                      {cleanNote && <p>{cleanNote}.</p>}
                    </div>
                    <Badge tone="b-gray">{file.tag}</Badge>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="card no-results-box" data-testid="status-files-empty">
              <h3>No resources match this filter</h3>
              <p>Choose another resource type or select “All” to review the available desk aids.</p>
            </div>
          )}
        </section>
      </div>
    </SiteShell>
  );
}

export function FilesPage() {
  return (
    <SiteDataGate section="guides">{(data) => <FilesPageContent data={data} />}</SiteDataGate>
  );
}

function SiteOpsPageContent({ data }: { data: SiteBootstrapData }) {
  const siteOpsTopics = data.topics.filter(
    (topic) => topic.section === "site_ops" || topic.section === "both",
  );
  const coordinatorLinks = data.links.filter(
    (link) =>
      (link.kind === "starter-link" || link.topic === "site-operations") &&
      Boolean(safeHttpsHref(link.url)),
  );
  const uniqueCoordinatorLinks = coordinatorLinks.filter(
    (link, idx) => coordinatorLinks.findIndex((item) => item.id === link.id) === idx,
  );

  return (
    <SiteShell section="site-ops">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Site operations" }]} />
          <p className="eyebrow">Coordinators, QSR &amp; program operations</p>
          <h1>Site operations</h1>
          <p className="lead">
            Quality Site Requirements (QSR), SPEC (Stakeholder Partnerships, Education and
            Communication) grants, intake procedures, virtual site models, and coordinator
            references—separated from day-to-day return preparation.
          </p>
        </div>
      </section>
      <div className="wrap page section-body">
        <div className="grid grid-2 files-top">
          <section className="card">
            <h2>Coordinator and program links</h2>
            {uniqueCoordinatorLinks.length > 0 ? (
              <ul className="plain">
                {uniqueCoordinatorLinks.map((item) => (
                  <li key={item.id}>
                    <External href={item.url}>{plain(item.title)}</External>
                    {item.description && (
                      <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>
                        {item.description}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No coordinator or program links are currently listed.</p>
            )}
          </section>
          <section className="card">
            <h2>Related volunteer areas</h2>
            <ul className="plain">
              <li>
                <Link href="/training/">Training — site coordinator path</Link>
                <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>
                  Review the coordinator learning path, shared volunteer requirements, and IRS
                  certification links.
                </p>
              </li>
              <li>
                <Link href="/calendar/">IRS dates and partner events</Link>
                <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>
                  Check federal tax dates or submit a partner learning event for moderator review.
                </p>
              </li>
              <li>
                <Link href="/guides/">Tax prep reference</Link>
                <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>
                  Switch to return-preparation guides, IRS forms, and publication corrections.
                </p>
              </li>
            </ul>
          </section>
        </div>

        {siteOpsTopics.map((topic) => {
          const guides = data.guides.filter((guide) => guide.topicArea === topic.id);
          return (
            <section className="section" id={topic.id} key={topic.id}>
              <h2>{topic.name}</h2>
              <p className="muted">{topic.description}</p>
              {guides.length > 0 ? (
                <ul className="glist glist-2">
                  {guides.map((guide) => (
                    <GuideCard key={guide.slug} guide={guide} />
                  ))}
                </ul>
              ) : (
                <p className="muted">No published guides in this area yet.</p>
              )}
            </section>
          );
        })}
      </div>
    </SiteShell>
  );
}

export function SiteOpsPage() {
  return (
    <SiteDataGate section="site-ops">{(data) => <SiteOpsPageContent data={data} />}</SiteDataGate>
  );
}

export function NotFoundPage() {
  return (
    <SiteShell>
      <div className="wrap page">
        <p className="badge b-gray">404 · Page not found</p>
        <h1>We could not find that page</h1>
        <p className="lead">Check the address, or return to a published volunteer reference.</p>
        <div className="btn-row">
          <Link className="btn" href="/">
            Go to the home page
          </Link>
          <Link className="btn btn-outline" href="/guides/">
            Browse tax prep guides
          </Link>
        </div>
      </div>
    </SiteShell>
  );
}
