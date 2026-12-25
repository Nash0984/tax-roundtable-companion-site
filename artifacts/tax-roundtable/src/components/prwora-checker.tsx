import { useState } from "react";
import { AlertCircle, Check, CheckCircle2, ChevronDown, Copy, FileBadge2, Info, RotateCcw } from "lucide-react";

type FilingStatusOption = "single_hoh_qss" | "mfj" | "mfs";
type TinOption = "work_ssn" | "itin";
type CitizenshipOption = "citizen_national" | "qualified_alien" | "other_status";

type PillTone = "ok" | "warn" | "no" | "neutral";

interface CreditMatrixRow {
  credit: string;
  code: string;
  nonrefundableLabel: string;
  nonrefundableTone: PillTone;
  nonrefundableNote?: string;
  refundedLabel: string;
  refundedTone: PillTone;
  refundedNote?: string;
}

const DOC_PRESETS: Array<{
  code: string;
  label: string;
  mapsTo: CitizenshipOption;
  summary: string;
}> = [
  {
    code: "IR1 / CR6 / LPR",
    label: "Green Card (I-551)",
    mapsTo: "qualified_alien",
    summary: "Lawful permanent resident — Qualified alien under 8 U.S.C. § 1641.",
  },
  {
    code: "A03 / A05 / RE / AS",
    label: "Refugee / Asylee",
    mapsTo: "qualified_alien",
    summary: "Refugee or asylee — Qualified alien under 8 U.S.C. § 1641.",
  },
  {
    code: "C08",
    label: "Pending Asylum (I-766)",
    mapsTo: "other_status",
    summary: "Work-authorized, but not a qualified alien under 8 U.S.C. § 1641.",
  },
  {
    code: "C33",
    label: "DACA (I-766)",
    mapsTo: "other_status",
    summary: "Work-authorized, but not a qualified alien under 8 U.S.C. § 1641.",
  },
  {
    code: "A12 / C19",
    label: "TPS (I-766)",
    mapsTo: "other_status",
    summary: "Temporary Protected Status — not a qualified alien under 8 U.S.C. § 1641.",
  },
];

