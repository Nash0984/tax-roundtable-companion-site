import { useEffect, useMemo, useState } from "react";
import { Flag, Printer, Search, Sparkles } from "lucide-react";
import { Link, useSearch } from "wouter";
import { ChoiceGroup } from "@/components/choice-group";
import {
  Badge,
  Breadcrumbs,
  External,
  PrepReferenceSubnav,
  safeHttpsHref,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { CopyNoteButton } from "@/components/copy-note-button";
import { useAssistantChat } from "@/lib/assistant-context";
import {
  buildReportCorrectionHref,
  formatApiError,
  formatDate,
  useLettersAndRejects,
  type LettersAndRejectsData,
} from "@/lib/site-data";
import {
  findLettersAndRejects,
  lookupEntries,
  needsLitcHandoff,
  proofChecklistForEntry,
  type LookupEntry,
  type LookupKind,
} from "@/tools/letter-and-reject-lookup";

const nameOf = (entry: LookupEntry) => entry.codes.join(", ");

function noteText(entry: LookupEntry) {
  const proofGroups = proofChecklistForEntry(entry);
  return [
    `${nameOf(entry)}: ${entry.title}`,
    ...(entry.deadline ? [`Deadline: ${entry.deadline}`] : []),
    ...(entry.where ? [`Where in TaxSlayer: ${entry.where}`] : []),
    ...entry.steps.map((step, i) => `${i + 1}. ${step}`),
    ...(entry.papers.length ? [`Bring: ${entry.papers.join("; ")}`] : []),
    ...proofGroups.flatMap((group) => [group.heading, ...group.items.map((item) => `- ${item}`)]),
    `Source: ${entry.sources.map((source) => source.label).join("; ")}`,
  ].join("\n");
}

function EntryDetails({ entry, onPrint }: { entry: LookupEntry; onPrint: () => void }) {
  const { openWithQuestion } = useAssistantChat();
  const proofGroups = proofChecklistForEntry(entry);
  const showLitc = needsLitcHandoff(entry);
  return (
    <div className="reject-row-body">
      <p>{entry.summary}</p>
      {entry.deadline && (
        <p className="lookup-deadline">
          <strong>Deadline:</strong> {entry.deadline}
        </p>
      )}
      {entry.where && (
        <p>
          <strong>In TaxSlayer:</strong> {entry.where}
        </p>
      )}
      <h3>What to do</h3>
      <ul className="reject-checklist">
        {entry.steps.map((step, stepIndex) => {
          const id = `step-${entry.key}-${stepIndex}`;
          return (
            <li key={step}>
              <label htmlFor={id}>
                <input id={id} name={id} type="checkbox" />
                <span>{step}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {entry.papers.length > 0 && (
        <>
          <h3>{entry.kind === "letter" ? "Papers to gather" : "Forms involved"}</h3>
          <ul className="lookup-papers">
            {entry.papers.map((paper) => (
              <li key={paper}>{paper}</li>
            ))}
          </ul>
        </>
      )}
      {proofGroups.length > 0 && (
        <div className="lookup-proof-groups">
          <h3>Proof checklist (send copies only)</h3>
          {proofGroups.map((group, groupIndex) => (
            <div key={group.heading}>
              <p><strong>{group.heading}</strong></p>
              <ul className="reject-checklist">
                {group.items.map((item, proofIndex) => {
                  const id = `proof-${entry.key}-${groupIndex}-${proofIndex}`;
                  return (
                    <li key={item}>
                      <label htmlFor={id}>
                        <input id={id} name={id} type="checkbox" />
                        <span>{item}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <p className="small muted">
            <Link href="/handouts/notice-proof-checklist-cp75-5071c-4883c/">
              Open full printable CP75 / 5071C / 4883C checklist
            </Link>
          </p>
        </div>
      )}
      {entry.siteNote && (
        <p className="alert alert-info">
          <strong>For the volunteer:</strong> {entry.siteNote}
        </p>
      )}
      <p className="reject-meta">
        {entry.sources.map((source, i) => (
          <span key={source.url}>
            {i > 0 && " · "}
            {safeHttpsHref(source.url) ? <External href={source.url}>{source.label}</External> : source.label}
          </span>
        ))}{" "}
        · Checked {formatDate(entry.verifiedOn)}
      </p>
      <div className="figures-row-actions">
        <button type="button" className="figures-action-btn" onClick={onPrint} data-testid={`button-print-${entry.key}`}>
          <Printer size={14} aria-hidden="true" />
          <span>Print for the client</span>
        </button>
        <CopyNoteButton text={noteText(entry)} label="Copy steps" />
        {showLitc && (
          <Link href="/handouts/litc-warm-handoff-brief/" className="figures-action-btn">
            <span>LITC handoff sheet</span>
          </Link>
        )}
        <button
          type="button"
          className="figures-action-btn is-ai"
          onClick={() =>
            openWithQuestion(
              entry.kind === "letter"
                ? `How should a free tax prep volunteer help someone who got IRS notice ${entry.codes[0]}?`
                : `How should a free tax prep volunteer fix IRS e-file reject ${entry.codes[0]} (${entry.title})?`,
              true,
            )
          }
        >
          <Sparkles size={14} aria-hidden="true" />
          <span>Ask the assistant</span>
        </button>
        <Link
          href={buildReportCorrectionHref({
            pub: entry.kind === "letter" ? `IRS letter ${entry.codes[0]}` : `E-File Reject ${entry.codes[0]}`,
            page: "",
            note: `Problem with ${nameOf(entry)} (${entry.title}): `,
            source: safeHttpsHref(entry.sources[0]?.url ?? ""),
          })}
          className="figures-action-btn"
        >
          <Flag size={14} aria-hidden="true" />
          <span>Report a mistake</span>
        </Link>
      </div>
    </div>
  );
}

function PrintSheet({ entry }: { entry: LookupEntry }) {
  const proofGroups = proofChecklistForEntry(entry);
  const showLitc = needsLitcHandoff(entry);
  return (
    <section className="reject-print-handout" aria-label="Printed sheet for the client">
      <p className="reject-print-kicker">Free Tax Prep Roundtable</p>
      <h2>{entry.title}</h2>
      <p>
        <strong>{entry.kind === "letter" ? "IRS letter" : "IRS e-file reject code"}:</strong> {nameOf(entry)}
      </p>
      <p>{entry.summary}</p>
      {entry.deadline && (
        <p>
          <strong>Deadline:</strong> {entry.deadline}
        </p>
      )}
      <h3>What to do</h3>
      <ul className="reject-print-checklist">
        {entry.steps.map((step) => (
          <li key={step}>
            <span className="reject-print-box" aria-hidden="true">
              ☐
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ul>
      {entry.papers.length > 0 && (
        <>
          <h3>Bring or gather</h3>
          <ul className="reject-print-checklist">
            {entry.papers.map((paper) => (
              <li key={paper}>
                <span className="reject-print-box" aria-hidden="true">
                  ☐
                </span>
                <span>{paper}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {proofGroups.map((group) => (
        <div key={group.heading}>
          <h3>{group.heading}</h3>
          <ul className="reject-print-checklist">
            {group.items.map((item) => (
              <li key={item}>
                <span className="reject-print-box" aria-hidden="true">
                  ☐
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {showLitc && (
        <p className="reject-print-meta">
          <strong>Need free help with an audit or IRS dispute?</strong> Find a Low Income Taxpayer Clinic at IRS.gov/litc, or call the Taxpayer Advocate Service at 877-777-4778.
        </p>
      )}
      <p className="reject-print-meta">
        General information from community tax volunteers. Not an official IRS page. Sources:{" "}
        {entry.sources.map((source) => source.label).join("; ")}. Checked {formatDate(entry.verifiedOn)}.
      </p>
      <p className="reject-print-privacy">Do not write Social Security, ITIN, or bank account numbers on this sheet.</p>
    </section>
  );
}

function LookupContent({ data }: { data: LettersAndRejectsData }) {
  const searchString = useSearch();
  const parseKind = (raw: string | null): LookupKind | "all" =>
    raw === "letter" || raw === "reject" ? raw : "all";
  const [query, setQuery] = useState(() => new URLSearchParams(searchString).get("q") ?? "");
  const [kind, setKind] = useState<LookupKind | "all">(() =>
    parseKind(new URLSearchParams(searchString).get("kind")),
  );
  useEffect(() => {
    const params = new URLSearchParams(searchString);
    setQuery(params.get("q") ?? "");
    setKind(parseKind(params.get("kind")));
  }, [searchString]);
  const [printing, setPrinting] = useState<LookupEntry | null>(null);
  const entries = useMemo(() => lookupEntries(data.letters, data.rejectCodes ?? []), [data]);
  const found = findLettersAndRejects(entries, query).filter((entry) => kind === "all" || entry.kind === kind);
  const groups = [
    { kind: "letter", heading: "IRS letters", items: found.filter((entry) => entry.kind === "letter") },
    { kind: "reject", heading: "E-file rejects", items: found.filter((entry) => entry.kind === "reject") },
  ].filter((group) => group.items.length > 0);

  function print(entry: LookupEntry) {
    setPrinting(entry);
    // Two frames, so the sheet is on the page before the print window opens.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.print()));
  }

  return (
    <SiteShell section="guides">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: "Tax prep reference", href: "/guides/" },
              { label: "IRS letters and rejects" },
            ]}
          />
          <PrepReferenceSubnav active="rejects" />
          <h1>IRS letters and e-file rejects</h1>
          <p className="lead">
            Type the number on an IRS letter, or the code from a rejected return. See what it means, the
            deadline and what to do, then print a sheet for the client.
          </p>
        </div>
      </section>

      <div className="wrap page">
        <div className="lookup-controls">
          <label className="lookup-search" htmlFor="lookup-query">
            <span>Letter number, reject code or a few words</span>
            <span className="search-field">
              <Search size={18} aria-hidden="true" />
              <input
                id="lookup-query"
                name="q"
                type="search"
                className="input"
                data-testid="input-letter-or-reject"
                placeholder="CP75, 5071C, IND-507 or refund on hold"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </span>
          </label>
          <ChoiceGroup
            legend="Show"
            choices={[
              { value: "all", label: "Both" },
              { value: "letter", label: "IRS letters" },
              { value: "reject", label: "E-file rejects" },
            ]}
            value={kind}
            onChange={setKind}
          />
        </div>
        <p className="figures-count" role="status">
          {found.length === entries.length ? `${entries.length} listed` : `${found.length} of ${entries.length} match`}
        </p>

        {groups.length === 0 ? (
          <div className="empty-panel">
            <h2>Nothing here matches</h2>
            <p>
              Check the number in the top or bottom right corner of the letter. The IRS explains every letter at{" "}
              <External href="https://www.irs.gov/individuals/understanding-your-irs-notice-or-letter">
                Understanding your IRS notice or letter
              </External>
              .
            </p>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setQuery("");
                setKind("all");
              }}
            >
              Show everything
            </button>
          </div>
        ) : (
          groups.map((group) => (
            <section key={group.kind} className="lookup-group" aria-labelledby={`lookup-${group.kind}`}>
              <h2 id={`lookup-${group.kind}`}>{group.heading}</h2>
              <ul className="reject-accordion">
                {group.items.map((entry) => (
                  <li key={entry.key}>
                    {/* The key opens the entry again when it becomes the only match. */}
                    <details key={String(found.length === 1)} className="reject-row" open={found.length === 1}>
                      <summary className="lookup-summary">
                        <span className="lookup-codes">
                          <span className="reject-code-pill">{nameOf(entry)}</span>
                          <Badge tone={entry.urgent ? "b-amber" : "b-gray"}>{entry.tag}</Badge>
                        </span>
                        <span className="lookup-title">{entry.title}</span>
                      </summary>
                      <EntryDetails entry={entry} onPrint={() => print(entry)} />
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
      {printing && <PrintSheet entry={printing} />}
    </SiteShell>
  );
}

function LettersAndRejectsGate({
  lookup,
}: {
  lookup: ReturnType<typeof useLettersAndRejects>;
}) {
  if (lookup.data) return <LookupContent data={lookup.data} />;

  const apiError = lookup.error ? formatApiError(lookup.error, "bootstrap") : null;
  return (
    <SiteShell section="guides">
      <div className="wrap page">
        {apiError ? (
          <>
            <div className="alert alert-warn" role="alert" data-testid="status-letters-rejects-error">
              <strong>{apiError.title}.</strong> {apiError.message}
            </div>
            <p className="stack-gap">
              <button type="button" className="btn btn-outline" onClick={() => void lookup.refetch()}>
                Retry
              </button>
            </p>
          </>
        ) : (
          <div className="card" role="status" aria-live="polite">
            <p>Loading IRS letters and e-file rejects…</p>
          </div>
        )}
      </div>
    </SiteShell>
  );
}

export function LettersAndRejectsPage() {
  const lookup = useLettersAndRejects();
  return <SiteDataGate section="guides">{() => <LettersAndRejectsGate lookup={lookup} />}</SiteDataGate>;
}
