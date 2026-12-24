import { useState } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

type FilingStatusOption = "single_hoh_qss" | "mfj" | "mfs";
type TinOption = "work_ssn" | "itin";
type CitizenshipOption = "citizen_national" | "qualified_alien" | "other_status";

export function PrworaEligibilityChecker() {
  const [filingStatus, setFilingStatus] = useState<FilingStatusOption>("single_hoh_qss");
  const [tinStatus, setTinStatus] = useState<TinOption>("work_ssn");
  const [taxpayerStatus, setTaxpayerStatus] = useState<CitizenshipOption>("citizen_national");
  const [spouseStatus, setSpouseStatus] = useState<CitizenshipOption>("other_status");

  const oneQualifyingSpouse =
    filingStatus === "mfj" &&
    (taxpayerStatus !== "other_status" || spouseStatus !== "other_status");

  const meetsPrworaStatus = taxpayerStatus !== "other_status" || oneQualifyingSpouse;
  const hasWorkSsn = tinStatus === "work_ssn";
  const qualifiesForRefundedPortion = hasWorkSsn && meetsPrworaStatus;

  const creditRows = [
    {
      credit: "Earned Income Tax Credit (EITC, IRC § 32)",
      nonrefundable: hasWorkSsn && filingStatus !== "mfs" ? "Allowed (offsets tax)" : hasWorkSsn ? "Usually disallowed (MFS rules)" : "Not eligible without work-valid SSN",
      refunded:
        !hasWorkSsn
          ? "Not eligible without work-valid SSN"
          : filingStatus === "mfs"
            ? "Usually disallowed (MFS rules)"
            : meetsPrworaStatus
              ? "Eligible (self-certify on Schedule 3-A)"
              : "Restricted by T.D. 10064 (PRWORA)",
    },
    {
      credit: "Child Tax Credit / ACTC (IRC § 24)",
      nonrefundable: hasWorkSsn
        ? "Allowed if qualifying child also has work-valid SSN"
        : "Not eligible without work-valid SSN (check ODC below)",
      refunded:
        !hasWorkSsn
          ? "Not eligible without work-valid SSN"
          : meetsPrworaStatus
            ? "Eligible if child has work-valid SSN (Schedule 3-A)"
            : "Restricted by T.D. 10064 (PRWORA)",
    },
    {
      credit: "Credit for Other Dependents (ODC, $500)",
      nonrefundable: "Nonrefundable only — not restricted by T.D. 10064 (available with ITIN if dependent rules met)",
      refunded: "N/A (nonrefundable credit only)",
    },
    {
      credit: "American Opportunity Tax Credit (AOTC, IRC § 25A)",
      nonrefundable: hasWorkSsn && filingStatus !== "mfs" ? "Allowed (nonrefundable portion)" : !hasWorkSsn ? "Requires SSN/ITIN by due date; P.L. 119-21 SSN rules apply" : "Disallowed on MFS",
      refunded:
        !hasWorkSsn
          ? "Restricted (SSN rules apply)"
          : filingStatus === "mfs"
            ? "Disallowed on MFS"
            : meetsPrworaStatus
              ? "Eligible up to 40% refundable (Schedule 3-A)"
              : "Restricted by T.D. 10064 (PRWORA)",
    },
    {
      credit: "Adoption Tax Credit (IRC § 23)",
      nonrefundable: filingStatus === "mfs" ? "Usually disallowed on MFS" : "Allowed (offsets tax)",
      refunded:
        filingStatus === "mfs"
          ? "Usually disallowed on MFS"
          : meetsPrworaStatus
            ? "Eligible (self-certify on Schedule 3-A)"
            : "Restricted by T.D. 10064 (PRWORA)",
    },
    {
      credit: "Premium Tax Credit (Form 8962, IRC § 36B)",
      nonrefundable: "Excluded from T.D. 10064 (lawfully present rules apply)",
      refunded: "Excluded from T.D. 10064 (not restricted by PRWORA)",
    },
    {
      credit: "530A Childhood Accounts (IRC § 6434)",
      nonrefundable: "Excluded from T.D. 10064",
      refunded: "Excluded from T.D. 10064 (child must have work-valid SSN)",
    },
  ];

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
            Zero-PII intake check combining Public Law 119-21 SSN rules and Treasury Final Rule
            T.D. 10064 (91 FR 85190, effective February 22, 2027 for Tax Year 2026). Nothing
            entered here is saved or transmitted.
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
            2. Taxpayer ID on the return (issued on or before due date, including extensions)
          </legend>
          <div className="prwora-radio-row">
            <label className="prwora-radio">
              <input
                type="radio"
                name="prwora-tin-status"
                checked={tinStatus === "work_ssn"}
                onChange={() => setTinStatus("work_ssn")}
              />
              <span>
                Work-valid Social Security Number (at least one spouse on a joint return)
              </span>
            </label>
            <label className="prwora-radio">
              <input
                type="radio"
                name="prwora-tin-status"
                checked={tinStatus === "itin"}
                onChange={() => setTinStatus("itin")}
              />
              <span>ITIN only (no filer has a work-valid SSN)</span>
            </label>
          </div>
        </fieldset>

        <fieldset className="prwora-fieldset">
          <legend>
            3.{" "}
            {filingStatus === "mfj"
              ? "Primary taxpayer status on filing date"
              : "Taxpayer status on filing date"}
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
                Qualified alien under 8 U.S.C. § 1641 (LPR, refugee/asylee, or § 1641(c) abuse
                survivor)
              </span>
            </label>
            <label className="prwora-radio">
              <input
                type="radio"
                name="prwora-taxpayer-status"
                checked={taxpayerStatus === "other_status"}
                onChange={() => setTaxpayerStatus("other_status")}
              />
              <span>
                ITIN filer or non-qualified work-authorized status (e.g., DACA, TPS, pending asylum)
              </span>
            </label>
          </div>
        </fieldset>

        {filingStatus === "mfj" && (
          <fieldset className="prwora-fieldset">
            <legend>4. Spouse status on filing date (joint return)</legend>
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
            {!hasWorkSsn
              ? "Restricted by SSN rules (and T.D. 10064 if claiming refunded portions)"
              : qualifiesForRefundedPortion
                ? "Meets SSN and T.D. 10064 status requirements for the refunded portion"
                : "Has work-valid SSN, but restricted from the refunded portion under T.D. 10064"}
          </strong>
        </div>

        {qualifiesForRefundedPortion ? (
          <p>
            {oneQualifyingSpouse && taxpayerStatus === "other_status"
              ? "On a Married Filing Jointly return, only one spouse needs to be a U.S. citizen, U.S. national, or qualified alien on the filing date. "
              : ""}
            Assuming dependent SSNs and income rules are met, the taxpayer can self-certify under
            penalty of perjury on <strong>Schedule 3-A (Form 1040)</strong> to claim the refunded
            portion of affected credits.
          </p>
        ) : (
          <p>
            Under T.D. 10064, the <strong>refunded portion</strong> (aggregate affected credits
            exceeding income tax liability) is restricted unless the filer (or one spouse on a joint
            return) is a U.S. citizen, U.S. national, or qualified alien on the filing date.{" "}
            <strong>Nonrefundable portions</strong> that offset tax liability remain unaffected
            where IRC SSN/TIN requirements are met, and the filer can opt out of the refunded
            portion on Schedule 3-A.
          </p>
        )}

        <div className="prwora-table-wrap">
          <table className="prwora-table">
            <thead>
              <tr>
                <th>Credit</th>
                <th>Nonrefundable portion (offsets tax)</th>
                <th>Refunded portion (exceeds tax)</th>
              </tr>
            </thead>
            <tbody>
              {creditRows.map((row) => (
                <tr key={row.credit}>
                  <td>
                    <strong>{row.credit}</strong>
                  </td>
                  <td>{row.nonrefundable}</td>
                  <td>{row.refunded}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="prwora-notes">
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
              <strong>2027 Form W-4 Step 3 caution:</strong> Workers uncertain about PRWORA
              eligibility on their eventual filing date should avoid over-claiming refundable credits
              on 2027 Form W-4 Step 3 to prevent underwithholding.
            </span>
          </li>
          <li>
            <Info size={15} aria-hidden="true" />
            <span>
              <strong>Volunteer boundary &amp; litigation status:</strong> VITA/TCE volunteers do
              not adjudicate immigration status or give legal advice—refer complex status questions
              to qualified legal aid or an LITC. Federal litigation challenging T.D. 10064 (
              <em>1:26-cv-04508</em>, D.D.C., filed Dec. 22, 2026) is pending with no stay or
              injunction entered as of Dec. 24, 2026.
            </span>
          </li>
        </ul>
      </div>
    </section>
  );
}
