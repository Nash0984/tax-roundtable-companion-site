// Settings that change once a year or less. Update CURRENT_TAX_YEAR each fall,
// when volunteers start preparing the next year's returns.

export const SITE_NAME = "Free Tax Prep Roundtable";
export const SITE_TAGLINE = "A volunteer guide for free tax preparation programs";
export const ROUNDTABLE_DISCUSSION_URL = "https://taxroundtable.groups.io/g/main";

export const CURRENT_TAX_YEAR = 2026;
export const TAX_YEAR_CHOICES = [CURRENT_TAX_YEAR, CURRENT_TAX_YEAR - 1] as const;

export const STARTER_SETS = ["New coordinator starter", "Virtual prep and portals", "Cert exam and guide updates", "State tax law"] as const;

// Names of the working sections, named for the volunteer job done there.
// Existing URL paths (/guides/, /errata/, /files/, /training/, /assistant/) stay intact so saved links keep working.
export const SECTION_NAMES = {
  training: "Learn & Certify",
  guides: "Tax Prep Reference",
  siteOps: "Site Operations",
  corrections: "Pub corrections",
  files: "Forms & IRS pubs",
  assistant: "Ask",
  calendar: "Calendar",
} as const;

// What readers see on each starter set button. The values in STARTER_SETS are stored in
// guide records and in addresses, so only these labels change.
export const STARTER_SET_LABELS: Record<(typeof STARTER_SETS)[number], string> = {
  "New coordinator starter": "I'm new to running a site",
  "Virtual prep and portals": "We prepare returns virtually",
  "Cert exam and guide updates": "I'm studying for the cert exam",
  "State tax law": "I have a state return question",
};

// What readers see for each file tag. The stored tag values stay as they are.
export const FILE_TAG_LABELS = { Evergreen: "Works every year", "Prior tax year": "Prior tax year", "Coordinator example": "Coordinator example" } as const;

export const VOLUNTEER_RESOURCE_NOTICE =
  "Free Tax Prep Roundtable is an independent learning and reference resource for VITA (Volunteer Income Tax Assistance) and TCE (Tax Counseling for the Elderly) volunteers. It supports volunteers; it does not prepare taxpayer returns and is not an official IRS website.";

export const FOOTER_NOTICE =
  "For VITA (Volunteer Income Tax Assistance) and TCE (Tax Counseling for the Elderly) volunteers. The Roundtable does not prepare taxpayer returns and is not an official IRS website.";
