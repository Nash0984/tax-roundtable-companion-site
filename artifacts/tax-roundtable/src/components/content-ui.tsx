import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  formatApiError,
  formatDate,
  plain,
  useSiteData,
  type LiveGuide,
  type SiteBootstrapData,
} from "@/lib/site-data";

export function SiteShell({ children, section = "none" }: { children: ReactNode; section?: string }) {
  const [open, setOpen] = useState(false);
  const [location] = useLocation();
  const { data } = useSiteData();
  const settings = data?.settings ?? {};
  const siteTitle = settings.site_title || settings.site_name || "";
  const siteTagline = settings.site_tagline || "";
  const peerBarText = settings.peer_bar_text || "";
  const footerDisclaimer = settings.footer_disclaimer || "";
  const groupsIoUrl = safeHttpsHref(settings.groups_io_url || "");
  const groupsIoLabel = settings.groups_io_label || groupsIoUrl;
  const contentAsOf = data?.contentAsOf ?? "";
  useEffect(() => {
    const pathname = new URL(location, window.location.origin).pathname.replace(/\/+$/, "") || "/";
    const page = pageMetadata(pathname, data?.guides ?? [], siteTitle);
    const title = !siteTitle
      ? page.title
      : page.title === siteTitle
        ? siteTitle
        : `${page.title} | ${siteTitle}`;
    if (title) document.title = title;
    setMetaContent('meta[name="description"]', page.description);
    if (title) setMetaContent('meta[property="og:title"]', title);
    setMetaContent('meta[property="og:description"]', page.description);
    if (title) setMetaContent('meta[name="twitter:title"]', title);
    setMetaContent('meta[name="twitter:description"]', page.description);
    setMetaContent('meta[name="robots"]', page.noIndex ? "noindex, nofollow" : "index, follow");
  }, [data?.guides, location, siteTitle]);

  const nav = [
    { label: "Home", href: "/", id: "home" },
    { label: "Learn & Certify", href: "/training/", id: "training" },
    { label: "Tax Prep Reference", href: "/guides/", id: "guides" },
    { label: "Site Operations", href: "/site-ops/", id: "site-ops" },
    { label: "Calendar", href: "/calendar/", id: "calendar" },
    { label: "Ask", href: "/assistant/", id: "assistant" },
  ];

  return (
    <>
      <a className="usa-skipnav" href="#main-content">
        Skip to main content
      </a>
      {peerBarText && (
        <div className="peer-bar">
          <div className="wrap">
            <p>{peerBarText}</p>
          </div>
        </div>
      )}
      <header className="site-header">
        <div className="wrap hdr-row">
          <Link className="brand" href="/">
            <span className="brand-mark" aria-hidden="true">
              FT
            </span>
            <span className="brand-text">
              <span className="brand-title">{siteTitle || "Roundtable"}</span>
              {siteTagline && <span className="brand-sub">{siteTagline}</span>}
            </span>
          </Link>
          <button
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
          <nav className={`nav${open ? "" : " closed"}`} id="site-nav" aria-label="Main">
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
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="wrap ft">
          <div>
            {footerDisclaimer && <p className="ft-disc">{footerDisclaimer}</p>}
            {contentAsOf && <p>Live reference data as of {formatDate(contentAsOf)}.</p>}
          </div>
          {groupsIoUrl && (
            <div>
              <a href={groupsIoUrl} target="_blank" rel="noopener noreferrer">
                {groupsIoLabel}
              </a>
            </div>
          )}
        </div>
      </footer>
    </>
  );
}

function setMetaContent(selector: string, content: string) {
  const element = document.querySelector<HTMLMetaElement>(selector);
  if (element) element.content = content;
}

