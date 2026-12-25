export interface GuidePageMetadata {
  slug: string;
  title: string;
  summary: string;
}

export interface PageMetadata {
  title: string;
  description: string;
  noIndex: boolean;
}

export interface FormattedPageMetadata extends PageMetadata {
  title: string;
}

export const DEFAULT_SITE_TITLE = "Free Tax Prep Roundtable";

const pages: Record<string, PageMetadata> = {
  "/": {
    title: "Volunteer reference and learning",
    description:
      "Independent learning and reference resources for VITA and TCE volunteers. The Roundtable supports volunteers; it does not prepare taxpayer returns.",
    noIndex: false,
  },
  "/guides": {
    title: "Tax prep reference",
    description:
      "Return-preparation guides, tax-law rules, e-file troubleshooting, and IRS sources for VITA and TCE volunteers.",
    noIndex: false,
  },
  "/site-ops": {
    title: "Site operations",
    description:
      "Quality Site Requirements (QSR), SPEC grants, intake procedures, virtual site models, and coordinator references for VITA and TCE programs.",
    noIndex: false,
  },
  "/errata": {
    title: "Publication corrections | Tax prep reference",
    description:
      "Verified corrections to IRS volunteer publications, with source citations and tax-year context for VITA/TCE volunteers.",
    noIndex: false,
  },
  "/files": {
    title: "Forms and desk aids | Tax prep reference",
    description:
      "Official IRS forms, publications, and desk aids linked directly to their primary sources.",
    noIndex: false,
  },
  "/figures": {
    title: "Tax-year figures | Tax prep reference",
    description:
      "Compare published tax-year figures and review their source citations for VITA and TCE volunteer work.",
    noIndex: false,
  },
  "/reject-codes": {
    title: "E-file reject guidance | Tax prep reference",
    description:
      "Step-by-step fixes, TaxSlayer navigation paths, and IRS references for the most common VITA and TCE e-file reject codes.",
    noIndex: false,
  },
  "/prwora": {
    title: "PRWORA & Refundable Credits | Tax prep reference",
    description:
      "Zero-PII TY2026 eligibility check under Treasury Final Rule T.D. 10064 (91 FR 85190) for refundable tax credits, SSN vs. ITIN rules, and Schedule 3-A.",
    noIndex: false,
  },
  "/tools": {
    title: "Volunteer Calculators & VIN Check | Tax prep reference",
    description:
      "Zero-PII VITA and TCE calculators: NHTSA Vehicle VIN assembly check, Substantial Presence Test (1040 vs 1040-NR), and Schedule 1-A OBBBA deduction estimator.",
    noIndex: false,
  },
  "/training": {
    title: "Volunteer training",
    description:
      "Role-based VITA and TCE volunteer learning paths, universal requirements, and official IRS certification links.",
    noIndex: false,
  },
  "/assistant": {
    title: "Tax law assistant",
    description:
      "Ask a tax-preparation question and review the cited volunteer references and official IRS sources. Do not enter taxpayer details.",
    noIndex: true,
  },
  "/calendar": {
    title: "IRS dates and partner events",
    description:
      "Federal IRS tax-season dates and approved partner learning events. This calendar does not list site appointments or volunteer shifts.",
    noIndex: false,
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
    title: "Moderator sign-in",
    description: "Information for verified partner moderators and administrators.",
    noIndex: true,
  },
  "/sign-in": {
    title: "Sign in to your partner account",
    description: "Sign in to submit partner events or access moderator tools.",
    noIndex: true,
  },
  "/sign-up": {
    title: "Create a partner account",
    description: "Set up a partner account to submit learning events for review.",
    noIndex: true,
  },
  "/search": {
    title: "Search volunteer references",
    description: "Search published VITA/TCE volunteer guides and reference materials.",
    noIndex: true,
  },
};

export const PAGE_METADATA_PATHS = Object.freeze(Object.keys(pages));

export function resolvePageMetadata(
  pathname: string,
  guides: GuidePageMetadata[],
  siteTitle: string,
): PageMetadata {
  const printGuideMatch = pathname.match(/^\/guides\/([^/]+)\/print$/);
  if (printGuideMatch) {
    const guide = guides.find((item) => item.slug === printGuideMatch[1]);
    return {
      title: guide ? `Print: ${plainText(guide.title)}` : "Print guide",
      description: guide
        ? plainText(guide.summary)
        : "Printer-friendly version of a VITA/TCE volunteer guide.",
      noIndex: true,
    };
  }

  const guideMatch = pathname.match(/^\/guides\/([^/]+)$/);
  if (guideMatch) {
    const guide = guides.find((item) => item.slug === guideMatch[1]);
    return {
      title: guide ? plainText(guide.title) : "How-to guide",
      description: guide
        ? plainText(guide.summary)
        : "Practical VITA/TCE volunteer guidance with current IRS sources and scope notes.",
      noIndex: false,
    };
  }

  const page = pages[pathname];
  if (!page) {
    return {
      title: "Volunteer reference",
      description: "Independent, source-backed learning and reference resources for VITA/TCE volunteers.",
      noIndex: false,
    };
  }

  return pathname === "/" ? { ...page, title: siteTitle || page.title } : page;
}

export function formatPageTitle(pageTitle: string, siteTitle: string): string {
  if (!siteTitle || !pageTitle || pageTitle === siteTitle) return pageTitle || siteTitle;
  return `${pageTitle} | ${siteTitle}`;
}

export function getFormattedPageMetadata(
  pathname: string,
  guides: GuidePageMetadata[] = [],
  siteTitle = DEFAULT_SITE_TITLE,
): FormattedPageMetadata {
  const page = resolvePageMetadata(pathname, guides, siteTitle);
  return {
    ...page,
    title: formatPageTitle(page.title, siteTitle),
  };
}

export function updatePageMetadata(
  pathname: string,
  guides: GuidePageMetadata[],
  siteTitle: string,
): void {
  const page = getFormattedPageMetadata(pathname, guides, siteTitle);

  document.title = page.title;
  setMetaContent('meta[name="description"]', page.description);
  setMetaContent('meta[property="og:title"]', page.title);
  setMetaContent('meta[property="og:description"]', page.description);
  setMetaContent('meta[name="twitter:title"]', page.title);
  setMetaContent('meta[name="twitter:description"]', page.description);
  setMetaContent('meta[name="robots"]', page.noIndex ? "noindex, nofollow" : "index, follow");
}

function setMetaContent(selector: string, content: string): void {
  const element = document.querySelector<HTMLMetaElement>(selector);
  if (element) element.content = content;
}

export function plainText(text: string): string {
  const parts = text.replaceAll("`", "").split("[");
  for (let i = 1; i < parts.length; i += 1) {
    const mid = parts[i].indexOf("](");
    const end = mid > 0 ? parts[i].indexOf(")", mid + 2) : -1;
    parts[i] = end > mid + 2 ? parts[i].slice(0, mid) + parts[i].slice(end + 1) : `[${parts[i]}`;
  }
  return parts.join("");
}
