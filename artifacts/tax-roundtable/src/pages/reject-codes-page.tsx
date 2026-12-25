import { useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Flag, Printer, RotateCcw, Search, Sparkles, Wrench } from "lucide-react";
import { Link } from "wouter";
import {
  Badge,
  Breadcrumbs,
  External,
  PrepReferenceSubnav,
  safeHttpsHref,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { SourceInfoTooltip } from "@/components/source-info-tooltip";
import { useAssistantChat } from "@/lib/assistant-context";
import {
  buildReportCorrectionHref,
  formatDate,
  type RejectCodeRecord,
  type SiteBootstrapData,
} from "@/lib/site-data";

function RejectCodesContent({ data }: { data: SiteBootstrapData }) {
  const { openWithQuestion } = useAssistantChat();
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [handoutItem, setHandoutItem] = useState<RejectCodeRecord | null>(null);
  const [expandedCodes, setExpandedCodes] = useState<Record<string, boolean>>({});
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  function printHandout(item: RejectCodeRecord) {
    setHandoutItem(item);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => window.print());
    });
  }

  const codes = data.rejectCodes ?? [];

  const categories = useMemo(() => {
    const seen = new Set<string>();
    for (const item of codes) {
      if (item.category) seen.add(item.category);
    }
    return Array.from(seen);
  }, [codes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return codes.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.taxslayerPath.toLowerCase().includes(q) ||
        item.relatedForms.some((f) => f.toLowerCase().includes(q)) ||
        item.fixSteps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [codes, query, selectedCategory]);

  function isExpanded(code: string, index: number) {
    if (code in expandedCodes) return expandedCodes[code];
    return index === 0;
  }

  function toggleExpanded(code: string, index: number) {
    setExpandedCodes((prev) => ({ ...prev, [code]: !isExpanded(code, index) }));
  }

  function toggleStep(code: string, stepIndex: number) {
    const key = `${code}::${stepIndex}`;
    setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function resetSteps(code: string, count: number) {
    setCheckedSteps((prev) => {
      const next = { ...prev };
      for (let i = 0; i < count; i += 1) {
        delete next[`${code}::${i}`];
      }
      return next;
    });
  }

  function copyFix(item: RejectCodeRecord) {
    const lines = [
      `${item.code} — ${item.title}`,
      `Where in TaxSlayer: ${item.taxslayerPath}`,
      ...item.fixSteps.map((step, i) => `${i + 1}. ${step}`),
      `Source: ${item.authorityCitation}`,
    ];
    void navigator.clipboard?.writeText(lines.join("\n"));
    setCopiedCode(item.code);
    window.setTimeout(() => setCopiedCode((prev) => (prev === item.code ? null : prev)), 2000);
  }

  return (
    <SiteShell section="guides">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: "Tax prep reference", href: "/guides/" },
              { label: "E-file rejects" },
            ]}
          />
          <PrepReferenceSubnav active="rejects" />
          <h1>E-file rejects</h1>
          <p className="lead">
            Pick a reject code to walk through the fix steps, copy TaxSlayer paths, or print a
            follow-up checklist.
          </p>
          <SourceInfoTooltip variant="compact" />
        </div>
      </section>

      <div className="wrap page">
        <div className="figures-toolbar">
          <div className="search-field figures-search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              className="input"
              data-testid="input-reject-filter"
              placeholder="Search by code, topic or related form"
              aria-label="Search e-file reject codes"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <p className="figures-count" role="status">
            {filtered.length === codes.length
              ? `${codes.length} ${codes.length === 1 ? "reject code" : "reject codes"}`
              : `${filtered.length} of ${codes.length} shown`}
          </p>
        </div>

        {categories.length > 0 && (
          <div className="reject-chips" role="group" aria-label="Filter by reject category">
            <button
              type="button"
              className={`reject-chip${selectedCategory === "all" ? " is-active" : ""}`}
              onClick={() => setSelectedCategory("all")}
            >
              All ({codes.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`reject-chip${selectedCategory === cat ? " is-active" : ""}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="empty-panel" role="status">
            <h2>{codes.length ? "No reject codes match this search" : "No reject codes are published yet"}</h2>
            <p>{codes.length ? "Try a reject code, category, or form number—or clear your filters to see all codes." : "Check back soon, or consult your site's IRS e-file reference materials."}</p>
            {codes.length > 0 && <button type="button" className="btn btn-outline" onClick={() => { setQuery(""); setSelectedCategory("all"); }}>Clear filters</button>}
          </div>
        ) : (
          <div className="reject-accordion" role="list">
            {filtered.map((item, idx) => {
              const authorityHref = safeHttpsHref(item.authorityUrl);
              const open = isExpanded(item.code, idx);
              const doneCount = item.fixSteps.filter(
                (_, stepIdx) => Boolean(checkedSteps[`${item.code}::${stepIdx}`]),
              ).length;
              return (
                <article
                  key={item.code}
                  role="listitem"
                  className={`reject-row${open ? " is-open" : ""}`}
                  data-testid={`card-reject-${item.code}`}
                >
                  <button
                    type="button"
                    className="reject-row-trigger"
                    aria-expanded={open}
                    aria-controls={`reject-panel-${item.code}`}
                    onClick={() => toggleExpanded(item.code, idx)}
                  >
                    <div className="reject-row-head">
                      <span className="reject-code-pill">{item.code}</span>
                      <Badge tone={item.severity === "very-common" ? "b-amber" : "b-gray"}>
                        {item.severity === "very-common" ? "Very common" : item.category}
                      </Badge>
                      {item.fixSteps.length > 0 && (
                        <span className="reject-step-progress">
                          {doneCount}/{item.fixSteps.length} steps
                        </span>
                      )}
                    </div>
                    <div className="reject-row-title-wrap">
                      <h2 className="reject-card-title">{item.title}</h2>
                      <ChevronDown
                        size={18}
                        className={`reject-chevron${open ? " is-rotated" : ""}`}
                        aria-hidden="true"
                      />
                    </div>
                  </button>

                  {open && (
                    <div id={`reject-panel-${item.code}`} className="reject-row-body">
                      <p className="reject-card-summary">{item.summary}</p>

                      {item.taxslayerPath && (
                        <div className="reject-path">
                          <Wrench size={14} aria-hidden="true" />
                          <span>
                            <strong>TaxSlayer:</strong> {item.taxslayerPath}
                          </span>
                        </div>
                      )}

                      {item.fixSteps.length > 0 && (
                        <div className="reject-steps-interactive">
                          <div className="reject-steps-head">
                            <strong>Fix checklist ({doneCount} of {item.fixSteps.length} done)</strong>
                            {doneCount > 0 && (
                              <button
                                type="button"
                                className="btn-link"
                                onClick={() => resetSteps(item.code, item.fixSteps.length)}
                              >
                                <RotateCcw size={13} aria-hidden="true" /> Reset
                              </button>
                            )}
                          </div>
                          <ul className="reject-checklist">
                            {item.fixSteps.map((step, stepIdx) => {
                              const checked = Boolean(checkedSteps[`${item.code}::${stepIdx}`]);
                              return (
                                <li key={stepIdx} className={checked ? "is-checked" : undefined}>
                                  <label>
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleStep(item.code, stepIdx)}
                                    />
                                    <span>{step}</span>
                                  </label>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}

                      <div className="reject-card-foot">
                        <div className="reject-meta">
                          {authorityHref ? (
                            <External href={authorityHref}>{item.authorityCitation}</External>
                          ) : (
                            <span>{item.authorityCitation}</span>
                          )}
                          {item.verifiedOn && (
                            <span className="reject-verified"> · Verified {formatDate(item.verifiedOn)}</span>
                          )}
                        </div>
                        <div className="figures-row-actions">
                          <button
                            type="button"
                            className="figures-action-btn"
                            onClick={() => copyFix(item)}
                          >
                            {copiedCode === item.code ? (
                              <>
                                <Check size={14} aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy size={14} aria-hidden="true" />
                                <span>Copy fix</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            className="figures-action-btn"
                            onClick={() => printHandout(item)}
                            title="Print a zero-PII taxpayer follow-up checklist"
                            data-testid={`button-print-reject-${item.code}`}
                          >
                            <Printer size={14} aria-hidden="true" />
                            <span>Print handout</span>
                          </button>
                          <Link
                            href={buildReportCorrectionHref({
                              pub: `E-File Reject ${item.code}`,
                              page: item.taxslayerPath
                                ? item.taxslayerPath.slice(0, 40)
                                : `TY ${item.taxYear}`,
                              note: `Outdated fix or TaxSlayer path for ${item.code} (${item.title}): `,
                              source: authorityHref,
                            })}
                            className="figures-action-btn"
                            title="Report an outdated reject fix or TaxSlayer path"
                            data-testid={`link-report-reject-${item.code}`}
                          >
                            <Flag size={14} aria-hidden="true" />
                            <span>Report</span>
                          </Link>
                          <button
                            type="button"
                            className="figures-action-btn is-ai"
                            onClick={() =>
                              openWithQuestion(
                                `How should a free tax prep volunteer resolve IRS e-file reject ${item.code} (${item.title})? Include Publication 4012 scope or paper-file fallback rules.`,
                                true,
                              )
                            }
                          >
                            <Sparkles size={14} aria-hidden="true" />
                            <span>Ask</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
      {handoutItem && (
        <section className="reject-print-handout" aria-label="Printable taxpayer follow-up checklist">
          <p className="reject-print-kicker">Free Tax Prep Roundtable · Taxpayer Follow-Up Checklist</p>
          <h2>
            {handoutItem.code}: {handoutItem.title}
          </h2>
          <p>{handoutItem.summary}</p>
          {handoutItem.fixSteps.length > 0 && (
            <>
              <h3>Next steps to resolve your return</h3>
              <ul className="reject-print-checklist">
                {handoutItem.fixSteps.map((step, idx) => (
                  <li key={idx}>
                    <span className="reject-print-box" aria-hidden="true">☐</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {handoutItem.relatedForms.length > 0 && (
            <p className="reject-print-meta">
              <strong>Forms or documents to bring:</strong> {handoutItem.relatedForms.join(", ")}
            </p>
          )}
          <p className="reject-print-meta">
            <strong>IRS reference:</strong> {handoutItem.authorityCitation}
          </p>
          <p className="reject-print-privacy">
            Privacy reminder: Do not write Social Security numbers, ITINs, or bank account numbers
            on this sheet.
          </p>
        </section>
      )}
    </SiteShell>
  );
}

export function RejectCodesPage() {
  return (
    <SiteDataGate section="guides">
      {(data) => <RejectCodesContent data={data} />}
    </SiteDataGate>
  );
}
