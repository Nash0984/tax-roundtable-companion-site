import { loadSamplePublicSiteContent } from "@/site-content/sample-site-content";

export const CONTENT = loadSamplePublicSiteContent();
export const PUBLISHED = CONTENT.guides.filter((guide) => guide.status === "published");
export const TOPICS = [
  { id: "tax-law-and-forms", name: "Rules, credits and forms", description: "Filing status, dependents, credits and the forms that report them." },
  { id: "training-cert-and-errata", name: "Training and certification", description: "Link & Learn, certification tests and errors in IRS training pubs." },
  { id: "software-and-efile", name: "Software and e-file rejects", description: "TaxSlayer screens, e-file acknowledgments and reject codes." },
  { id: "notices-transcripts-and-litc", name: "IRS letters, transcripts and LITC referrals", description: "IRS letters, account transcripts and referrals to a Low Income Taxpayer Clinic." },
  { id: "itin-caa-and-immigrant-support", name: "ITINs and immigrant clients", description: "Form W-7 for an ITIN, CAA work and credits by immigration status." },
  { id: "virtual-diy-and-scope", name: "Scope, virtual and drop-off returns", description: "Virtual and drop-off returns, self-prep sites and which returns volunteers can prepare." },
  { id: "grants-compliance-and-spec", name: "Grants, quality reviews and SPEC", description: "Grant reporting, quality reviews and work with SPEC." },
  { id: "site-ops-events-and-admin", name: "Running your site", description: "Intake, scheduling, staffing and site events." },
];
export const STARTERS = ["New coordinator starter", "Virtual prep and portals", "Cert exam and guide updates", "State tax law"];
export const STARTER_LABELS: Record<string, string> = {
  "New coordinator starter": "I'm new to running a site",
  "Virtual prep and portals": "We prepare returns virtually",
  "Cert exam and guide updates": "I'm studying for the cert exam",
  "State tax law": "I have a state return question",
};
export const FILE_TAGS = ["Current tax year", "Evergreen", "Prior tax year", "Coordinator example"];
export const plain = (text: string) => text.replace(/`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
export const date = (iso: string) => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";
export const topicName = (id: string) => TOPICS.find((topic) => topic.id === id)?.name ?? id;
export const textMatch = (text: string, query: string) => {
  const terms = query.toLowerCase().replace(/["'‘’“”]/g, "").split(/[\s,]+/).filter(Boolean);
  return terms.length > 0 && terms.every((term) => text.toLowerCase().includes(term));
};
