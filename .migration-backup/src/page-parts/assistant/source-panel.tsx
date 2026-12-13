import type { SourceCard } from "@/assistant/assistant-types";
import { formatCalendarDate } from "@/dates/format-dates";
import { ExternalLink } from "@/page-parts/inline-text";

// The sources behind an answer. Cited passages come first, with the exact words, where they
// come from, the tax year, and the IRS sources they rest on. Passages the search found but the
// answer did not cite are listed after them.

const KIND_LABELS: Record<SourceCard["kind"], string> = { guide: "Roundtable guide", correction: "Verified Pub correction" };

function SourceItem({ card, cited, active }: { card: SourceCard; cited: boolean; active: boolean }) {
  return (
    <li className={`source-item${active ? " is-active" : ""}`} id={`source-${card.label}`} aria-current={active ? "true" : undefined}>
      <div className="source-head">
        <span className="source-num" aria-hidden="true">
          {card.label.slice(1)}
        </span>
        <div>
          <p className="source-kind">
            {KIND_LABELS[card.kind]}
            {card.taxYear ? `, ${card.taxYear} returns` : ""}
          </p>
          <h3>{card.title}</h3>
          {card.heading ? <p className="source-heading">{card.heading}</p> : null}
        </div>
      </div>
      <blockquote className="source-quote">{card.text}</blockquote>
      <p className="source-meta">
        {card.asOf ? `Checked ${formatCalendarDate(card.asOf)}. ` : ""}
        <a href={card.url}>Open this on the site</a>
      </p>
      {card.primarySources.length > 0 ? (
        <ul className="source-primary" aria-label="IRS and other primary sources">
          {card.primarySources.map((source) => (
            <li key={source.url}>
              <ExternalLink href={source.url}>{source.label}</ExternalLink>
            </li>
          ))}
        </ul>
      ) : null}
      {cited ? null : <p className="source-note">Found by the search, not used in the answer.</p>}
    </li>
  );
}

export function SourcePanel({ sources, citedLabels, activeLabel, onClose }: { sources: SourceCard[]; citedLabels: string[]; activeLabel: string | null; onClose: () => void }) {
  const cited = sources.filter((card) => citedLabels.includes(card.label));
  const others = sources.filter((card) => !citedLabels.includes(card.label));
  return (
    <aside className="source-panel" aria-labelledby="source-panel-title">
      <div className="source-panel-head">
        <h2 id="source-panel-title">Sources</h2>
        <button type="button" className="linkbtn source-close" onClick={onClose}>
          Close
        </button>
      </div>
      {sources.length === 0 ? (
        <p className="muted">Ask a question. The passages behind each answer appear here, word for word.</p>
      ) : (
        <>
          <ul className="source-list">
            {cited.map((card) => (
              <SourceItem card={card} cited active={card.label === activeLabel} key={card.label} />
            ))}
          </ul>
          {others.length > 0 ? (
            <details className="source-others">
              <summary>Also found ({others.length})</summary>
              <ul className="source-list">
                {others.map((card) => (
                  <SourceItem card={card} cited={false} active={card.label === activeLabel} key={card.label} />
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </aside>
  );
}
