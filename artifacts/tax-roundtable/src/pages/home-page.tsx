import { Link } from "wouter";
import {
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  FolderOpen,
  MessageCircle,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { SearchForm } from "@/components/search-form";
import { SiteWalkthrough } from "@/components/site-walkthrough";
import {
  External,
  GuideCard,
  safeHttpsHref,
  SiteDataGate,
  SiteShell,
  Status,
} from "@/components/content-ui";
import { plain, type SiteShellData } from "@/lib/site-data";

const HOME_ICON_MAP: Record<string, LucideIcon> = {
  Check,
  Search,
  FileText,
  BookOpen,
  ShieldCheck,
  FolderOpen,
};

function HomePageContent({ data }: { data: SiteShellData }) {
  const newest = [...data.guides]
    .sort((a, b) => b.lastReviewedOn.localeCompare(a.lastReviewedOn))
    .slice(0, 4);
  const tasks = [...data.prompts]
    .filter((p) => p.placement === "home_task")
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const primaryTasks = tasks.slice(0, 4);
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
              Tax answers for VITA and TCE volunteers, each with its IRS source. This site does not
              prepare returns or make appointments.
            </p>
            <div className="home-learning-callout">
              <div className="home-learning-copy">
                <p className="home-learning-title">New or returning volunteer?</p>
                <p className="home-learning-desc">
                  See the training and certification steps for your role.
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
            <p className="muted" style={{ marginTop: "0.5rem", fontSize: "0.875rem" }}>
              Site search finds guides, figures, and reject codes. For step-by-step tax questions, use the{" "}
              <Link href="/assistant/">Tax law assistant</Link>.
            </p>
            {primaryTasks.length > 0 && (
              <div className="home-primary-block">
                <h2 className="home-panel-h">Start with a task</h2>
                <ul className="home-primary-tasks">
                  {primaryTasks.map((task) => {
                    const Icon = HOME_ICON_MAP[task.iconName] ?? BookOpen;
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
      <section className="wrap quick-reference-strip" aria-label="Quick tools and calendar">
        <div className="quick-ref-copy">
          <div>
            <h2>Checks, handouts and dates</h2>
            <p>For the front desk and quality review. Never enter a client’s name or Social Security number.</p>
          </div>
        </div>
        <div className="quick-ref-links">
          <Link className="btn btn-outline" href="/prwora/">Refundable credits check</Link>
          <Link className="btn btn-outline" href="/tools/">Calculators and checks</Link>
          <Link className="btn btn-outline" href="/handouts/">Handouts to print</Link>
          <Link className="btn btn-outline" href="/calendar/">Dates and events</Link>
          {locatorHref && <External href={locatorHref}>{locatorLink?.title || "IRS VITA/TCE site locator"}</External>}
        </div>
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
              <Link href="/errata/">
                {data.corrections.length > 4
                  ? `View all ${data.corrections.length} corrections`
                  : "Browse verified corrections"}
              </Link>
            </div>
            <ul className="ulist">
              {data.corrections.slice(0, 4).map((item) => (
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
            <SiteWalkthrough siteTitle={data.settings.site_title} surface="home" />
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
