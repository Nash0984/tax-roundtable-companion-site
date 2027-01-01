import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowUpRight, FileText, Printer, Scale, Search, ShieldCheck, X } from "lucide-react";
import {
  Breadcrumbs,
  External,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import type { SiteShellData } from "@/lib/site-data";

interface CourtWatchItem {
  id: string;
  caseName: string;
  docket: string;
  subject: string;
  statusToday: string;
  appliesToday: boolean;
  nextDate: string;
  nextAction: string;
  sourceLabel: string;
  sourceUrl: string;
}

interface TimelineProvision {
  cite: string;
  title: string;
  note: string;
}

interface TimelinePhase {
  phase: string;
  status: "active" | "upcoming" | "planned";
  items: TimelineProvision[];
}

interface BenchmarkItem {
  metric: string;
  label: string;
  source: string;
  action: string;
}

interface LawWatchPayload {
  asOf: string;
  courtWatch: CourtWatchItem[];
  hr11373Timeline: TimelinePhase[];
  oversightBenchmarks: BenchmarkItem[];
}

function parseWatchData(raw?: string): LawWatchPayload | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LawWatchPayload;
  } catch {
    return null;
  }
}

function LawWatchContent({ data }: { data: SiteShellData }) {
  const [phaseFilter, setPhaseFilter] = useState<"all" | "active" | "upcoming" | "planned">("all");
  const [timelineQuery, setTimelineQuery] = useState("");
  const [courtFilter, setCourtFilter] = useState<"all" | "active_rule" | "paused_or_rulemaking">("all");

  const watch = useMemo(
    () => parseWatchData(data.settings.law_watch_2027_json),
    [data.settings.law_watch_2027_json],
  );

  const filteredPhases = useMemo(() => {
    if (!watch) return [];
    const byPhase =
      phaseFilter === "all"
        ? watch.hr11373Timeline
        : watch.hr11373Timeline.filter((p) => p.status === phaseFilter);
    const terms = timelineQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (terms.length === 0) return byPhase;

    return byPhase
      .map((group) => {
        const phaseLower = group.phase.toLowerCase();
        const matchingItems = group.items.filter((prov) => {
          const haystack = `${phaseLower} ${prov.title} ${prov.cite} ${prov.note}`.toLowerCase();
          return terms.every((term) => haystack.includes(term));
        });
        return { ...group, items: matchingItems };
      })
      .filter((group) => group.items.length > 0);
  }, [watch, phaseFilter, timelineQuery]);

  const matchingProvisionCount = useMemo(
    () => filteredPhases.reduce((sum, group) => sum + group.items.length, 0),
    [filteredPhases],
  );

  const filteredCourts = useMemo(() => {
    if (!watch) return [];
    if (courtFilter === "all") return watch.courtWatch;
    if (courtFilter === "active_rule") return watch.courtWatch.filter((c) => c.appliesToday);
    return watch.courtWatch.filter((c) => !c.appliesToday);
  }, [watch, courtFilter]);

  return (
    <SiteShell section="law-watch">
      <div className="wrap page ed-page">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "2027 Law Changes, Benefits & Rule Watch" },
          ]}
        />

        <header className="ed-header">
          <p className="ed-kicker">
            Verified {watch?.asOf || data.contentAsOf || "2027-01-01"} · Primary Federal Laws, Rules &amp; Court Updates
          </p>
          <h1 className="ed-title">2027 Law Changes, Benefits &amp; Rule Watch</h1>
          <p className="ed-lead">
            What applies to a return today compared with late-2027 and 2028–2029 effective dates,
            client refund protections, and pending court cases.
          </p>
        </header>

        {/* Tier 1: Oversight & Empirical KPI Strip */}
        {watch?.oversightBenchmarks?.length ? (
          <section className="ed-kpi-strip" aria-label="Key operational and statutory benchmarks">
            {watch.oversightBenchmarks.map((item) => (
              <div className="ed-kpi-cell" key={item.label}>
                <div className="ed-kpi-value">{item.metric}</div>
                <div className="ed-kpi-label">{item.label}</div>
                <div className="ed-kpi-meta">{item.source}</div>
                <p className="ed-kpi-action">{item.action}</p>
              </div>
            ))}
          </section>
        ) : null}

        {/* Tier 2: H.R. 11373 Taxpayer Assistance and Service Act Effective-Date Timeline */}
        <section className="ed-section" aria-labelledby="hr11373-heading">
          <div className="ed-section-head">
            <div>
              <h2 id="hr11373-heading">Taxpayer Assistance and Service Act (H.R. 11373) Timeline</h2>
              <p className="ed-section-sub">
                Signed Dec. 28, 2026. Filter by start date so volunteers never cite a late-2027 or
                2028 rule as active for a spring 2027 return.
              </p>
            </div>
            <div className="ed-timeline-controls">
              <div className="ed-search-wrap">
                <label className="sr-only" htmlFor="hr11373-search">
                  Search H.R. 11373 provisions by keyword or citation
                </label>
                <Search className="ed-search-icon" size={15} aria-hidden="true" />
                <input
                  id="hr11373-search"
                  type="search"
                  className="ed-search-input"
                  data-testid="input-hr11373-search"
                  placeholder="Search keyword or citation (e.g., 2106, EITC, Tax Court)"
                  value={timelineQuery}
                  onChange={(e) => setTimelineQuery(e.target.value)}
                />
                {timelineQuery && (
                  <button
                    type="button"
                    className="ed-search-clear"
                    aria-label="Clear provision search"
                    onClick={() => setTimelineQuery("")}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="ed-select-wrap">
                <label className="ed-select-label" htmlFor="hr11373-phase-filter">
                  Timeline status
                </label>
                <select
                  id="hr11373-phase-filter"
                  className="ed-select"
                  data-testid="select-hr11373-phase"
                  value={phaseFilter}
                  onChange={(e) =>
                    setPhaseFilter(e.target.value as "all" | "active" | "upcoming" | "planned")
                  }
                >
                  <option value="all">All phases ({watch?.hr11373Timeline.length ?? 0})</option>
                  <option value="active">Active now (Dec. 28, 2026 / CY 2027)</option>
                  <option value="upcoming">Upcoming (June &amp; Dec. 2027)</option>
                  <option value="planned">Planned (2028–2029)</option>
                </select>
              </div>
            </div>
          </div>
          <p className="sr-only" role="status" aria-live="polite">
            Showing {matchingProvisionCount} statutory{" "}
            {matchingProvisionCount === 1 ? "provision" : "provisions"} across{" "}
            {filteredPhases.length} {filteredPhases.length === 1 ? "phase" : "phases"}.
          </p>

          {filteredPhases.length > 0 ? (
            <div className="ed-timeline-groups">
              {filteredPhases.map((group) => (
                <div className="ed-timeline-group" key={group.phase}>
                  <div className="ed-timeline-header">
                    <h3>{group.phase}</h3>
                    <span className={group.status === "active" ? "ed-state-active" : "ed-state-neutral"}>
                      {group.status === "active"
                        ? "In effect today"
                        : group.status === "upcoming"
                          ? "Takes effect later in 2027"
                          : "Multi-year rollout"}
                    </span>
                  </div>
                  <dl className="ed-provision-list">
                    {group.items.map((prov) => (
                      <div className="ed-provision-row" key={prov.cite}>
                        <dt>
                          <span className="ed-provision-title">{prov.title}</span>
                          <span className="ed-provision-cite">{prov.cite}</span>
                        </dt>
                        <dd>{prov.note}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          ) : (
            <div className="ed-empty-state" role="status">
              <p>
                No H.R. 11373 provisions match &ldquo;{timelineQuery.trim()}&rdquo;
                {phaseFilter !== "all" ? " in the selected timeline status." : "."}
              </p>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setTimelineQuery("");
                  setPhaseFilter("all");
                }}
              >
                Reset timeline filters
              </button>
            </div>
          )}

          <div className="ed-inline-links">
            <Link href="/tools/?tab=pre-queue-guard" className="ed-link-action">
              Open E-file, hardship &amp; IRS letter checks <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/guides/taxpayer-assistance-and-service-act-hr-11373/" className="ed-link-action">
              Read H.R. 11373 volunteer guide <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/calendar/" className="ed-link-action">
              2027 IRS &amp; statutory dates <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* Tier 3: Tax Refunds, Public Benefits & Referrals */}
        <section className="ed-section" aria-labelledby="benefits-bridge-heading">
          <div className="ed-section-head">
            <div>
              <h2 id="benefits-bridge-heading">Refund protection, consent &amp; referrals</h2>
              <p className="ed-section-sub">
                Guardrails for benefits questions, client consent under 26 U.S.C. § 7216, and
                referring stalled cases to TAS or an LITC.
              </p>
            </div>
          </div>

          <div className="ed-three-col">
            <article className="ed-panel">
              <div className="ed-panel-icon" aria-hidden="true"><ShieldCheck size={18} /></div>
              <h3>12-month refund protection</h3>
              <p>
                Under <strong>26 U.S.C. § 6409</strong>, federal tax refunds (including EITC and
                CTC) do not count as income or resources for <strong>12 months</strong> in SNAP,
                Medicaid, SSI, TANF, and federal housing programs. Final Rule T.D. 10064 kept this
                rule in place.
              </p>
              <div className="ed-panel-links">
                <Link href="/handouts/refund-asset-shield-6409-client-sheet/">
                  <Printer size={14} aria-hidden="true" /> Print client handout
                </Link>
              </div>
            </article>

            <article className="ed-panel">
              <div className="ed-panel-icon" aria-hidden="true"><FileText size={18} /></div>
              <h3>Separate client consent</h3>
              <p>
                Never require sharing tax data as a condition for free tax help. Use a separate,
                optional written consent under <strong>26 U.S.C. § 7216</strong> and pair referrals
                with hands-on help when possible.
              </p>
              <div className="ed-panel-links">
                <Link href="/guides/refund-asset-shield-benefits-and-consent-rules/">
                  Read benefits &amp; consent guide
                </Link>
              </div>
            </article>

            <article className="ed-panel">
              <div className="ed-panel-icon" aria-hidden="true"><Scale size={18} /></div>
              <h3>TAS (Form 911) &amp; LITC referrals</h3>
              <p>
                IRS identity-theft cases average <strong>582 days</strong> (TIGTA) and EITC audits
                carry higher exam risk (GAO). Send urgent hardship cases to TAS and Tax Court or
                credit-ban letters to an LITC right away.
              </p>
              <div className="ed-panel-links">
                <Link href="/taxpayer-resources/">LITC &amp; TAS referral guide</Link>
                <Link href="/guides/litc-tas-and-identity-theft-escalation-benchmarks/">
                  Escalation benchmarks guide
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* Tier 4: Pending Federal Court Cases & Rulemaking Watch */}
        <section className="ed-section" aria-labelledby="court-watch-heading">
          <div className="ed-section-head">
            <div>
              <h2 id="court-watch-heading">Court cases &amp; pending rules</h2>
              <p className="ed-section-sub">
                For coordinators tracking ongoing challenges to refundable credit rules, Form
                1040&apos;s citizenship question, Medicaid, or SNAP rules.
              </p>
            </div>
            <div className="ed-segmented" role="group" aria-label="Filter court cases and pending rules">
              <button
                type="button"
                aria-pressed={courtFilter === "all"}
                className={courtFilter === "all" ? "is-active" : ""}
                onClick={() => setCourtFilter("all")}
              >
                All ({watch?.courtWatch.length ?? 0})
              </button>
              <button
                type="button"
                aria-pressed={courtFilter === "active_rule"}
                className={courtFilter === "active_rule" ? "is-active" : ""}
                onClick={() => setCourtFilter("active_rule")}
              >
                Rule stands today
              </button>
              <button
                type="button"
                aria-pressed={courtFilter === "paused_or_rulemaking"}
                className={courtFilter === "paused_or_rulemaking" ? "is-active" : ""}
                onClick={() => setCourtFilter("paused_or_rulemaking")}
              >
                Vacated / Rulemaking
              </button>
            </div>
          </div>
          <p className="sr-only" role="status" aria-live="polite">
            Showing {filteredCourts.length} court or rulemaking{" "}
            {filteredCourts.length === 1 ? "item" : "items"}.
          </p>

          <div className="ed-ledger">
            {filteredCourts.map((item) => (
              <article className="ed-ledger-row" key={item.id}>
                <div className="ed-ledger-main">
                  <div className="ed-ledger-meta">
                    <span className={item.appliesToday ? "ed-state-active" : "ed-state-hold"}>
                      {item.appliesToday ? "Applies today unless paused" : "Vacated / Proposed rule"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="ed-tabular">Key date: {item.nextDate}</span>
                  </div>
                  <h3>{item.caseName}</h3>
                  <p className="ed-docket-line">{item.docket} — {item.subject}</p>
                  <p className="ed-ledger-body">
                    <strong>Current status:</strong> {item.statusToday}. {item.nextAction}
                  </p>
                </div>
                <div className="ed-ledger-side">
                  <External href={item.sourceUrl}>{item.sourceLabel}</External>
                </div>
              </article>
            ))}
          </div>

          <div className="ed-inline-links">
            <Link href="/prwora/" className="ed-link-action">
              Open Refundable Credits check <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/guides/itin-form-w7-and-prwora-refundable-credit-rules/" className="ed-link-action">
              Read ITIN &amp; refundable credits guide <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}

export function LawWatchPage() {
  return (
    <SiteDataGate section="law-watch">
      {(data) => <LawWatchContent data={data} />}
    </SiteDataGate>
  );
}
