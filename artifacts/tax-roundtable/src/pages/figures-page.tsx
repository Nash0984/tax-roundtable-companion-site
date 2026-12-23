import { useMemo, useState } from "react";
import { Check, Copy, Flag, Printer, Search, Sparkles, Table2 } from "lucide-react";
import { Link, useSearch } from "wouter";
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
import {
  exportFiguresToGoogleSheet,
  WorkspaceConfirmDialog,
} from "@/components/workspace-export";
import { useAssistantChat } from "@/lib/assistant-context";
import {
  buildReportCorrectionHref,
  formatDate,
  type SiteBootstrapData,
  type TaxParameterRecord,
} from "@/lib/site-data";

interface ParameterComparisonRow {
  parameterKey: string;
  label: string;
  jurisdiction: string;
  unit: string;
  current: TaxParameterRecord | null;
  prior: TaxParameterRecord | null;
  deltaLabel: string | null;
}

function formatDelta(current: TaxParameterRecord | null, prior: TaxParameterRecord | null): string | null {
  if (!current || !prior) return null;
  if (current.valueNumeric === null || prior.valueNumeric === null) return null;
  const diff = current.valueNumeric - prior.valueNumeric;
  if (Math.abs(diff) < 0.0001) return "Unchanged";
  const sign = diff > 0 ? "+" : "-";
  const absDiff = Math.abs(diff);
  if (current.valueType === "currency" || current.valueText.startsWith("$")) {
    return `${sign}$${absDiff.toLocaleString("en-US", {
      maximumFractionDigits: absDiff < 10 ? 2 : 0,
    })}`;
  }
  if (current.valueType === "percent" || current.valueText.endsWith("%")) {
    return `${sign}${absDiff.toFixed(1)}%`;
  }
  return `${sign}${absDiff.toLocaleString("en-US")}`;
}