function pageMetadata(pathname: string, guides: LiveGuide[], siteTitle: string) {
  const printGuideMatch = pathname.match(/^\/guides\/([^/]+)\/print$/);
  if (printGuideMatch) {
    const guide = guides.find((item) => item.slug === printGuideMatch[1]);
    return {
      title: guide ? `Print: ${plain(guide.title)}` : "Print guide",
      description: guide
        ? plain(guide.summary)
        : "Printer-friendly version of a VITA/TCE volunteer guide.",
      noIndex: true,
    };
  }
  const guideMatch = pathname.match(/^\/guides\/([^/]+)$/);
  if (guideMatch) {
    const guide = guides.find((item) => item.slug === guideMatch[1]);
    return {
      title: guide ? plain(guide.title) : "How-to guide",
      description: guide
        ? plain(guide.summary)
        : "Practical VITA/TCE volunteer guidance with current IRS sources and scope notes.",
      noIndex: false,
    };
  }

  const pages: Record<string, { title: string; description: string; noIndex?: boolean }> = {
    "/": {
      title: siteTitle || "Home",
      description:
        "Independent learning and reference resources for VITA and TCE volunteers. The Roundtable supports volunteers; it does not prepare taxpayer returns.",
    },
    "/guides": {
      title: "Tax Prep Reference",
      description:
        "Return-preparation guides, tax-law rules, e-file troubleshooting, and IRS sources for VITA and TCE volunteers.",
    },
    "/site-ops": {
      title: "Site Operations",
      description:
        "Quality Site Requirements (QSR), SPEC grants, intake procedures, virtual site models, and coordinator references for VITA and TCE programs.",
    },
    "/errata": {
      title: "Pub corrections | Tax Prep Reference",
      description:
        "Verified corrections to IRS volunteer publications, with source citations and tax-year context for VITA/TCE volunteers.",
    },
    "/files": {
      title: "Forms & IRS pubs | Tax Prep Reference",
      description:
        "Official IRS forms, publications, and desk aids linked directly to their primary sources.",
    },
    "/training": {
      title: "Learn & Certify",
      description:
        "Role-based VITA and TCE volunteer learning paths, universal requirements, and official IRS certification links.",
    },
    "/assistant": {
      title: "Ask the volunteer guides",
      description:
        "Ask about published VITA/TCE volunteer guidance. Do not enter taxpayer details; questions are sent to the configured answer provider.",
      noIndex: true,
    },
    "/calendar": {
      title: "IRS dates and partner events",
      description:
        "Federal IRS tax-season dates and approved partner learning events. This calendar does not list site appointments or volunteer shifts.",
    },
    "/calendar/submit": {
      title: "Submit a partner learning event",
      description:
        "Verified partners can submit learning events for review. Approved events appear on the public Roundtable calendar.",
      noIndex: true,
    },
    "/admin": {
      title: "Moderator desk",
      description: "Restricted tools for reviewing Roundtable reference content and partner events.",
      noIndex: true,
    },
    "/admin/events": {
      title: "Partner event review",
      description: "Restricted queue for moderators to review and approve partner learning events.",
      noIndex: true,
    },
    "/admin/sign-in": {
      title: "Moderator sign-in information",
      description: "Information for verified partner moderators and administrators.",
      noIndex: true,
    },
    "/sign-in": {
      title: "Partner sign-in",
      description: "Sign in to submit partner events or access moderator tools.",
      noIndex: true,
    },
    "/sign-up": {
      title: "Partner account setup",
      description: "Set up a partner account to submit learning events for review.",
      noIndex: true,
    },
    "/search": {
      title: "Search volunteer resources",
      description: "Search published VITA/TCE volunteer guides and reference materials.",
      noIndex: true,
    },
  };
  return pages[pathname] ?? {
    title: "Volunteer reference",
    description: "Independent learning and reference resources for VITA/TCE volunteers.",
    noIndex: false,
  };
}

export function PrepReferenceSubnav({ active }: { active: "guides" | "files" | "errata" }) {
  const items = [
    { id: "guides" as const, label: "Prep guides", href: "/guides/" },
    { id: "files" as const, label: "Forms & IRS pubs", href: "/files/" },
    { id: "errata" as const, label: "Pub corrections", href: "/errata/" },
  ];
  return (
    <nav className="subnav-tabs" aria-label="Tax Prep Reference sections">
      <ul>
        {items.map((item) => (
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
  children: (data: SiteBootstrapData) => ReactNode;
}) {
  const { data, isLoading, error, refetch } = useSiteData();

  if (isLoading) {
    return (
      <SiteShell section={section}>
        <div className="wrap page">
          <div className="card" role="status" aria-live="polite" data-testid="status-site-loading">
            <p>Loading live reference data…</p>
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

export function safeHttpsHref(href: string): string {
  if (!href) return "";
  try {
    const parsed = new URL(href);
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

export function InlineText({ text }: { text: string }) {
  const chunks = text.split(/(`[^`]+`|\[[^\]]+\]\([^)]+\))/g).filter(Boolean);
  return (
    <>
      {chunks.map((chunk, index) => {
        const link = chunk.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const target = link[2].trim();
          const external = safeHttpsHref(target);
          if (external)
            return (
              <a
                key={`${index}-${target}`}
                href={external}
                target="_blank"
                rel="noopener noreferrer"
              >
                {link[1]}
              </a>
            );
          if (target.startsWith("/") && !target.startsWith("//"))
            return (
              <Link key={`${index}-${target}`} href={target}>
                {link[1]}
              </Link>
            );
          return link[1];
        }
        return chunk.startsWith("`") ? (
          <code className="mono" key={`${index}-${chunk}`}>
            {chunk.slice(1, -1)}
          </code>
        ) : (
          chunk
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

export function GuideCard({ guide }: { guide: LiveGuide }) {
  return (
    <li>
      <article className="card gcard">
        <h3>
          <Link data-testid={`link-guide-${guide.slug}`} href={`/guides/${guide.slug}/`}>
            {guide.title}
          </Link>
        </h3>
        <p>{guide.summary}</p>
        <p className="refs">
          {guide.references.map((ref) => (
            <span className="ref" key={ref}>
              {ref}
            </span>
          ))}
        </p>
        <p className="small muted">
          Tax year {guide.taxYear} returns · Last reviewed {formatDate(guide.lastReviewedOn)}
        </p>
      </article>
    </li>
  );
}

export function GuideContent({ guide }: { guide: LiveGuide }) {
  type Block =
    | { kind: "paragraph"; text: string }
    | { kind: "steps"; items: string[] }
    | { kind: "table"; caption: string; columns: string[]; rows: string[][] };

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
      {guide.sections.map((section, index) => (
        <section key={section.heading} aria-labelledby={`guide-section-${index}`}>
          <h2 id={`guide-section-${index}`}>{section.heading}</h2>
          {(section.blocks as Block[]).map((block, i) =>
            block.kind === "paragraph" ? (
              <p key={`${section.heading}-p-${i}`}>
                <InlineText text={block.text} />
              </p>
            ) : block.kind === "steps" ? (
              <ol className="steps" key={`${section.heading}-s-${i}`}>
                {block.items.map((item, itemIdx) => (
                  <li key={`${section.heading}-s-${i}-${itemIdx}`}>
                    <InlineText text={item} />
                  </li>
                ))}
              </ol>
            ) : (
              <table className="limits" key={`${section.heading}-t-${i}`}>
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
                        <td key={`${rowIndex}-${cellIndex}`}>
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
