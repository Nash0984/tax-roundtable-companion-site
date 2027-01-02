import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import {
  annotateStatutoryTerms,
  type StatutoryTermEntry,
} from "@/tools/statutory-terms";

function safeUrl(url: string): string {
  return url.startsWith("https://") ? url : "";
}

function TermPopoverButton({
  matched,
  entry,
}: {
  matched: string;
  entry: StatutoryTermEntry;
}) {
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const wrapperRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

  const href = safeUrl(entry.url);

  return (
    <span className="term-inline-wrap" ref={wrapperRef}>
      <button
        type="button"
        className="term-inline-trigger"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {matched}
      </button>
      {open && (
        <span
          id={popoverId}
          role="dialog"
          aria-label={`${entry.shortTitle} definition`}
          className="term-inline-popover"
        >
          <span className="term-popover-head">
            <strong>{entry.shortTitle}</strong>
            <button
              type="button"
              className="term-popover-close"
              aria-label="Close definition"
              onClick={() => setOpen(false)}
            >
              <X size={13} aria-hidden="true" />
            </button>
          </span>
          <span className="term-popover-def">{entry.definition}</span>
          <span className="term-popover-foot">
            <span>{entry.citation}</span>
            {href && (
              <a href={href} target="_blank" rel="noopener noreferrer">
                IRS / Code <ExternalLink size={11} aria-hidden="true" />
              </a>
            )}
          </span>
        </span>
      )}
    </span>
  );
}

export function StatutoryTermText({ text }: { text: string }) {
  const segments = annotateStatutoryTerms(text);
  if (segments.length === 0) return null;
  return (
    <>
      {segments.map((seg, idx) =>
        seg.kind === "text" ? (
          seg.value
        ) : (
          <TermPopoverButton
            key={`${seg.entry.term}-${idx}`}
            matched={seg.matched}
            entry={seg.entry}
          />
        ),
      )}
    </>
  );
}