function FiguresPageContent({ data }: { data: SiteBootstrapData }) {
  const searchStr = useSearch();
  const initialQuery = new URLSearchParams(searchStr).get("q") ?? "";
  const [filter, setFilter] = useState(initialQuery);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const { openWithQuestion } = useAssistantChat();

  const years = useMemo(() => {
    const distinct = [...new Set(data.parameters.map((p) => p.taxYear))].sort((a, b) => b - a);
    return distinct.length ? distinct : [data.activeTaxYear];
  }, [data.activeTaxYear, data.parameters]);

  const currentYear = years[0] ?? data.activeTaxYear;
  const priorYear = years[1] ?? currentYear - 1;

  const priorComparisonCount = useMemo(
    () => data.parameters.filter((p) => p.taxYear === priorYear).length,
    [data.parameters, priorYear],
  );
  const hasBroadPriorComparison = priorComparisonCount > 1;

  const rows = useMemo<ParameterComparisonRow[]>(() => {
    const grouped = new Map<string, ParameterComparisonRow>();
    for (const param of data.parameters) {
      const existing = grouped.get(param.parameterKey) ?? {
        parameterKey: param.parameterKey,
        label: param.label,
        jurisdiction: param.jurisdiction,
        unit: param.unit,
        current: null,
        prior: null,
        deltaLabel: null,
      };
      if (param.taxYear === currentYear) {
        existing.current = param;
        existing.label = param.label;
      } else if (param.taxYear === priorYear) {
        existing.prior = param;
      }
      grouped.set(param.parameterKey, existing);
    }

    const q = filter.trim().toLowerCase();
    return [...grouped.values()]
      .map((row) => ({ ...row, deltaLabel: formatDelta(row.current, row.prior) }))
      .filter((row) => {
        if (!q) return true;
        return (
          row.label.toLowerCase().includes(q) ||
          row.parameterKey.toLowerCase().includes(q) ||
          (row.current?.authorityCitation.toLowerCase().includes(q) ?? false) ||
          (row.current?.valueText.toLowerCase().includes(q) ?? false) ||
          (row.current?.notes.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [currentYear, data.parameters, filter, priorYear]);

  function copyCitation(row: ParameterComparisonRow) {
    const primary = row.current ?? row.prior;
    if (!primary) return;
    const text = `${row.label} (Tax Year ${primary.taxYear}): ${primary.valueText} — ${primary.authorityCitation}`;
    void navigator.clipboard?.writeText(text);
    setCopiedKey(row.parameterKey);
    window.setTimeout(() => setCopiedKey((prev) => (prev === row.parameterKey ? null : prev)), 2000);
  }

  return (
    <SiteShell section="guides">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: "Tax prep reference", href: "/guides/" },
              { label: `${currentYear} Figures` },
            ]}
          />
          <PrepReferenceSubnav active="figures" />
          <div className="figures-header-row">
            <div>
              <h1>
                {hasBroadPriorComparison
                  ? `${currentYear} and ${priorYear} tax-year figures`
                  : `${currentYear} tax-year figures`}
              </h1>
              <p className="lead">
                {hasBroadPriorComparison
                  ? "Compare published thresholds and deductions across tax years. Each figure includes its authority citation and any available verification details."
                  : `Published thresholds and deductions for Tax Year ${currentYear}, with ${priorYear} comparisons shown where available. Each figure includes its authority citation and verification details.`}
              </p>
              <SourceInfoTooltip variant="compact" />
            </div>
            <div className="figures-header-actions">
              <button
                type="button"
                className="btn-outline figures-print-btn"
                onClick={() => window.print()}
              >
                <Printer size={16} aria-hidden="true" />
                <span>Print desk sheet</span>
              </button>
              <button
                type="button"
                className="btn-outline figures-print-btn"
                disabled={rows.length === 0}
                onClick={() => setExportOpen(true)}
              >
                <Table2 size={16} aria-hidden="true" />
                <span>Export to Google Sheets</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="wrap page">
        <div className="figures-toolbar">
          <div className="search-field figures-search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              className="input"
              data-testid="input-figures-filter"
              placeholder="Figure, form or IRS source"
              aria-label="Filter tax figures"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
          <p className="figures-count" role="status">
            {rows.length} {rows.length === 1 ? "figure" : "figures"} shown
          </p>
        </div>

        {rows.length === 0 ? (
          <div className="empty-panel" role="status">
            <h2>No figures match “{filter}”</h2>
            <p>Try a broader keyword (like a form number or credit name), or clear your search to view all figures.</p>
            <button type="button" className="btn btn-outline" onClick={() => setFilter("")}>Clear search</button>
          </div>
        ) : (
          <div className="figures-table-wrap">
            <table className="figures-table">
              <thead>
                <tr>
                  <th scope="col">Threshold / Parameter</th>
                  <th scope="col" className="num">TY {currentYear}</th>
                  <th scope="col" className="num">TY {priorYear}</th>
                  <th scope="col">Change</th>
                  <th scope="col">Authority &amp; Notes</th>
                  <th scope="col" className="no-print">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const primary = row.current ?? row.prior;
                  const authorityHref = primary ? safeHttpsHref(primary.authorityUrl) : "";
                  return (
                    <tr key={row.parameterKey}>
                      <td data-label="Threshold">
                        <strong>{row.label}</strong>
                        {primary?.verifiedOn && (
                          <div className="figures-submeta">
                            Verified {formatDate(primary.verifiedOn)}
                          </div>
                        )}
                      </td>
                      <td data-label={`TY ${currentYear}`} className="num figures-val-current">
                        {row.current ? row.current.valueText : "—"}
                      </td>
                      <td data-label={`TY ${priorYear}`} className="num figures-val-prior">
                        {row.prior ? row.prior.valueText : "—"}
                      </td>
                      <td data-label="Change">
                        {row.deltaLabel ? (
                          <Badge tone={row.deltaLabel === "Unchanged" ? "b-gray" : "b-green"}>
                            {row.deltaLabel}
                          </Badge>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td data-label="Authority">
                        {primary && (
                          <div className="figures-authority">
                            {authorityHref ? (
                              <External href={authorityHref}>{primary.authorityCitation}</External>
                            ) : (
                              <span>{primary.authorityCitation}</span>
                            )}
                            {primary.notes && <p className="figures-notes">{primary.notes}</p>}
                          </div>
                        )}
                      </td>
                      <td data-label="Actions" className="no-print">
                        <div className="figures-row-actions">
                          <button
                            type="button"
                            className="figures-action-btn"
                            onClick={() => copyCitation(row)}
                            title="Copy figure and IRS citation"
                          >
                            {copiedKey === row.parameterKey ? (
                              <>
                                <Check size={14} aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy size={14} aria-hidden="true" />
                                <span>Cite</span>
                              </>
                            )}
                          </button>
                          <Link
                            href={buildReportCorrectionHref({
                              pub: `TY ${currentYear} Tax Figures`,
                              page: row.label.slice(0, 40),
                              note: `Outdated or incorrect figure for ${row.label} (currently ${primary?.valueText ?? "listed"}): `,
                              source: authorityHref,
                            })}
                            className="figures-action-btn"
                            title="Report an outdated tax figure or citation"
                            data-testid={`link-report-figure-${row.parameterKey}`}
                          >
                            <Flag size={14} aria-hidden="true" />
                            <span>Report</span>
                          </Link>
                          <button
                            type="button"
                            className="figures-action-btn is-ai"
                            onClick={() =>
                              openWithQuestion(
                                `Explain the ${currentYear} ${row.label} rule and any VITA/TCE scope limits or Publication 4012 notes.`,
                                true,
                              )
                            }
                            title="Ask the Tax law assistant about this figure"
                          >
                            <Sparkles size={14} aria-hidden="true" />
                            <span>Ask</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <WorkspaceConfirmDialog
        open={exportOpen}
        title="Export tax figures to Google Sheets"
        actionLabel="Create a new Google Sheet in your Drive with the filtered tax-year figures"
        targetName={`Free Tax Prep Roundtable — ${currentYear} Tax Figures`}
        itemCountLabel={`${rows.length} figure${rows.length === 1 ? "" : "s"}`}
        onConfirm={async () => {
          const sheetRows: string[][] = [
            ["Figure", "Tax Year", "Value", "Prior Year Value", "Authority Citation", "Notes"],
            ...rows.map((row) => {
              const primary = row.current ?? row.prior;
              return [
                row.label,
                String(primary?.taxYear ?? currentYear),
                row.current?.valueText ?? "",
                row.prior?.valueText ?? "",
                primary?.authorityCitation ?? "",
                primary?.notes ?? "",
              ];
            }),
          ];
          const res = await exportFiguresToGoogleSheet(
            `Free Tax Prep Roundtable — ${currentYear} Tax Figures`,
            sheetRows,
          );
          return {
            url: res.spreadsheetUrl,
            linkLabel: "Open in Google Sheets",
            message: `Exported ${rows.length} tax figure${rows.length === 1 ? "" : "s"} to Google Sheets.`,
          };
        }}
        onClose={() => setExportOpen(false)}
      />
    </SiteShell>
  );
}

export function FiguresPage() {
  return (
    <SiteDataGate section="guides">
      {(data) => <FiguresPageContent data={data} />}
    </SiteDataGate>
  );
}
