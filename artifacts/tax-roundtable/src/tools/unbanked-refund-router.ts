/** Zero-account-number Form 8888 & Bank On refund router (Tool C10). */

export type AccountStatus = "checking-savings" | "prepaid-direct-deposit" | "none";
export type YesNo = "yes" | "no";

export interface UnbankedRefundInput {
  accountStatus: AccountStatus;
  splitRefund: YesNo;
  canOpenAccountBeforeFiling: YesNo;
}

export interface UnbankedRefundPlan {
  route: string;
  headline: string;
  steps: string[];
  warnings: string[];
}

export function routeUnbankedRefund(input: UnbankedRefundInput): UnbankedRefundPlan {
  const bondNote =
    "U.S. Series I savings bond purchases through Form 8888 ended on January 1, 2025. Form 8888 now splits refunds across checking, savings, or retirement accounts only.";

  if (input.accountStatus === "checking-savings") {
    if (input.splitRefund === "yes") {
      return {
        route: "form-8888-split",
        headline: "Direct deposit split using Form 8888 (up to 3 accounts)",
        steps: [
          "Prepare Form 8888 to split the refund across 2 or 3 U.S. checking, savings, or eligible IRA accounts in the taxpayer's own name (never enter account numbers in this tool).",
          "Double-check that the split dollar amounts add up exactly to the total refund on Form 1040.",
          "Remind the filer to keep the same accounts open until the IRS finishes sending all deposits.",
        ],
        warnings: [bondNote],
      };
    }
    return {
      route: "direct-deposit",
      headline: "Single direct deposit on Form 1040",
      steps: [
        "Have the filer confirm the routing and account numbers directly inside the tax software (check a voided check or bank app screen, never on paper handouts).",
        "Confirm the account is in the filer's own name (or spouse's name on a joint return).",
      ],
      warnings: [
        "If a bank rejects the deposit, the IRS sends a CP53E notice or a paper check.",
      ],
    };
  }

  if (input.accountStatus === "prepaid-direct-deposit") {
    return {
      route: "prepaid-check",
      headline: "Verify prepaid card direct deposit rules before filing",
      steps: [
        "Have the filer confirm in the card app or issuer website that the card accepts tax refund direct deposits and gives a routing and account number (not the 16-digit card number).",
        input.splitRefund === "yes"
          ? "If splitting the refund with Form 8888, confirm each destination account allows third-party ACH deposits in the filer's name."
          : "Verify any daily or balance load limits so the card does not reject a larger refund.",
        "If the card does not accept tax refunds, consider opening a Bank On certified account before filing.",
      ],
      warnings: [
        "Do not type routing or card numbers into this tool or onto a printed checklist.",
        ...(input.splitRefund === "yes" ? [bondNote] : []),
      ],
    };
  }

  if (input.canOpenAccountBeforeFiling === "yes") {
    return {
      route: "bank-on",
      headline: "Open a low-fee Bank On certified account before filing",
      steps: [
        "Help the filer look up a Bank On certified account (low or no monthly fee, no overdraft fees, accepts direct deposit).",
        "Wait until the account is active and the filer can read the routing and account numbers straight from the bank welcome screen or app into the tax software.",
        input.splitRefund === "yes"
          ? "Once open, use Form 8888 if splitting the refund across up to 3 accounts."
          : "Use standard direct deposit on Form 1040 for the fastest, safest refund.",
      ],
      warnings: [
        "Never write down account or routing numbers on site intake sheets.",
        ...(input.splitRefund === "yes" ? [bondNote] : []),
      ],
    };
  }

  return {
    route: "paper-check-exception",
    headline: "Use IRS paper check / CP53E bank-exception guidance",
    steps: [
      "Tell the filer to verify their current mailing address carefully because a paper check goes to the address on the return.",
      "If the return is filed without bank details and the IRS holds the refund with Notice CP53E, the filer can sign in to irs.gov/account to add a bank account or request the exception that allows a paper check.",
      "Remind the filer to avoid refund anticipation loans or high-fee check-cashing stores whenever possible; offer Bank On resources for next season.",
    ],
    warnings: [
      "Paper checks take longer and carry mail-theft or lost-check risk.",
      "Under 26 U.S.C. 6409, federal tax refunds do not count as income, and do not count as resources for 12 months, for federally funded programs such as SNAP, Medicaid, SSI, and TANF.",
    ],
  };
}
