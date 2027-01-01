import { useMemo, useState } from "react";
import { Printer, Search, Sparkles, Table2 } from "lucide-react";
import { Link, useSearch } from "wouter";
import {
  Breadcrumbs,
  External,
  PrepReferenceSubnav,
  safeHttpsHref,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { CopyNoteButton } from "@/components/copy-note-button";
import { exportFiguresToGoogleSheet, WorkspaceConfirmDialog } from "@/components/workspace-export";
import { useAssistantChat } from "@/lib/assistant-context";
import {
  buildReportCorrectionHref,
  formatApiError,
  formatDate,
  useSiteFigures,
  type SiteFiguresData,
  type SiteShellData,
} from "@/lib/site-data";
import { indexDocuments, searchSite, taxNumberDocuments } from "@/tools/site-search";
import { taxNumberTopics, type TaxNumberRow } from "@/tools/tax-number-table";

const topicId = (topic: string) => `topic-${topic.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

function NumberRow({
  row,
  year,
  onAsk,
}: {
  row: TaxNumberRow;
  year: number;
  onAsk: (question: string, taxYear: number) => void;
}) {
  const shown = row.current ?? row.prior;
  if (!shown) return null;
  const href = safeHttpsHref(shown.authorityUrl);
  return (
    <tr>
      <th scope="row">
        {row.label}
        {shown.notes && <span className="credits-note">{shown.notes}</span>}
      </th>
      <td className="num numbers-now" data-label={String(year)}>
        {row.current?.valueText ?? "Not listed"}
      </td>
      <td className="num" data-label={String(year - 1)}>
        {row.prior?.valueText ?? "Not listed"}
      </td>
      <td className="num" data-label="Change">
        {row.change || (row.current && row.prior ? "Changed" : "Not listed")}
      </td>
      <td data-label="Source" className="numbers-source">
        {href ? <External href={href}>{shown.authorityCitation}</External> : shown.authorityCitation}
      </td>
      <td className="no-print numbers-copy">
        <div className="figures-row-actions">
          <CopyNoteButton
            label="Copy"
            text={`${row.label}, tax year ${shown.taxYear}: ${shown.valueText}. ${shown.notes} Source: ${shown.authorityCitation}`}
          />
          <button
            type="button"
            className="figures-action-btn"
            aria-label={`Check rule or ask about ${row.label}`}
            onClick={() =>
              onAsk(
                `Explain the tax year ${shown.taxYear} rule and eligibility conditions for ${row.label} (${shown.valueText}).`,
                shown.taxYear,
              )
            }
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>Ask</span>
          </button>
        </div>
      </td>
    </tr>
  );
}

function TaxNumbers({ data, figures }: { data: SiteShellData; figures: SiteFiguresData }) {
  const [filter, setFilter] = useState(new URLSearchParams(useSearch()).get("q") ?? "");
  const [exportOpen, setExportOpen] = useState(false);
  const { openWithQuestion, setSelectedYear } = useAssistantChat();
  const year = data.activeTaxYear;
  const index = useMemo(() => indexDocuments(taxNumberDocuments(figures.parameters)), [figures.parameters]);
  const topics = useMemo(() => {
    const query = filter.trim();
    if (!query) return taxNumberTopics(figures.parameters, year);
    const hits = searchSite(index, query, { synonyms: figures.searchSynonyms });
    // Numbers that match every word, or the closest ones when none does.
    const full = hits.filter((hit) => !hit.partial);
    const found = new Set((full.length > 0 ? full : hits).map((hit) => hit.numberKey));
    return taxNumberTopics(
      figures.parameters.filter((item) => found.has(item.parameterKey)),
      year,
    );
  }, [figures.parameters, figures.searchSynonyms, filter, index, year]);
  const rows = topics.flatMap((topic) => topic.rows);
  const countLabel = `${rows.length} ${rows.length === 1 ? "number" : "numbers"}`;
  const sheetTitle = `Free Tax Prep Navigator, ${year} tax numbers`;
  const checkedOn = figures.parameters.map((item) => item.verifiedOn).toSorted().at(-1) ?? "";

  return (
    <SiteShell section="guides">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: "Tax prep reference", href: "/guides/" },
              { label: "Tax numbers" },
            ]}
          />
          <PrepReferenceSubnav active="figures" />
          <h1>{year} tax numbers</h1>
          <p className="lead">
            The limits and amounts used most at a tax site, with {year - 1} beside them and a link to the IRS source or
            the law.
          </p>
        </div>
      </section>

      <div className="wrap page">
        <div className="figures-toolbar">
          <div className="search-field figures-search">
            <Search size={18} aria-hidden="true" />
            <input
              id="figures-filter"
              name="figuresFilter"
              type="search"
              className="input"
              data-testid="input-figures-filter"
              placeholder="Mileage, EITC, or standard deduction"
              aria-label="Find a tax number"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
          <p className="figures-count" role="status">
            {countLabel}
          </p>
          <div className="figures-header-actions">
            <button type="button" className="btn-outline figures-print-btn" onClick={() => window.print()}>
              <Printer size={16} aria-hidden="true" />
              <span>Print</span>
            </button>
            <button
              type="button"
              className="btn-outline figures-print-btn"
              disabled={rows.length === 0}
              onClick={() => setExportOpen(true)}
            >
              <Table2 size={16} aria-hidden="true" />
              <span>Send to Google Sheets</span>
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="empty-panel">
            <h2>No number matches “{filter}”</h2>
            <p>Try the name of a credit, a deduction or a form.</p>
            <button type="button" className="btn btn-outline" onClick={() => setFilter("")}>
              Show every number
            </button>
          </div>
        ) : (
          <>
            {topics.length > 1 && (
              <nav className="numbers-topics no-print" aria-label="Topics on this page">
                <ul>
                  {topics.map(({ topic }) => (
                    <li key={topic}>
                      <a href={`#${topicId(topic)}`}>{topic}</a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            {topics.map((topic) => (
              <section key={topic.topic} className="numbers-topic" aria-labelledby={topicId(topic.topic)}>
                <h2 id={topicId(topic.topic)} tabIndex={-1}>
                  {topic.topic}
                </h2>
                <table className="tbl numbers-table" aria-labelledby={topicId(topic.topic)}>
                  <thead>
                    <tr>
                      <th scope="col">Number</th>
                      <th scope="col" className="num">
                        {year}
                      </th>
                      <th scope="col" className="num">
                        {year - 1}
                      </th>
                      <th scope="col" className="num">
                        Change
                      </th>
                      <th scope="col">Source</th>
                      <th scope="col" className="no-print">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {topic.rows.map((row) => (
                      <NumberRow
                        key={row.key}
                        row={row}
                        year={year}
                        onAsk={(question, taxYear) => {
                          setSelectedYear(taxYear);
                          openWithQuestion(question, true);
                        }}
                      />
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </>
        )}
        <p className="small muted">
          Last checked {formatDate(checkedOn)}.{" "}
          <Link
            href={buildReportCorrectionHref({ pub: `${year} tax numbers`, note: "This number looks wrong: " })}
            data-testid="link-report-figure"
          >
            Report a wrong number
          </Link>
        </p>
      </div>
      <WorkspaceConfirmDialog
        open={exportOpen}
        title="Export tax numbers to Google Sheets"
        actionLabel="Create a new Google Sheet in your Drive with the tax numbers shown here"
        targetName={sheetTitle}
        itemCountLabel={countLabel}
        onConfirm={async () => {
          const sheetRows: string[][] = [
            ["Topic", "Number", String(year), String(year - 1), "Source", "Notes"],
            ...rows.map((row) => {
              const shown = row.current ?? row.prior;
              return [
                row.topic,
                row.label,
                row.current?.valueText ?? "",
                row.prior?.valueText ?? "",
                shown?.authorityCitation ?? "",
                shown?.notes ?? "",
              ];
            }),
          ];
          const res = await exportFiguresToGoogleSheet(sheetTitle, sheetRows);
          return {
            url: res.spreadsheetUrl,
            linkLabel: "Open in Google Sheets",
            message: `Exported ${countLabel} to Google Sheets.`,
          };
        }}
        onClose={() => setExportOpen(false)}
      />
    </SiteShell>
  );
}

function FiguresContent({
  data,
  figures,
}: {
  data: SiteShellData;
  figures: ReturnType<typeof useSiteFigures>;
}) {
  if (figures.data) return <TaxNumbers data={data} figures={figures.data} />;

  const apiError = figures.error ? formatApiError(figures.error, "bootstrap") : null;
  return (
    <SiteShell section="guides">
      <div className="wrap page">
        {apiError ? (
          <>
            <div className="alert alert-warn" role="alert" data-testid="status-figures-error">
              <strong>{apiError.title}.</strong> {apiError.message}
            </div>
            <p className="stack-gap">
              <button type="button" className="btn btn-outline" onClick={() => void figures.refetch()}>
                Retry
              </button>
            </p>
          </>
        ) : (
          <div className="card" role="status" aria-live="polite">
            <p>Loading tax numbers…</p>
          </div>
        )}
      </div>
    </SiteShell>
  );
}

export function FiguresPage() {
  const figures = useSiteFigures();
  return <SiteDataGate section="guides">{(data) => <FiguresContent data={data} figures={figures} />}</SiteDataGate>;
}
