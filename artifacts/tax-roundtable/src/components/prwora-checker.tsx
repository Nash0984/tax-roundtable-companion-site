import { useState } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

type FilingStatusOption = "single_hoh_qss" | "mfj" | "mfs";
type CitizenshipOption = "citizen_national" | "qualified_alien" | "other_status";

export function PrworaEligibilityChecker() {
  const [filingStatus, setFilingStatus] = useState<FilingStatusOption>("single_hoh_qss");
  const [taxpayerStatus, setTaxpayerStatus] = useState<CitizenshipOption>("citizen_national");
  const [spouseStatus, setSpouseStatus] = useState<CitizenshipOption>("other_status");

  const oneQualifyingSpouse =
    filingStatus === "mfj" &&
    (taxpayerStatus !== "other_status" || spouseStatus !== "other_status");

  const qualifiesForRefundedPortion =
    taxpayerStatus !== "other_status" || oneQualifyingSpouse;

  return (
    <section
      className="card prwora-checker"
      aria-labelledby="prwora-checker-heading"
      data-testid="section-prwora-checker"
    >
      <div className="prwora-checker-head">
        <div>
          <h2 id="prwora-checker-heading">
            TY2026 Refundable Credit Eligibility Check (PRWORA / T.D. 10064)
          </h2>
          <p className="hint">
            Zero-PII intake check based on Treasury Final Rule T.D. 10064 (91 FR 85190, effective
            February 22, 2027 for Tax Year 2026). Nothing entered here is saved or transmitted.
          </p>
        </div>
      </div>

      <div className="prwora-controls">
        <fieldset className="prwora-fieldset">
          <legend>1. Filing status on the return</legend>
          <div className="prwora-radio-row">
            <label className="prwora-radio">
              <input
                type="radio"
                name="prwora-filing-status"
                checked={filingStatus === "single_hoh_qss"}
                onChange={() => setFilingStatus("single_hoh_qss")}
              />
              <span>Single, Head of Household, or Qualifying Surviving Spouse</span>
            </label>
            <label className="prwora-radio">
              <input
                type="radio"
                name="prwora-filing-status"
                checked={filingStatus === "mfj"}
                onChange={() => setFilingStatus("mfj")}
              />
              <span>Married Filing Jointly (MFJ)</span>
            </label>
            <label className="prwora-radio">
              <input
                type="radio"
                name="prwora-filing-status"
                checked={filingStatus === "mfs"}
                onChange={() => setFilingStatus("mfs")}
              />
              <span>Married Filing Separately (MFS)</span>
            </label>
          </div>
        </fieldset>

        <fieldset className="prwora-fieldset">
          <legend>
            2. {filingStatus === "mfj" ? "Primary taxpayer status on filing date" : "Taxpayer status on filing date"}
          </legend>
          <div className="prwora-radio-row">
            <label className="prwora-radio">
              <input
                type="radio"
                name="prwora-taxpayer-status"
                checked={taxpayerStatus === "citizen_national"}
                onChange={() => setTaxpayerStatus("citizen_national")}
              />
              <span>U.S. citizen or U.S. national</span>
            </label>
            <label className="prwora-radio">
              <input
                type="radio"
                name="prwora-taxpayer-status"
                checked={taxpayerStatus === "qualified_alien"}
                onChange={() => setTaxpayerStatus("qualified_alien")}
              />
              <span>
                Qualified alien under 8 U.S.C. § 1641 (LPR, refugee/asylee, or § 1641(c) abuse survivor)
              </span>
            </label>
            <label className="prwora-radio">
              <input
                type="radio"
                name="prwora-taxpayer-status"
                checked={taxpayerStatus === "other_status"}
                onChange={() => setTaxpayerStatus("other_status")}
              />
              <span>ITIN filer or non-qualified work-authorized status (e.g., DACA, TPS, pending asylum)</span>
            </label>
          </div>
        </fieldset>

        {filingStatus === "mfj" && (
          <fieldset className="prwora-fieldset">
            <legend>3. Spouse status on filing date (joint return)</legend>
            <div className="prwora-radio-row">
              <label className="prwora-radio">
                <input
                  type="radio"
                  name="prwora-spouse-status"
                  checked={spouseStatus === "citizen_national"}
                  onChange={() => setSpouseStatus("citizen_national")}
                />
                <span>U.S. citizen or U.S. national</span>
              </label>
              <label className="prwora-radio">
                <input
                  type="radio"
                  name="prwora-spouse-status"
                  checked={spouseStatus === "qualified_alien"}
                  onChange={() => setSpouseStatus("qualified_alien")}
                />
                <span>Qualified alien under 8 U.S.C. § 1641</span>
              </label>
              <label className="prwora-radio">
                <input
                  type="radio"
                  name="prwora-spouse-status"
                  checked={spouseStatus === "other_status"}
                  onChange={() => setSpouseStatus("other_status")}
                />
                <span>ITIN filer or non-qualified status</span>
              </label>
            </div>
          </fieldset>
        )}
      </div>

      <div
        className={`prwora-result ${qualifiesForRefundedPortion ? "is-eligible" : "is-restricted"}`}
        role="status"
        aria-live="polite"
      >
        <div className="prwora-result-title">
          {qualifiesForRefundedPortion ? (
            <CheckCircle2 size={20} aria-hidden="true" />
          ) : (
            <AlertCircle size={20} aria-hidden="true" />
          )}
          <strong>
            {qualifiesForRefundedPortion
              ? "Meets T.D. 10064 status requirement for the refunded portion"
              : "Restricted from the refunded portion under T.D. 10064"}
          </strong>
        </div>

        {qualifiesForRefundedPortion ? (
          <p>
            {oneQualifyingSpouse && taxpayerStatus === "other_status"
              ? "On a Married Filing Jointly return, only one spouse needs to be a U.S. citizen, U.S. national, or qualified alien on the filing date. "
              : ""}
            Assuming all underlying tax credit rules and SSN/TIN rules are met, the taxpayer can
            self-certify under penalty of perjury on <strong>Schedule 3-A (Form 1040)</strong> to
            claim the refunded portion of the Child Tax Credit (CTC/ACTC), Earned Income Tax Credit
            (EITC), American Opportunity Tax Credit (AOTC), and Adoption Tax Credit.
          </p>
        ) : (
          <p>
            Under T.D. 10064, the <strong>refunded portion</strong> (the amount exceeding income tax
            liability) of the CTC/ACTC, EITC, AOTC, and Adoption Tax Credit is restricted unless the
            filer (or one spouse on a joint return) is a U.S. citizen, U.S. national, or qualified
            alien on the filing date.{" "}
            <strong>Nonrefundable portions</strong> that offset tax liability remain unaffected if
            existing IRC SSN/TIN requirements are met, and the filer can opt out of the refunded
            portion on Schedule 3-A.
          </p>
        )}

        <ul className="prwora-notes">
          <li>
            <Info size={15} aria-hidden="true" />
            <span>
              <strong>Credits excluded from T.D. 10064:</strong> The Premium Tax Credit (Form 8962,
              IRC § 36B) and 530A childhood accounts (IRC § 6434) are not restricted by this rule.
            </span>
          </li>
          <li>
            <Info size={15} aria-hidden="true" />
            <span>
              <strong>SNAP &amp; Medicaid unchanged (26 U.S.C. § 6409):</strong> Federal tax refunds
              remain excluded from income for federal needs-based benefit eligibility.
            </span>
          </li>
          <li>
            <Info size={15} aria-hidden="true" />
            <span>
              <strong>Volunteer boundary &amp; 2027 Form W-4:</strong> VITA/TCE volunteers do not
              adjudicate immigration status or give legal advice—refer complex status questions to
              qualified legal aid or an LITC. Also remind workers uncertain about PRWORA eligibility
              to review 2027 Form W-4 Step 3 withholding to avoid a balance due.
            </span>
          </li>
        </ul>
      </div>
    </section>
  );
}
