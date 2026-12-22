// The 8 topic areas. The ids never change. Names and descriptions are what members see.
// Each area has a fixed list of sub-tags. The topic reader may only count these sub-tags,
// so nothing written in a message can end up stored as a tag.

export const TOPIC_AREA_IDS = [
  "tax-law-and-forms",
  "training-cert-and-errata",
  "software-and-efile",
  "notices-transcripts-and-litc",
  "itin-caa-and-immigrant-support",
  "virtual-diy-and-scope",
  "grants-compliance-and-spec",
  "site-ops-events-and-admin",
] as const;

export type TopicAreaId = (typeof TOPIC_AREA_IDS)[number];

export type TopicIconName = "document" | "graduation-cap" | "monitor" | "mail" | "id-card" | "video" | "clipboard" | "calendar";

export interface TopicArea {
  id: TopicAreaId;
  name: string;
  description: string;
  icon: TopicIconName;
  subTags: readonly string[];
}

export const TOPIC_AREAS: readonly TopicArea[] = [
  {
    id: "tax-law-and-forms",
    name: "Rules, credits and forms",
    description: "Filing status, dependents, credits and the forms that report them.",
    icon: "document",
    subTags: ["dependents", "filing-status", "earned-income-credit", "child-tax-credit", "education-credits", "premium-tax-credit", "retirement-income", "self-employment", "unemployment", "deductions", "state-returns"],
  },
  {
    id: "training-cert-and-errata",
    name: "Training and certification",
    description: "Link & Learn, certification tests and errors in IRS training publications.",
    icon: "graduation-cap",
    subTags: ["link-and-learn", "certification-test", "practice-lab", "publication-errors", "training-schedules"],
  },
  {
    id: "software-and-efile",
    name: "Software and e-file rejects",
    description: "TaxSlayer screens, e-file acknowledgments and reject codes.",
    icon: "monitor",
    subTags: ["taxslayer", "rejects", "acknowledgments", "prior-year-returns", "signatures", "bank-products"],
  },
  {
    id: "notices-transcripts-and-litc",
    name: "IRS letters, transcripts and LITC referrals",
    description: "IRS letters, account transcripts and referrals to a Low Income Taxpayer Clinic (LITC).",
    icon: "mail",
    subTags: ["irs-notices", "transcripts", "identity-verification", "ip-pin", "amended-returns", "litc-referrals"],
  },
  {
    id: "itin-caa-and-immigrant-support",
    name: "ITINs and immigrant clients",
    description: "Form W-7 for an ITIN (Individual Taxpayer Identification Number), Certifying Acceptance Agent (CAA) work and credits by immigration status.",
    icon: "id-card",
    subTags: ["w-7-itin", "caa-work", "credits-by-status", "identity-documents"],
  },
  {
    id: "virtual-diy-and-scope",
    name: "Scope, virtual and drop-off returns",
    description: "Virtual and drop-off returns, self-prep sites and which returns volunteers can prepare.",
    icon: "video",
    subTags: ["virtual-prep", "drop-off", "self-prep", "scope", "client-portals"],
  },
  {
    id: "grants-compliance-and-spec",
    name: "Grants, quality reviews and SPEC",
    description: "Grant reporting, quality reviews and work with SPEC (Stakeholder Partnerships, Education and Communication).",
    icon: "clipboard",
    subTags: ["grant-reporting", "quality-reviews", "site-reviews", "spec-relations", "volunteer-agreements"],
  },
  {
    id: "site-ops-events-and-admin",
    name: "Running your site",
    description: "Intake, scheduling, staffing and site events.",
    icon: "calendar",
    subTags: ["intake", "scheduling", "staffing", "events", "supplies", "data-security"],
  },
];

export function isTopicAreaId(value: unknown): value is TopicAreaId {
  return typeof value === "string" && (TOPIC_AREA_IDS as readonly string[]).includes(value);
}

export function getTopicArea(id: TopicAreaId): TopicArea {
  const area = TOPIC_AREAS.find((topic) => topic.id === id);
  if (!area) throw new Error(`Unknown topic area: ${id}`);
  return area;
}
