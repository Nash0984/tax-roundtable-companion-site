import type { ReactNode } from "react";
import { formatCalendarDate } from "@/dates/format-dates";
import { FOOTER_NOTICE, ROUNDTABLE_DISCUSSION_URL, SECTION_NAMES, SITE_NAME, SITE_TAGLINE, VOLUNTEER_RESOURCE_NOTICE } from "@/site-settings/site-settings";
import { isStaticExportBuild } from "@/site-content/load-site-content";
import { Icon } from "./icons";
import { ExternalLink } from "./inline-text";

export type SiteSection = "home" | "guides" | "errata" | "files" | "assistant" | "admin" | "none";

const NAVIGATION: { section: SiteSection; label: string; href: string }[] = [
  { section: "home", label: "Home", href: "/" },
  { section: "guides", label: SECTION_NAMES.guides, href: "/guides/" },
  { section: "errata", label: SECTION_NAMES.corrections, href: "/errata/" },
  { section: "files", label: SECTION_NAMES.files, href: "/files/" },
  // The chat needs a server, so the demo copy leaves it out.
  ...(isStaticExportBuild() ? [] : [{ section: "assistant" as const, label: SECTION_NAMES.assistant, href: "/assistant/" }]),
];

/** Every page: skip link, the gray volunteer resource bar, header, main content and footer. */
export function SitePage({ section, contentAsOf, children }: { section: SiteSection; contentAsOf?: string; children: ReactNode }) {
  return (
    <>
      <a className="usa-skipnav" href="#main-content">
        Skip to main content
      </a>
      <section className="peer-bar" aria-label="About this site">
        <div className="wrap">
          <p>
            <Icon name="info" />
            <span>{VOLUNTEER_RESOURCE_NOTICE}</span>
          </p>
        </div>
      </section>
      <header className="site-header">
        <div className="wrap hdr-row">
          <a className="brand" href="/">
            <span className="brand-mark">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <rect x="5" y="2.5" width="14" height="19" rx="2" fill="none" stroke="#fff" strokeWidth="1.8" />
                <path d="M8.5 7.5h7M8.5 11h7M8.5 14.5h4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
                <circle cx="16.5" cy="17.5" r="3.2" fill="#73B3E7" />
              </svg>
            </span>
            <span className="brand-text">
              <span className="brand-title">{SITE_NAME}</span>
              <span className="brand-sub">{SITE_TAGLINE}</span>
            </span>
          </a>
          <nav className="nav" id="site-nav" aria-label="Main">
            <ul>
              {NAVIGATION.map((item) => (
                <li key={item.href}>
                  <a href={item.href} aria-current={item.section === section ? "page" : undefined}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <button className="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav">
            <Icon name="menu" className="ic i-open" />
            <Icon name="close" className="ic i-close" />
            <span className="menu-txt">Menu</span>
          </button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="wrap ft">
          <div>
            <p className="ft-disc">{FOOTER_NOTICE}</p>
            {contentAsOf ? <p>Content as of {formatCalendarDate(contentAsOf)}</p> : null}
          </div>
          <div>
            <ExternalLink href={ROUNDTABLE_DISCUSSION_URL}>Ask other volunteers on Groups.io</ExternalLink>
          </div>
        </div>
      </footer>
    </>
  );
}

export function Breadcrumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumbs">
      <ol className="crumbs">
        {trail.map((step) => (
          <li key={step.label} aria-current={step.href ? undefined : "page"}>
            {step.href ? <a href={step.href}>{step.label}</a> : step.label}
          </li>
        ))}
      </ol>
    </nav>
  );
}
