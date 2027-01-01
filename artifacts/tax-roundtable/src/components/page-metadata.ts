export interface GuidePageMetadata {
  slug: string;
  title: string;
  summary: string;
}

export interface HandoutPageMetadata {
  id: string;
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

export const DEFAULT_SITE_TITLE = "Free Tax Prep Navigator";
export const CANONICAL_ORIGIN = "https://free-tax-prep-navigator.cloud.run";

export function canonicalUrlForPath(pathname: string, origin = CANONICAL_ORIGIN): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const raw = pathname.trim().split("?")[0]?.split("#")[0] ?? "/";
  const trimmed = raw.replace(/^\/+|\/+$/g, "");
  return trimmed ? `${cleanOrigin}/${trimmed}/` : `${cleanOrigin}/`;
}

const pages: Record<string, PageMetadata> = {
  "/": {
    title: "Volunteer reference and learning",
    description:
      "Independent learning and reference resources for VITA and TCE volunteers. Free Tax Prep Navigator supports volunteers; it does not prepare taxpayer returns.",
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
      "Checked corrections to IRS volunteer publications, with source links and tax-year notes.",
    noIndex: false,
  },
  "/files": {
    title: "Forms and checklists | Tax prep reference",
    description:
      "Official IRS forms, publications, and volunteer checklists linked to their primary sources.",
    noIndex: false,
  },
  "/handouts": {
    title: "Printable handouts | Tax prep reference",
    description:
      "One-page handouts for VITA and TCE clients: owing tax, checking a W-2, benefits and refunds, and a contact letter.",
    noIndex: false,
  },
  "/figures": {
    title: "Tax numbers | Tax prep reference",
    description:
      "Compare IRS tax-year numbers, credit limits, and deduction amounts with source links.",
    noIndex: false,
  },
  "/letters-and-rejects": {
    title: "IRS letters and e-file rejects | Tax prep reference",
    description:
      "Look up an IRS letter number or an e-file reject code. See what it means, the deadline and what to do, and print a sheet for the client.",
    noIndex: false,
  },
  "/prwora": {
    title: "Refundable credits check | Tax prep reference",
    description:
      "See who can claim the Child Tax Credit, EITC, education credits and Adoption Credit, and who can be paid the refunded part, by SSN and immigration status.",
    noIndex: false,
  },
  "/law-watch": {
    title: "2027 Law Changes, Benefits & Rule Watch",
    description:
      "Start dates for H.R. 11373, 12-month federal refund protection (26 U.S.C. 6409), TAS and LITC referral triggers, and pending 2027 court cases.",
    noIndex: false,
  },
  "/tools": {
    title: "Calculators and checks | Tax prep reference",
    description:
      "Quick checks for a tax site: dependents, 1099-R pension tax-free part, tipped jobs (TTOC), can we prepare this return, tips and overtime deductions, where a car was built, old refund deadlines and more.",
    noIndex: false,
  },
  "/taxpayer-resources": {
    title: "LITC & TAS referrals | Tax prep reference",
    description:
      "Low Income Taxpayer Clinic (LITC) and Taxpayer Advocate Service (TAS) referral guide: Offset Bypass Refund, Currently Not Collectible, Offer in Compromise, and 6-year compliance.",
    noIndex: false,
  },
  "/mobile": {
    title: "Mobile and Android companion app",
    description:
      "Install Free Tax Prep Navigator on Android or iOS for offline-cached tax figures, IRS letters and e-file reject lookup, and the cited Tax law assistant.",
    noIndex: false,
  },
  "/privacy": {
    title: "Privacy",
    description: "What this site saves, what it sends, and who gets it. It has no place for client information.",
    noIndex: false,
  },
  "/accessibility": {
    title: "Accessibility",
    description: "How this site was checked for accessibility, known problems, and how to report one.",
    noIndex: false,
  },
  "/training": {
    title: "Volunteer training",
    description:
      "Step-by-step VITA and TCE training by volunteer role, required certifications, and IRS Link & Learn links.",
    noIndex: false,
  },
  "/assistant": {
    title: "Tax law assistant",
    description:
      "Ask a tax-prep question and get answers backed by IRS sources and volunteer guides. Never enter taxpayer details.",
    noIndex: true,
  },
  "/calendar": {
    title: "IRS dates and training events",
    description:
      "National IRS filing dates and partner training sessions. Does not list local site appointments or volunteer shifts.",
    noIndex: false,
  },
  "/calendar/submit": {
    title: "Submit a training event",
    description:
      "Verified partners can submit training sessions for moderator review.",
    noIndex: true,
  },
  "/admin": {
    title: "Moderator desk",
    description: "Restricted tools for reviewing Navigator reference content and partner events.",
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
  handouts: HandoutPageMetadata[] = [],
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

  const handoutMatch = pathname.match(/^\/handouts\/([^/]+)$/);
  if (handoutMatch) {
    const handoutId = handoutMatch[1];
    const handout = handouts.find((item) => item.id === handoutId);
    if (handout) {
      return {
        ...pages["/handouts"],
        title: plainText(handout.title),
        description: plainText(handout.summary) || pages["/handouts"].description,
      };
    }
    return { ...pages["/handouts"], title: `Handout: ${handoutId.replaceAll("-", " ")}` };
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
  handouts: HandoutPageMetadata[] = [],
): FormattedPageMetadata {
  const page = resolvePageMetadata(pathname, guides, siteTitle, handouts);
  return {
    ...page,
    title: formatPageTitle(page.title, siteTitle),
  };
}

export function updatePageMetadata(
  pathname: string,
  guides: GuidePageMetadata[],
  siteTitle: string,
  handouts: HandoutPageMetadata[] = [],
): void {
  const page = getFormattedPageMetadata(pathname, guides, siteTitle, handouts);
  const canonicalUrl = canonicalUrlForPath(pathname);

  document.title = page.title;
  setMetaContent('meta[name="description"]', page.description);
  setMetaContent('meta[property="og:title"]', page.title);
  setMetaContent('meta[property="og:description"]', page.description);
  setMetaContent('meta[property="og:url"]', canonicalUrl);
  setMetaContent('meta[name="twitter:title"]', page.title);
  setMetaContent('meta[name="twitter:description"]', page.description);
  setMetaContent('meta[name="robots"]', page.noIndex ? "noindex, nofollow" : "index, follow");
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonical) canonical.href = canonicalUrl;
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
