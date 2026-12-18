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
    title: "Home",
    description:
      "Independent learning and reference resources for VITA and TCE volunteers. The Roundtable supports volunteers; it does not prepare taxpayer returns.",
    noIndex: false,
  },
  "/guides": {
    title: "Tax Prep Reference",
    description:
      "Return-preparation guides, tax-law rules, e-file troubleshooting, and IRS sources for VITA and TCE volunteers.",
    noIndex: false,
  },
  "/site-ops": {
    title: "Site Operations",
    description:
      "Quality Site Requirements (QSR), SPEC grants, intake procedures, virtual site models, and coordinator references for VITA and TCE programs.",
    noIndex: false,
  },
  "/errata": {
    title: "Pub corrections | Tax Prep Reference",
    description:
      "Verified corrections to IRS volunteer publications, with source citations and tax-year context for VITA/TCE volunteers.",
    noIndex: false,
  },
  "/files": {
    title: "Forms & IRS pubs | Tax Prep Reference",
    description:
      "Official IRS forms, publications, and desk aids linked directly to their primary sources.",
    noIndex: false,
  },
  "/figures": {
    title: "Tax figures desk sheet | Tax Prep Reference",
    description:
      "Side-by-side 2026 and 2025 federal tax thresholds, deductions, and IRS authority citations for VITA and TCE volunteers.",
    noIndex: false,
  },
  "/reject-codes": {
    title: "E-file reject code lookup | Tax Prep Reference",
    description:
      "Step-by-step fixes, TaxSlayer navigation paths, and IRS references for the most common VITA and TCE e-file reject codes.",
    noIndex: false,
  },
  "/training": {
    title: "Learn & Certify",
    description:
      "Role-based VITA and TCE volunteer learning paths, universal requirements, and official IRS certification links.",
    noIndex: false,
  },
  "/assistant": {
    title: "Tax Law Assistant",
    description:
      "Streaming grounded tax-law assistant backed by VITA/TCE volunteer references and official IRS publications. Do not enter taxpayer details.",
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
      description: "Independent learning and reference resources for VITA/TCE volunteers.",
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

function plainText(text: string): string {
  const noTicks = text.replaceAll("`", "");
  let result = "";
  let i = 0;
  while (i < noTicks.length) {
    const openBracket = noTicks.indexOf("[", i);
    if (openBracket === -1) {
      result += noTicks.slice(i);
      break;
    }
    const mid = noTicks.indexOf("](", openBracket + 1);
    const closeParen = mid === -1 ? -1 : noTicks.indexOf(")", mid + 2);
    if (mid !== -1 && closeParen !== -1 && mid > openBracket + 1 && closeParen > mid + 2) {
      result += noTicks.slice(i, openBracket) + noTicks.slice(openBracket + 1, mid);
      i = closeParen + 1;
    } else {
      result += noTicks.slice(i, openBracket + 1);
      i = openBracket + 1;
    }
  }
  return result;
}
