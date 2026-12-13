import { Fragment, type ReactNode } from "react";

// Shows stored text with two small marks (see site-content-types.ts):
// `code` for form numbers, and [label](link) for links. Everything else is plain text,
// and React escapes it, so stored text can never add HTML to a page.

const MARK_PATTERN = /`([^`]+)`|\[([^[\]]+)\]\(([^()\s]+)\)/g;

export function isSafeLink(url: string): boolean {
  return /^https:\/\//i.test(url) || (url.startsWith("/") && !url.startsWith("//"));
}

function renderCodeOnly(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/`([^`]+)`/g).map((part, index) =>
    index % 2 === 1 ? (
      <span className="mono" key={`${keyPrefix}-${index}`}>
        {part}
      </span>
    ) : (
      <Fragment key={`${keyPrefix}-${index}`}>{part}</Fragment>
    ),
  );
}

export function InlineText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(MARK_PATTERN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) parts.push(text.slice(lastIndex, start));
    // A group that did not take part in the match is undefined at run time.
    const code: string | undefined = match[1];
    const label: string | undefined = match[2];
    const url: string | undefined = match[3];
    if (code !== undefined) {
      parts.push(
        <span className="mono" key={start}>
          {code}
        </span>,
      );
    } else if (label !== undefined && url !== undefined && isSafeLink(url)) {
      parts.push(
        url.startsWith("/") ? (
          <a href={url} key={start}>
            {renderCodeOnly(label, `l${start}`)}
          </a>
        ) : (
          <ExternalLink href={url} key={start}>
            {renderCodeOnly(label, `l${start}`)}
          </ExternalLink>
        ),
      );
    } else {
      parts.push(match[0]);
    }
    lastIndex = start + match[0].length;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return <>{parts}</>;
}

/** Plain text with the marks removed, for search and page titles. */
export function plainText(text: string): string {
  return text.replace(MARK_PATTERN, (_whole, code: string | undefined, label: string | undefined) => code ?? (label ?? "").replace(/`/g, ""));
}

export function ExternalLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children} <span className="newtab">(opens in new tab)</span>
    </a>
  );
}
