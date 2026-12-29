// Where a client can file for free. Every income level comes from the program's own page.
// GetYourRefund: https://www.getyourrefund.org (read December 25, 2026)
// SimpleFile: https://simplefile.getyourrefund.org (read December 25, 2026)

export interface FilingLimits {
  /** The IRS guide for VITA. Sites can set their own. */
  vita: number;
  irsFreeFile: number;
  getYourRefundAssist?: number;
  getYourRefundSelf?: number;
}

export interface FilingQuestions {
  income: number;
  outsideVolunteerScope: boolean;
  notRequiredToFile: boolean;
  home: "colorado" | "new-jersey" | "elsewhere";
}

export interface FilingOption {
  id: "vita" | "getyourrefund-assist" | "getyourrefund-self" | "irs-free-file" | "fillable-forms" | "simplefile" | "paid-or-clinic";
  name: string;
  detail: string;
  href?: string;
}

export const GETYOURREFUND_ASSIST_LIMIT = 69_000;
export const GETYOURREFUND_SELF_LIMIT = 89_000;

const dollars = (value: number) => `$${value.toLocaleString("en-US")}`;

export function freeFilingOptions(answers: FilingQuestions, limits: FilingLimits): FilingOption[] {
  if (answers.outsideVolunteerScope) {
    const outOfScopeOptions: FilingOption[] = [
      {
        id: "paid-or-clinic",
        name: "Refer to a paid preparer",
        detail:
          "Volunteers cannot prepare this return. For an IRS dispute, refer the client to a Low Income Taxpayer Clinic.",
        href: "https://www.irs.gov/advocate/low-income-taxpayer-clinics",
      },
    ];
    if (!Number.isFinite(answers.income) || answers.income <= 0 || answers.income <= limits.irsFreeFile) {
      outOfScopeOptions.push({
        id: "irs-free-file",
        name: "IRS Free File guided software",
        detail: `For AGI up to ${dollars(limits.irsFreeFile)}. Guided partners can often prepare returns outside VITA scope (such as rental income or Schedule C losses); each partner sets its own rules.`,
        href: "https://www.irs.gov/e-file-do-your-taxes-for-free",
      });
    }
    outOfScopeOptions.push({
      id: "fillable-forms",
      name: "Free File Fillable Forms",
      detail:
        "No income limit. Supports most federal forms without guidance (no state return). Can be used for returns outside VITA scope.",
      href: "https://www.irs.gov/e-file-do-your-taxes-for-free",
    });
    return outOfScopeOptions;
  }

  const options: FilingOption[] = [];
  const assistLimit = limits.getYourRefundAssist ?? GETYOURREFUND_ASSIST_LIMIT;
  const selfLimit = limits.getYourRefundSelf ?? GETYOURREFUND_SELF_LIMIT;

  if (answers.notRequiredToFile && answers.home !== "elsewhere") {
    options.push({
      id: "simplefile",
      name: "SimpleFile, for the state child credit only",
      detail:
        answers.home === "colorado"
          ? "For full-year Colorado residents with a child 16 or younger and income under $15,000, or $26,000 if married. It opens for part of the year."
          : "For full-year New Jersey residents with a child 5 or younger and income under $10,000, or $20,000 if married. It opens after the April deadline.",
      href: "https://simplefile.getyourrefund.org/",
    });
  }

  options.push(
    answers.income <= limits.vita
      ? {
          id: "vita",
          name: "VITA or TCE site",
          detail: "A certified volunteer prepares and e-files the return.",
          href: "https://freetaxassistance.for.irs.gov/s/sitelocator",
        }
      : {
          id: "vita",
          name: "VITA or TCE site, if the site agrees",
          detail: `Income is above the ${dollars(limits.vita)} the IRS gives as a guide. There is no program-wide limit, and sites also serve people with disabilities, people with limited English and people 60 or older. Ask the coordinator.`,
          href: "https://freetaxassistance.for.irs.gov/s/sitelocator",
        },
  );
  if (answers.income < assistLimit) {
    options.push({
      id: "getyourrefund-assist",
      name: "GetYourRefund, prepared online by a volunteer",
      detail: "Takes 2 to 3 weeks. It can also help with recent prior years. Verify current season income limit at getyourrefund.org.",
      href: "https://www.getyourrefund.org/",
    });
  }
  if (answers.income < selfLimit) {
    options.push({
      id: "getyourrefund-self",
      name: "GetYourRefund, done by the client with help",
      detail: "For the current tax year only. It supports Form 1040-NR. Verify current season income limit at getyourrefund.org.",
      href: "https://www.getyourrefund.org/",
    });
  }
  options.push(
    answers.income <= limits.irsFreeFile
      ? {
          id: "irs-free-file",
          name: "IRS Free File guided software",
          detail: "Opens in January. Each software partner adds its own rules.",
          href: "https://www.irs.gov/e-file-do-your-taxes-for-free",
        }
      : {
          id: "fillable-forms",
          name: "Free File Fillable Forms",
          detail: "No income limit. The client fills in the forms without guidance, and there is no state return.",
          href: "https://www.irs.gov/e-file-do-your-taxes-for-free",
        },
  );
  return options;
}
