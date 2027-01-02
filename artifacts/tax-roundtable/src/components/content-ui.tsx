import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { Link, useLocation } from "wouter";
import { CommandPalette } from "@/components/command-palette";
import { SourceInfoTooltip } from "@/components/source-info-tooltip";
import { StatutoryTermText } from "@/components/statutory-term-text";
import { ThemeToggle } from "@/components/theme-toggle";
import type { GuideSection } from "@/site-content/site-content-types";
import { updatePageMetadata, type HandoutPageMetadata } from "@/components/page-metadata";
import {
  formatApiError,
  formatDate,
  plain,
  useSiteData,
  type LiveGuide,
  type LiveGuideSummary,
  type SiteShellData,
} from "@/lib/site-data";

let lastFocusedLocation: string | null = null;

export function SiteShell({
  children,
  section = "none",
  handouts,
  isFallback = false,
}: {
  children: ReactNode;
  section?: string;
  handouts?: HandoutPageMetadata[];
  isFallback?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== "undefined" && navigator.onLine === false,
  );
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const [location] = useLocation();
  const { data, isLoading } = useSiteData();

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCmdkOpen((v) => !v);
      } else if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
        menuBtnRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (isFallback) return;
    if (lastFocusedLocation !== null && lastFocusedLocation !== location) {
      window.requestAnimationFrame(() => {
        document.getElementById("main-content")?.focus({ preventScroll: true });
      });
    }
    lastFocusedLocation = location;
  }, [isFallback, location]);

  const settings = data?.settings ?? {};
  const siteTitle = settings.site_title || "";
  const siteTagline = settings.site_tagline || "";
  const peerBarText = settings.peer_bar_text || "";
  const footerDisclaimer = settings.footer_disclaimer || "";
  const groupsIoUrl = safeHttpsHref(settings.groups_io_url || "");
  const groupsIoLabel = settings.groups_io_label || groupsIoUrl;
  const showJawnBranding = settings.jawn_branding_enabled === "true";
  const contentAsOf = data?.contentAsOf ?? "";
  useEffect(() => {
    let pathname = new URL(location, window.location.origin).pathname;
    while (pathname.length > 1 && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
    updatePageMetadata(pathname || "/", data?.guides ?? [], siteTitle, handouts ?? []);
  }, [data?.guides, handouts, location, siteTitle]);

  const nav = [
    { label: "Tax prep reference", href: "/guides/", id: "guides" },
    { label: "2027 watch", href: "/law-watch/", id: "law-watch" },
    { label: "Training", href: "/training/", id: "training" },
    { label: "Site ops", href: "/site-ops/", id: "site-ops" },
    { label: "Calendar", href: "/calendar/", id: "calendar" },
  ];

  return (
    <>
      <a className="usa-skipnav" href="#main-content">
        Skip to main content
      </a>
      {(Boolean(peerBarText) || isLoading) && (
        <aside className="peer-bar" aria-label="About Free Tax Prep Navigator">
          <div className="wrap">
            {peerBarText ? <p>{peerBarText}</p> : <p aria-hidden="true">{"\u00A0"}</p>}
          </div>
        </aside>
      )}
      <header className="site-header ed-topbar">
        <div className="wrap hdr-row ed-topbar-row">
          <Link
            className="brand ed-brand"
            href="/"
            aria-current={section === "home" ? "page" : undefined}
          >
            <img className="brand-mark" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={30} height={30} />
            <span className="brand-title ed-brand-title">
              {siteTitle || "Free Tax Prep Navigator"}
              <span className="sr-only"> home</span>
            </span>
          </Link>
          <button
            ref={menuBtnRef}
            className="menu-btn"
            data-testid="button-menu"
            type="button"
            aria-expanded={open}
            aria-controls="site-nav"
            onClick={() => setOpen(!open)}
          >
            <span aria-hidden="true">{open ? "×" : "≡"}</span>
            <span>{open ? "Close" : "Menu"}</span>
          </button>
          <nav className={`nav ed-nav${open ? "" : " closed"}`} id="site-nav" aria-label="Main">
            <ul>
              {nav.map((item) => (
                <li key={item.href}>
                  <Link
                    data-testid={`link-nav-${item.id}`}
                    href={item.href}
                    aria-current={section === item.id ? "page" : undefined}
                    onClick={() => setOpen(false)}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="ed-topbar-actions">
              <button
                type="button"
                className="nav-cmdk-btn"
                data-testid="button-open-command-palette"
                onClick={() => {
                  setOpen(false);
                  setCmdkOpen(true);
                }}
              >
                <Search size={14} aria-hidden="true" />
                <span>Search</span>
                <span className="sr-only"> reference content (Command K)</span>
                <kbd aria-hidden="true">⌘K</kbd>
              </button>
              <ThemeToggle />
              <Link
                data-testid="link-nav-assistant"
                className="ed-nav-cta"
                href="/assistant/"
                aria-current={section === "assistant" ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                Ask assistant
              </Link>
            </div>
          </nav>
        </div>
      </header>
      {isOffline && (
        <div
          className="offline-bar"
          role="status"
          aria-live="polite"
          data-testid="status-offline-banner"
        >
          <div className="wrap">
            <p>
              You are offline. Previously loaded tax figures, IRS letters and rejects, handouts,
              and calculators remain available. Live search and the Tax law assistant require an
              internet connection.
            </p>
          </div>
        </div>
      )}
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer ed-footer">
        <div className="wrap ed-footer-grid">
          <div className="ed-footer-about">
            <p className="ed-footer-brand">{siteTitle || "Free Tax Prep Navigator"}</p>
            {siteTagline && <p className="ed-footer-tagline">{siteTagline}</p>}
            {footerDisclaimer && <p className="ft-disc">{footerDisclaimer}</p>}
            {showJawnBranding && (
              <p className="ft-disc" data-testid="footer-jawn-branding">
                Part of <strong>JAWN</strong> (Joint Access Welfare Network).
              </p>
            )}
            {contentAsOf && <SourceInfoTooltip variant="compact" />}
            {groupsIoUrl && (
              <p className="ed-footer-community">
                <External href={groupsIoUrl}>{groupsIoLabel}</External>
              </p>
            )}
          </div>
          <nav className="ed-footer-col" aria-label="Return preparation">
            <h2>Return preparation</h2>
            <Link href="/guides/">How-to guides</Link>
            <Link href="/figures/">Tax numbers</Link>
            <Link href="/letters-and-rejects/">IRS letters &amp; rejects</Link>
            <Link href="/prwora/">Refundable credits check</Link>
            <Link href="/tools/">Calculators &amp; checks</Link>
            <Link href="/handouts/">Printable handouts</Link>
          </nav>
          <nav className="ed-footer-col" aria-label="2027 law and operations">
            <h2>2027 law &amp; operations</h2>
            <Link href="/law-watch/">2027 law &amp; benefits</Link>
            <Link href="/taxpayer-resources/">TAS &amp; LITC referrals</Link>
            <Link href="/files/">IRS forms &amp; publications</Link>
            <Link href="/errata/">Publication corrections</Link>
            <Link href="/training/">Volunteer training</Link>
            <Link href="/calendar/">IRS dates &amp; events</Link>
          </nav>
          <nav className="ed-footer-col" aria-label="Governance and tools">
            <h2>Governance &amp; access</h2>
            <Link href="/assistant/">Tax law assistant</Link>
            <Link href="/calendar/submit/">Submit a training event</Link>
            <Link href="/mobile/">Mobile &amp; offline app</Link>
            <Link href="/privacy/">Privacy</Link>
            <Link href="/accessibility/">Accessibility</Link>
            <Link href="/admin/sign-in/">Moderator sign-in</Link>
          </nav>
        </div>
      </footer>
      <CommandPalette open={cmdkOpen} onClose={() => setCmdkOpen(false)} />
    </>
  );
}

const PREP_REFERENCE_SECTIONS = [
  { id: "guides", label: "Guides", href: "/guides/" },
  { id: "figures", label: "Tax numbers", href: "/figures/" },
  { id: "rejects", label: "IRS letters and rejects", href: "/letters-and-rejects/" },
  { id: "prwora", label: "Credits check", href: "/prwora/" },
  { id: "tools", label: "Calculators", href: "/tools/" },
  { id: "handouts", label: "Handouts", href: "/handouts/" },
  { id: "files", label: "Forms", href: "/files/" },
  { id: "errata", label: "Corrections", href: "/errata/" },
] as const;

export function PrepReferenceSubnav({
  active,
}: {
  active: (typeof PREP_REFERENCE_SECTIONS)[number]["id"];
}) {
  const [open, setOpen] = useState(false);
  const current = PREP_REFERENCE_SECTIONS.find((item) => item.id === active);
  return (
    <nav className={`subnav-tabs${open ? " is-open" : ""}`} aria-label="Tax prep reference sections">
      {/* Phones only: one button in place of eight. */}
      <button type="button" className="subnav-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          In this section: <strong>{current?.label}</strong>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <ul>
        {PREP_REFERENCE_SECTIONS.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              aria-current={active === item.id ? "page" : undefined}
              data-testid={`link-subnav-${item.id}`}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SiteDataGate({
  section = "none",
  children,
}: {
  section?: string;
  children: (data: SiteShellData) => ReactNode;
}) {
  const { data, isLoading, error, refetch } = useSiteData();

  if (isLoading) {
    return (
      <SiteShell section={section}>
        <div className="wrap page">
          <div role="status" aria-live="polite" data-testid="status-site-loading" style={{ minHeight: "3rem", padding: "0.5rem 0", color: "var(--ink3)", fontSize: "0.95rem" }}>
            <span>Loading...</span>
          </div>
        </div>
      </SiteShell>
    );
  }

  if (error || !data) {
    const apiError = formatApiError(error, "bootstrap");
    return (
      <SiteShell section={section}>
        <div className="wrap page">
          <div
            className="alert alert-warn"
            role="alert"
            data-testid="status-site-error"
            data-error-code={apiError.code}
          >
            <strong>{apiError.title}.</strong> {apiError.message}
          </div>
          <p className="stack-gap">
            <button type="button" className="btn btn-outline" onClick={refetch}>
              Retry
            </button>
          </p>
        </div>
      </SiteShell>
    );
  }

  return <>{children(data)}</>;
}

export function Breadcrumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumbs">
      <ol className="crumbs">
        {trail.map((item) => (
          <li key={item.label}>
            {item.href ? (
              <Link href={item.href}>{item.label}</Link>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function CollapsibleNotice({
  tone = "info",
  title,
  summary,
  defaultOpen = false,
  className = "",
  testId,
  role,
  ariaLive,
  children,
}: {
  tone?: "info" | "warn" | "ok";
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  className?: string;
  testId?: string;
  role?: "note" | "status" | "alert";
  ariaLive?: "polite" | "assertive" | "off";
  children: ReactNode;
}) {
  return (
    <details
      className={`alert alert-${tone} alert-disclosure${className ? ` ${className}` : ""}`}
      open={defaultOpen || undefined}
      data-testid={testId}
      role={role}
      aria-live={ariaLive}
    >
      <summary className="alert-disclosure-summary">
        <span className="alert-disclosure-heading">
          <strong>{title}</strong>
          {summary ? <span className="alert-disclosure-preview">{summary}</span> : null}
        </span>
        <ChevronDown className="alert-disclosure-icon" size={18} aria-hidden="true" />
      </summary>
      <div className="alert-disclosure-body">{children}</div>
    </details>
  );
}

export function safeHttpsHref(href: string): string {
  if (!href) return "";
  try {
    const parsed = new URL(href);
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

type InlineToken =
  | { kind: "text"; value: string }
  | { kind: "code"; value: string }
  | { kind: "link"; label: string; href: string };

function tokenizeInlineText(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let i = 0;
  let plainStart = 0;

  const flushPlain = (end: number) => {
    if (end > plainStart) {
      tokens.push({ kind: "text", value: text.slice(plainStart, end) });
    }
  };

  while (i < text.length) {
    const ch = text[i];
    if (ch === "`") {
      const closeTick = text.indexOf("`", i + 1);
      if (closeTick > i + 1) {
        flushPlain(i);
        tokens.push({ kind: "code", value: text.slice(i + 1, closeTick) });
        i = closeTick + 1;
        plainStart = i;
        continue;
      }
    } else if (ch === "[") {
      const mid = text.indexOf("](", i + 1);
      const closeParen = mid === -1 ? -1 : text.indexOf(")", mid + 2);
      if (mid > i + 1 && closeParen > mid + 2) {
        flushPlain(i);
        tokens.push({
          kind: "link",
          label: text.slice(i + 1, mid),
          href: text.slice(mid + 2, closeParen).trim(),
        });
        i = closeParen + 1;
        plainStart = i;
        continue;
      }
    }
    i += 1;
  }

  flushPlain(text.length);
  return tokens;
}

export function InlineText({
  text,
  annotateTerms = false,
}: {
  text: string;
  annotateTerms?: boolean;
}) {
  const tokens = tokenizeInlineText(text);
  return (
    <>
      {tokens.map((token, index) => {
        if (token.kind === "link") {
          const target = token.href;
          const external = safeHttpsHref(target);
          if (external)
            return (
              <External key={`${index}-${target}`} href={external}>
                {token.label}
              </External>
            );
          if (target.startsWith("mailto:"))
            return (
              <a key={`${index}-${target}`} href={target}>
                {token.label}
              </a>
            );
          if (target.startsWith("/") && !target.startsWith("//"))
            return (
              <Link key={`${index}-${target}`} href={target}>
                {token.label}
              </Link>
            );
          return token.label;
        }
        return token.kind === "code" ? (
          <code className="mono" key={`${index}-${token.value}`}>
            {token.value}
          </code>
        ) : annotateTerms ? (
          <StatutoryTermText key={`term-${index}`} text={token.value} />
        ) : (
          token.value
        );
      })}
    </>
  );
}

export function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export function Badge({ children, tone = "" }: { children: ReactNode; tone?: string }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function Status({ status }: { status: string }) {
  return (
    <Badge
      tone={
        status === "Verified"
          ? "b-green"
          : status === "Source checked"
            ? "b-blue"
            : "b-gold"
      }
    >
      {status}
    </Badge>
  );
}

export function GuideCard({ guide }: { guide: LiveGuideSummary }) {
  const refSummary = guide.references.slice(0, 4).join(" · ");
  return (
    <li>
      <article className="card gcard ed-guide-card">
        <h3>
          <Link data-testid={`link-guide-${guide.slug}`} href={`/guides/${guide.slug}/`}>
            {guide.title}
          </Link>
        </h3>
        <p className="ed-guide-summary">{guide.summary}</p>
        <p className="ed-guide-meta">
          {refSummary ? <span className="ed-guide-refs">{refSummary}</span> : null}
          {refSummary ? <span aria-hidden="true"> · </span> : null}
          <span className="ed-tabular">
            TY {guide.taxYear} · Reviewed {formatDate(guide.lastReviewedOn)}
          </span>
        </p>
      </article>
    </li>
  );
}

/** Headings, paragraphs, lists and tables, for guides and for pages about the site. */
export function ContentSections({
  sections,
  onAskSection,
}: {
  sections: GuideSection[];
  onAskSection?: (heading: string) => void;
}) {
  return (
    <>
      {sections.map((section, index) => (
        <section key={section.heading} aria-labelledby={`guide-section-${index}`}>
          <div className="guide-section-head">
            <h2 id={`guide-section-${index}`}>{section.heading}</h2>
            {onAskSection && (
              <button
                type="button"
                className="figures-action-btn no-print guide-section-ask-btn"
                onClick={() => onAskSection(section.heading)}
              >
                Ask about this section
              </button>
            )}
          </div>
          {section.blocks.map((block, i) =>
            block.kind === "paragraph" ? (
              <p key={`${section.heading}-p-${i}`}>
                <InlineText text={block.text} annotateTerms={Boolean(onAskSection)} />
              </p>
            ) : block.kind === "steps" ? (
              <ol className="steps" key={`${section.heading}-s-${i}`}>
                {block.items.map((item, itemIdx) => (
                  <li key={`${section.heading}-s-${i}-${itemIdx}`}>
                    <InlineText text={item} />
                  </li>
                ))}
              </ol>
            ) : block.kind === "bullets" ? (
              <ul className="content-bullets" key={`${section.heading}-b-${i}`}>
                {block.items.map((item) => (
                  <li key={item}>
                    <InlineText text={item} />
                  </li>
                ))}
              </ul>
            ) : (
              <table className="limits stack" key={`${section.heading}-t-${i}`}>
                <caption className="sr-only">{block.caption}</caption>
                <thead>
                  <tr>
                    {block.columns.map((column) => (
                      <th scope="col" key={column}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={`${section.heading}-t-${i}-r-${rowIndex}`}>
                      {row.map((cell, cellIndex) => (
                        <td
                          key={`${rowIndex}-${cellIndex}`}
                          data-label={cellIndex > 0 ? block.columns[cellIndex] : undefined}
                        >
                          <InlineText text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ),
          )}
        </section>
      ))}
    </>
  );
}

export function GuideContent({
  guide,
  onAskSection,
}: {
  guide: LiveGuide;
  onAskSection?: (heading: string) => void;
}) {
  return (
    <>
      <div className="summary">
        <dl>
          <div className="row short">
            <dt>Short answer</dt>
            <dd>
              <InlineText text={guide.shortAnswer} />
            </dd>
          </div>
          <div className="row">
            <dt>Scope</dt>
            <dd>
              <InlineText text={guide.scope} />
            </dd>
          </div>
          <div className="row">
            <dt>IRS source</dt>
            <dd>
              <InlineText text={guide.sourceLine} />
            </dd>
          </div>
          <div className="row">
            <dt>What this means at your site</dt>
            <dd>
              <InlineText text={guide.atYourSite} />
            </dd>
          </div>
        </dl>
        {guide.options?.length ? (
          <>
            <h2 className="opts-h">{guide.optionsHeading || "Options"}</h2>
            <div className="opts">
              {guide.options.map((option) => (
                <section className="opt" key={option.title}>
                  <h3>
                    <InlineText text={option.title} />
                  </h3>
                  <dl>
                    <dt>Best for</dt>
                    <dd>{plain(option.bestFor)}</dd>
                    <dt>What to do</dt>
                    <dd>{plain(option.whatToDo)}</dd>
                    <dt>Downside</dt>
                    <dd>{plain(option.downside)}</dd>
                  </dl>
                </section>
              ))}
            </div>
          </>
        ) : null}
      </div>
      <ContentSections sections={guide.sections} onAskSection={onAskSection} />
      <h2>Primary sources</h2>
      <ul className="sources">
        {guide.sources.map((source) => (
          <li key={source.label + source.url}>
            <External href={source.url}>{source.label}</External>
            <span className="why">
              <InlineText text={source.why} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