export function PrworaEligibilityChecker({ embedded = false }: { embedded?: boolean }) {
  const [filingStatus, setFilingStatus] = useState<FilingStatusOption>("single_hoh_qss");
  const [tinStatus, setTinStatus] = useState<TinOption>("work_ssn");
  const [taxpayerStatus, setTaxpayerStatus] = useState<CitizenshipOption>("citizen_national");
  const [spouseStatus, setSpouseStatus] = useState<CitizenshipOption>("other_status");
  const [selectedDocCode, setSelectedDocCode] = useState<string | null>(null);
  const [showDocLookup, setShowDocLookup] = useState(false);
  const [copied, setCopied] = useState(false);

  function resetChecker() {
    setFilingStatus("single_hoh_qss");
    setTinStatus("work_ssn");
    setTaxpayerStatus("citizen_national");
    setSpouseStatus("other_status");
    setSelectedDocCode(null);
    setShowDocLookup(false);
    setCopied(false);
  }

  const oneQualifyingSpouse =
    filingStatus === "mfj" &&
    (taxpayerStatus !== "other_status" || spouseStatus !== "other_status");

  const meetsPrworaStatus = taxpayerStatus !== "other_status" || oneQualifyingSpouse;
  const hasWorkSsn = tinStatus === "work_ssn";
  const qualifiesForRefundedPortion = hasWorkSsn && meetsPrworaStatus;

  const creditRows: CreditMatrixRow[] = [
    {
      credit: "EITC",
      code: "IRC § 32",
      nonrefundableLabel: !hasWorkSsn ? "No SSN" : filingStatus === "mfs" ? "MFS barred" : "Allowed",
      nonrefundableTone: !hasWorkSsn ? "no" : filingStatus === "mfs" ? "warn" : "ok",
      refundedLabel: !hasWorkSsn
        ? "No SSN"
        : filingStatus === "mfs"
          ? "MFS barred"
          : meetsPrworaStatus
            ? "Eligible"
            : "Restricted",
      refundedTone: !hasWorkSsn ? "no" : filingStatus === "mfs" ? "warn" : meetsPrworaStatus ? "ok" : "warn",
      refundedNote: !hasWorkSsn || filingStatus === "mfs" ? undefined : meetsPrworaStatus ? "Schedule 3-A" : "T.D. 10064",
    },
    {
      credit: "Child Tax Credit / ACTC",
      code: "IRC § 24",
      nonrefundableLabel: hasWorkSsn ? "Allowed" : "No SSN",
      nonrefundableTone: hasWorkSsn ? "ok" : "no",
      nonrefundableNote: hasWorkSsn ? "Child needs work SSN" : "Check ODC below",
      refundedLabel: !hasWorkSsn ? "No SSN" : meetsPrworaStatus ? "Eligible" : "Restricted",
      refundedTone: !hasWorkSsn ? "no" : meetsPrworaStatus ? "ok" : "warn",
      refundedNote: !hasWorkSsn ? undefined : meetsPrworaStatus ? "Child SSN + Sch. 3-A" : "T.D. 10064",
    },
    {
      credit: "Other Dependents (ODC)",
      code: "$500 max",
      nonrefundableLabel: "Allowed",
      nonrefundableTone: "ok",
      nonrefundableNote: "ITIN ok; not in T.D. 10064",
      refundedLabel: "N/A",
      refundedTone: "neutral",
      refundedNote: "Nonrefundable only",
    },
    {
      credit: "American Opportunity (AOTC)",
      code: "IRC § 25A",
      nonrefundableLabel: !hasWorkSsn ? "P.L. 119-21" : filingStatus === "mfs" ? "MFS barred" : "Allowed",
      nonrefundableTone: !hasWorkSsn ? "warn" : filingStatus === "mfs" ? "warn" : "ok",
      nonrefundableNote: !hasWorkSsn ? "Work SSN rules apply" : undefined,
      refundedLabel: !hasWorkSsn
        ? "Restricted"
        : filingStatus === "mfs"
          ? "MFS barred"
          : meetsPrworaStatus
            ? "Eligible (40%)"
            : "Restricted",
      refundedTone: !hasWorkSsn ? "no" : filingStatus === "mfs" ? "warn" : meetsPrworaStatus ? "ok" : "warn",
      refundedNote: !hasWorkSsn || filingStatus === "mfs" ? undefined : meetsPrworaStatus ? "Schedule 3-A" : "T.D. 10064",
    },
    {
      credit: "Adoption Tax Credit",
      code: "IRC § 23",
      nonrefundableLabel: filingStatus === "mfs" ? "MFS barred" : "Allowed",
      nonrefundableTone: filingStatus === "mfs" ? "warn" : "ok",
      refundedLabel: filingStatus === "mfs" ? "MFS barred" : meetsPrworaStatus ? "Eligible" : "Restricted",
      refundedTone: filingStatus === "mfs" ? "warn" : meetsPrworaStatus ? "ok" : "warn",
      refundedNote: filingStatus === "mfs" ? undefined : meetsPrworaStatus ? "Schedule 3-A" : "T.D. 10064",
    },
    {
      credit: "Premium Tax Credit",
      code: "Form 8962",
      nonrefundableLabel: "Excluded",
      nonrefundableTone: "neutral",
      nonrefundableNote: "Lawfully present rules",
      refundedLabel: "Excluded",
      refundedTone: "neutral",
      refundedNote: "Not restricted by PRWORA",
    },
    {
      credit: "530A Childhood Accounts",
      code: "IRC § 6434",
      nonrefundableLabel: "Excluded",
      nonrefundableTone: "neutral",
      refundedLabel: "Excluded",
      refundedTone: "neutral",
      refundedNote: "Child needs work SSN",
    },
  ];

  const activeDocPreset = DOC_PRESETS.find((d) => d.code === selectedDocCode);

  return (
    <section
      className="card prwora-checker"
      aria-labelledby={embedded ? "prwora-checker-heading" : undefined}
      aria-label={embedded ? undefined : "2026 Refundable Credits Check"}
      data-testid="section-prwora-checker"
    >
      {embedded && (
        <div className="prwora-checker-head">
          <h2 id="prwora-checker-heading">2026 Refundable Credits Check (T.D. 10064)</h2>
          <p className="hint">Nothing entered here is saved or sent.</p>
        </div>
      )}

      <div className="prwora-top-grid">
        <fieldset className="prwora-group">
          <legend>1. Filing status</legend>
          <div className="prwora-seg" role="radiogroup" aria-label="Filing status">
            {(
              [
                { id: "single_hoh_qss", label: "Single / HoH / QSS" },
                { id: "mfj", label: "Married Filing Jointly" },
                { id: "mfs", label: "Married Filing Separately" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={filingStatus === opt.id}
                className={`prwora-seg-btn ${filingStatus === opt.id ? "is-active" : ""}`}
                onClick={() => setFilingStatus(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="prwora-group">
          <legend>2. Taxpayer ID (by due date)</legend>
          <div className="prwora-seg" role="radiogroup" aria-label="Taxpayer ID on return">
            <button
              type="button"
              role="radio"
              aria-checked={tinStatus === "work_ssn"}
              className={`prwora-seg-btn ${tinStatus === "work_ssn" ? "is-active" : ""}`}
              onClick={() => setTinStatus("work_ssn")}
            >
              Work-valid SSN
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={tinStatus === "itin"}
              className={`prwora-seg-btn ${tinStatus === "itin" ? "is-active" : ""}`}
              onClick={() => setTinStatus("itin")}
            >
              ITIN only
            </button>
          </div>
        </fieldset>
      </div>

      <div className={`prwora-status-grid ${filingStatus === "mfj" ? "has-spouse" : ""}`}>
        <fieldset className="prwora-group">
          <legend>
            3. {filingStatus === "mfj" ? "Primary filer status (on filing date)" : "Filer status (on filing date)"}
          </legend>
          <div className="prwora-choice-row" role="radiogroup" aria-label="Primary filer status">
            {(
              [
                {
                  id: "citizen_national",
                  title: "U.S. citizen or national",
                  sub: "Meets T.D. 10064",
                },
                {
                  id: "qualified_alien",
                  title: "Qualified alien (8 U.S.C. § 1641)",
                  sub: "LPR, refugee, asylee, § 1641(c)",
                },
                {
                  id: "other_status",
                  title: "ITIN / non-qualified status",
                  sub: "DACA, TPS, pending asylum",
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={taxpayerStatus === opt.id}
                className={`prwora-choice-card ${taxpayerStatus === opt.id ? "is-active" : ""}`}
                onClick={() => {
                  setTaxpayerStatus(opt.id);
                  setSelectedDocCode(null);
                }}
              >
                <strong>{opt.title}</strong>
                <span>{opt.sub}</span>
              </button>
            ))}
          </div>

          <div className="prwora-doc-bar">
            <button
              type="button"
              className="prwora-doc-toggle"
              aria-expanded={showDocLookup}
              onClick={() => setShowDocLookup((v) => !v)}
            >
              <FileBadge2 size={15} aria-hidden="true" />
              <span>Look up by card or I-94 code</span>
              <ChevronDown size={15} className={showDocLookup ? "is-open" : ""} aria-hidden="true" />
            </button>
            {showDocLookup && (
              <div className="prwora-doc-panel">
                <div className="prwora-doc-chips">
                  {DOC_PRESETS.map((preset) => (
                    <button
                      key={preset.code}
                      type="button"
                      className={`prwora-doc-chip ${selectedDocCode === preset.code ? "is-active" : ""}`}
                      onClick={() => {
                        setSelectedDocCode(preset.code);
                        setTaxpayerStatus(preset.mapsTo);
                      }}
                    >
                      <strong>{preset.code}</strong>
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
                {activeDocPreset && <p className="prwora-doc-note">{activeDocPreset.summary}</p>}
              </div>
            )}
          </div>
        </fieldset>

        {filingStatus === "mfj" && (
          <fieldset className="prwora-group">
            <legend>4. Spouse status (on filing date)</legend>
            <div className="prwora-choice-row" role="radiogroup" aria-label="Spouse status">
              {(
                [
                  {
                    id: "citizen_national",
                    title: "U.S. citizen or national",
                    sub: "Qualifies joint return",
                  },
                  {
                    id: "qualified_alien",
                    title: "Qualified alien (8 U.S.C. § 1641)",
                    sub: "Qualifies joint return",
                  },
                  {
                    id: "other_status",
                    title: "ITIN / non-qualified status",
                    sub: "Needs other spouse to qualify",
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={spouseStatus === opt.id}
                  className={`prwora-choice-card ${spouseStatus === opt.id ? "is-active" : ""}`}
                  onClick={() => setSpouseStatus(opt.id)}
                >
                  <strong>{opt.title}</strong>
                  <span>{opt.sub}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}
      </div>

      <div
        className={`prwora-result ${qualifiesForRefundedPortion ? "is-eligible" : "is-restricted"}`}
        role="status"
        aria-live="polite"
      >
        <div className="prwora-verdict-bar">
          <div className="prwora-result-title">
            {qualifiesForRefundedPortion ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <AlertCircle size={20} aria-hidden="true" />
            )}
            <strong>
              {!hasWorkSsn
                ? "Restricted — no work-valid SSN"
                : qualifiesForRefundedPortion
                  ? "Eligible for refunded credits"
                  : "Nonrefundable only — restricted by T.D. 10064"}
            </strong>
          </div>
          <div className="figures-row-actions">
            <span className={`prwora-pill ${qualifiesForRefundedPortion ? "is-ok" : "is-warn"}`}>
              {qualifiesForRefundedPortion ? "Self-certify on Schedule 3-A" : "Opt out on Schedule 3-A"}
            </span>
            <button
              type="button"
              className="figures-action-btn"
              onClick={() => {
                const verdict = !hasWorkSsn
                  ? "Restricted — no work-valid SSN (P.L. 119-21)"
                  : qualifiesForRefundedPortion
                    ? "Eligible for refunded credits (Schedule 3-A)"
                    : "Nonrefundable only — excess refunded portion restricted (T.D. 10064)";
                const lines = [
                  `TY2026 Credits Check (no PII): ${verdict}`,
                  `Inputs: ${filingStatus.toUpperCase()}, ${tinStatus === "work_ssn" ? "Work SSN" : "ITIN"}, taxpayer=${taxpayerStatus}${filingStatus === "mfj" ? `, spouse=${spouseStatus}` : ""}`,
                  ...creditRows.map((r) => `- ${r.credit}: Nonrefundable=${r.nonrefundableLabel}; Refunded=${r.refundedLabel}`),
                  "Source: T.D. 10064 (91 FR 85190) / P.L. 119-21",
                ];
                void navigator.clipboard?.writeText(lines.join("\n"));
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span>{copied ? "Copied note" : "Copy note"}</span>
            </button>
            <button type="button" className="figures-action-btn" onClick={resetChecker}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <p className="prwora-verdict-sub">
          {qualifiesForRefundedPortion
            ? oneQualifyingSpouse && taxpayerStatus === "other_status"
              ? "One qualifying spouse satisfies T.D. 10064 on a joint return. Self-certify on Schedule 3-A (Form 1040) if dependent SSN and income rules are met."
              : "Self-certify under penalty of perjury on Schedule 3-A (Form 1040) when dependent SSN and income rules are met."
            : !hasWorkSsn
              ? "Public Law 119-21 requires a work-valid SSN for EITC, CTC/ACTC, and AOTC. ODC ($500) and non-PRWORA items remain available where rules are met."
              : "Credits can still offset tax liability (nonrefundable portion), but any excess refunded portion is restricted under T.D. 10064."}
        </p>

        <div className="prwora-table-wrap">
          <table className="prwora-table">
            <thead>
              <tr>
                <th>Credit</th>
                <th>Offsets tax (nonrefundable)</th>
                <th>Refunded (exceeds tax)</th>
              </tr>
            </thead>
            <tbody>
              {creditRows.map((row) => (
                <tr key={row.credit}>
                  <td>
                    <span className="prwora-credit-name">{row.credit}</span>
                    <span className="prwora-credit-code">{row.code}</span>
                  </td>
                  <td>
                    <span className={`prwora-pill is-${row.nonrefundableTone}`}>
                      {row.nonrefundableLabel}
                    </span>
                    {row.nonrefundableNote && (
                      <span className="prwora-cell-note">{row.nonrefundableNote}</span>
                    )}
                  </td>
                  <td>
                    <span className={`prwora-pill is-${row.refundedTone}`}>
                      {row.refundedLabel}
                    </span>
                    {row.refundedNote && (
                      <span className="prwora-cell-note">{row.refundedNote}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="prwora-disclosures">
          <details className="prwora-disclosure">
            <summary>
              <Info size={14} aria-hidden="true" /> Pre-file checks: Form 8862 &amp; naturalized citizen SSA lag
            </summary>
            <p>
              Before e-filing, ask whether the taxpayer had EITC, CTC, or AOTC disallowed in a prior
              year (requires Form 8862), and confirm newly naturalized citizens have updated their
              citizenship record with SSA so e-file citizenship checks do not reject.
            </p>
          </details>
          <details className="prwora-disclosure">
            <summary>
              <Info size={14} aria-hidden="true" /> SNAP &amp; Medicaid unchanged (26 U.S.C. § 6409)
            </summary>
            <p>
              Federal tax refunds remain excluded from income when determining eligibility for
              federal needs-based benefits.
            </p>
          </details>
          <details className="prwora-disclosure">
            <summary>
              <Info size={14} aria-hidden="true" /> 2027 Form W-4 Step 3 caution
            </summary>
            <p>
              Workers uncertain about PRWORA eligibility on their eventual filing date should avoid
              over-claiming refundable credits on 2027 Form W-4 Step 3 to prevent underwithholding.
            </p>
          </details>
          <details className="prwora-disclosure">
            <summary>
              <Info size={14} aria-hidden="true" /> Volunteer boundary &amp; pending litigation
            </summary>
            <p>
              VITA/TCE volunteers do not adjudicate immigration status or give legal advice—refer
              complex status questions to qualified legal aid or an LITC. Two federal lawsuits
              challenging T.D. 10064 (<em>1:26-cv-04508</em>, D.D.C., filed Dec. 22, 2026; and D.
              Mass., filed Dec. 23, 2026, requesting a stay/preliminary injunction by Jan. 15, 2027)
              are pending with no stay or injunction entered as of Dec. 24, 2026.
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}
