import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { SearchForm } from "@/components/search-form";
import { SiteWalkthrough } from "@/components/site-walkthrough";
import {
  External,
  safeHttpsHref,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { formatDate, plain, type SiteShellData } from "@/lib/site-data";

interface CourtWatchPreview {
  id: string;
  caseName: string;
  nextDate: string;
  statusToday: string;
  appliesToday: boolean;
}

function getCourtWatchPreview(raw?: string): CourtWatchPreview[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { courtWatch?: CourtWatchPreview[] };
    return (parsed.courtWatch ?? []).slice(0, 3);
  } catch {
    return [];
  }
}

function HomePageContent({ data }: { data: SiteShellData }) {
  const newest = useMemo(
    () =>
      data.guides
        .toSorted((a, b) => b.lastReviewedOn.localeCompare(a.lastReviewedOn))
        .slice(0, 6),
    [data.guides],
  );
  const courtWatch = useMemo(
    () => getCourtWatchPreview(data.settings.law_watch_2027_json),
    [data.settings.law_watch_2027_json],
  );
  const groupsIoUrl = safeHttpsHref(data.settings.groups_io_url || "");
  const groupsIoLabel = data.settings.groups_io_label || groupsIoUrl;
  const locatorLink = data.links.find((item) => item.id === "irs-vita-tce-site-locator");
  const locatorHref = locatorLink ? safeHttpsHref(locatorLink.url) : "";
  const activeSeason = data.taxSeasons.find((season) => season.isActive);

  return (
    <SiteShell section="home">
      {/* Tier 1: Calm Editorial Masthead & Single Dominant Search Anchor */}
      <section className="ed-hero">
        <div className="wrap ed-hero-inner">
          <div className="ed-hero-copy">
            <p className="ed-kicker">
              Tax Year {data.activeTaxYear}
              {activeSeason ? ` · ${activeSeason.filingSeasonYear} Filing Season` : ""}
              {data.contentAsOf ? ` · Verified ${formatDate(data.contentAsOf)}` : ""}
            </p>
            <h1 className="ed-hero-title">
              Field reference for VITA &amp; TCE volunteers
            </h1>
            <p className="ed-hero-lead">
              IRS-cited guides, verified tax limits, 2027 law changes, and printable handouts for
              intake, return prep, and quality review—without saving taxpayer data.
            </p>
            <div className="ed-hero-search">
              <SearchForm />
              <p className="ed-hero-search-hint">
                Searches {data.guides.length} guides, 200+ tax numbers, e-file rejects, and IRS
                letters. Never enter a taxpayer’s name or SSN.
              </p>
            </div>
          </div>

          <aside className="ed-hero-brief" aria-label="2027 filing season watch">
            <p className="ed-brief-label">2027 Season Alert</p>
            <h2 className="ed-brief-title">Key 2027 rules to know</h2>
            <ul className="ed-brief-list">
              <li>
                <strong>H.R. 11373 (signed Dec. 28, 2026):</strong> Tax Court review for credit
                bans and $100K small-case limit apply now; EITC offset relief &amp; $0 payment-plan
                fee start Dec. 28, 2027.
              </li>
              <li>
                <strong>12-month refund protection:</strong> Federal refunds do not count as income
                or assets for SNAP, Medicaid, or SSI for 12 months.
              </li>
              <li>
                <strong>Rules under review:</strong> Refundable credit limits (T.D. 10064) and the
                Form 1040 citizenship question have January 2027 court dates.
              </li>
            </ul>
            <Link className="ed-brief-link" href="/law-watch/" data-testid="link-home-law-watch">
              See 2027 law &amp; rule watch <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </section>

      {/* Tier 2: Three Distinct Volunteer Workflows (Clean Architectural Row) */}
      <section className="wrap ed-workflows" aria-label="Volunteer workflows">
        <div className="ed-workflow-grid">
          <div className="ed-workflow-col">
            <p className="ed-col-index">01 · Return Preparation</p>
            <h2>Intake, prep &amp; quality review</h2>
            <p className="ed-col-desc">
              Verify income limits, credit rules, reject fixes, and IRS notices during intake,
              return preparation, and quality review.
            </p>
            <ul className="ed-workflow-links">
              <li>
                <Link href="/guides/">How-to guides ({data.guides.length})</Link>
              </li>
              <li>
                <Link href="/figures/">Tax numbers &amp; thresholds</Link>
              </li>
              <li>
                <Link href="/letters-and-rejects/">IRS letters &amp; e-file rejects</Link>
              </li>
              <li>
                <Link href="/prwora/">Refundable credits &amp; immigration check</Link>
              </li>
              <li>
                <Link href="/tools/">Calculators &amp; tipped-job lookup</Link>
              </li>
              <li>
                <Link href="/handouts/">Printable client &amp; site handouts</Link>
              </li>
            </ul>
          </div>

          <div className="ed-workflow-col">
            <p className="ed-col-index">02 · 2027 Law &amp; Benefits</p>
            <h2>Rule watch, dates &amp; referrals</h2>
            <p className="ed-col-desc">
              Track what applies today versus pending court stays, refund protections, and TAS/LITC
              escalations.
            </p>
            <ul className="ed-workflow-links">
              <li>
                <Link href="/law-watch/">2027 law, benefits &amp; rule watch</Link>
              </li>
              <li>
                <Link href="/guides/taxpayer-assistance-and-service-act-hr-11373/">
                  H.R. 11373 effective-date timeline
                </Link>
              </li>
              <li>
                <Link href="/guides/refund-asset-shield-benefits-and-consent-rules/">
                  12-month refund protection &amp; client consent
                </Link>
              </li>
              <li>
                <Link href="/guides/litc-tas-and-identity-theft-escalation-benchmarks/">
                  When to refer to TAS (Form 911) or an LITC
                </Link>
              </li>
              <li>
                <Link href="/calendar/">National IRS dates &amp; partner events</Link>
              </li>
            </ul>
          </div>

          <div className="ed-workflow-col">
            <p className="ed-col-index">03 · Training &amp; Site Ops</p>
            <h2>Certification &amp; coordination</h2>
            <p className="ed-col-desc">
              Role-based certification paths, Quality Site Requirements, verified errata, and cited
              Q&amp;A.
            </p>
            <ul className="ed-workflow-links">
              <li>
                <Link href="/training/" data-testid="link-home-learn-certify">
                  Volunteer training by role ({data.trainingRoleOptions.length} roles)
                </Link>
              </li>
              <li>
                <Link href="/site-ops/">Site operations, QSR &amp; security plans</Link>
              </li>
              <li>
                <Link href="/files/">Official IRS forms &amp; publications</Link>
              </li>
              <li>
                <Link href="/errata/">
                  Publication corrections ({data.corrections.length} verified)
                </Link>
              </li>
              <li>
                <Link href="/assistant/">Ask the cited Tax law assistant</Link>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Tier 3: Asymmetric Editorial Reading Feed (Guides Ledger + Watch Sidebar) */}
      <section className="wrap ed-feed" aria-label="Latest verified guidance and alerts">
        <div className="ed-feed-grid">
          <div className="ed-feed-main">
            <div className="ed-section-head">
              <h2>Recently verified guides</h2>
              <Link className="ed-more-link" href="/guides/">
                All {data.guides.length} guides <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <ul className="ed-guide-ledger">
              {newest.map((guide) => {
                const refs = guide.references.slice(0, 3).join(" · ");
                return (
                  <li className="ed-guide-row" key={guide.slug}>
                    <div className="ed-guide-row-meta">
                      <span className="ed-tabular">Reviewed {formatDate(guide.lastReviewedOn)}</span>
                      {refs ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{refs}</span>
                        </>
                      ) : null}
                    </div>
                    <h3>
                      <Link
                        data-testid={`link-guide-${guide.slug}`}
                        href={`/guides/${guide.slug}/`}
                      >
                        {guide.title}
                      </Link>
                    </h3>
                    <p>{guide.summary}</p>
                  </li>
                );
              })}
            </ul>
          </div>

          <aside className="ed-feed-side" aria-label="Corrections, standards, and rule updates">
            <section className="ed-side-block">
              <div className="ed-side-head">
                <h2>Verified publication corrections</h2>
                <Link href="/errata/">All {data.corrections.length}</Link>
              </div>
              <ul className="ed-compact-list">
                {data.corrections.slice(0, 4).map((item) => (
                  <li key={item.id}>
                    <div className="ed-compact-kicker">
                      <span className="mono">{item.publication}</span>
                      {item.page ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.page}</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span>{item.status}</span>
                    </div>
                    <p className="ed-compact-sub">{plain(item.whatIsWrong)}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ed-side-block">
              <h2>Verification &amp; site locator</h2>
              <p className="ed-compact-sub">
                Every guide, tax figure, and correction links directly to its primary IRS, statutory,
                or federal court source. This site supports volunteers and never prepares returns or
                books appointments.
              </p>
              <div className="ed-side-links">
                {locatorHref && (
                  <External href={locatorHref}>
                    {locatorLink?.title || "IRS VITA/TCE Site Locator"}
                  </External>
                )}
                {groupsIoUrl && <External href={groupsIoUrl}>{groupsIoLabel}</External>}
              </div>
              <SiteWalkthrough siteTitle={data.settings.site_title} surface="home" />
            </section>

            {courtWatch.length > 0 && (
              <section className="ed-side-block">
                <div className="ed-side-head">
                  <h2>Pending rule &amp; court updates</h2>
                  <Link href="/law-watch/">Details</Link>
                </div>
                <ul className="ed-compact-list">
                  {courtWatch.map((item) => (
                    <li key={item.id}>
                      <div className="ed-compact-kicker">
                        <span className={item.appliesToday ? "ed-state-active" : "ed-state-hold"}>
                          {item.appliesToday ? "Applies today" : "Watch"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="ed-tabular">{item.nextDate}</span>
                      </div>
                      <Link href="/law-watch/" className="ed-compact-title">
                        {item.caseName}
                      </Link>
                      <p className="ed-compact-sub">{item.statusToday}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </section>
    </SiteShell>
  );
}

export function HomePage() {
  return <SiteDataGate section="home">{(data) => <HomePageContent data={data} />}</SiteDataGate>;
}
