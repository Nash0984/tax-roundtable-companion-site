// Settings that change once a year or less. Update CURRENT_TAX_YEAR each fall,
// when volunteers start preparing the next year's returns.

export const SITE_NAME = "Free Tax Prep Roundtable";
export const SITE_TAGLINE = "For VITA and TCE volunteers";
export const ROUNDTABLE_DISCUSSION_URL = "https://taxroundtable.groups.io/g/main";

export const CURRENT_TAX_YEAR = 2026;
export const TAX_YEAR_CHOICES = [CURRENT_TAX_YEAR, CURRENT_TAX_YEAR - 1] as const;

export const STARTER_SETS = ["New coordinator starter", "Virtual prep and portals", "Cert exam and guide updates", "State tax law"] as const;

// Names of the three working sections, named for the job a volunteer is doing there.
// The address paths (/guides/, /errata/, /files/) stay the same, so saved links keep working.
export const SECTION_NAMES = { guides: "How-to guides", corrections: "Pub corrections", files: "Forms & desk aids", assistant: "Ask the guides" } as const;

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
  "A volunteer resource for VITA (Volunteer Income Tax Assistance), TCE (Tax Counseling for the Elderly) and LITC (Low Income Taxpayer Clinic) programs. This is not an official IRS website.";

export const FOOTER_NOTICE = "Written for VITA, TCE and LITC volunteers. This is not an official IRS website.";
