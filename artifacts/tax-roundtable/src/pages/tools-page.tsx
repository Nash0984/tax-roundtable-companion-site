import { useMemo, useState } from "react";
import {
  AlertCircle,
  Baby,
  Calculator,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Globe2,
  Lock,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Link } from "wouter";
import {
  Breadcrumbs,
  External,
  PrepReferenceSubnav,
  SiteShell,
} from "@/components/content-ui";

type ToolTab = "vin" | "spt" | "obbba" | "530a" | "triage" | "refund-cutoff" | "privacy";

interface VinDecodeApiResponse {
  vin: string;
  make: string;
  model: string;
  modelYear: string;
  plantCountry: string;
  plantCity: string;
  plantState: string;
  isUsAssembled: boolean;
  error?: string;
}

function VinDecoderTool() {
  const [vinInput, setVinInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VinDecodeApiResponse | null>(null);

  async function handleDecode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = vinInput.trim().toUpperCase();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(cleaned)) {
      setError("Enter a valid 17-character VIN (letters I, O, and Q are not used).");
      setResult(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/tools/vin-decode/${encodeURIComponent(cleaned)}`);
      const data = (await res.json()) as VinDecodeApiResponse;
      if (!res.ok) {
        setError(data.error ?? "Unable to decode VIN.");
        setResult(null);
      } else {
        setResult(data);
      }
    } catch {
      setError("Could not reach the VIN decoder service.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card tools-panel">
      <div className="tools-panel-head">
        <div>
          <h2>Vehicle VIN Final Assembly Check (Schedule 1-A Part IV)</h2>
          <p className="hint">
            Verify U.S. final assembly via the federal NHTSA vPIC API for the TY2025–2028 Car Loan
            Interest Deduction (up to $10,000; new personal-use vehicle loan originated after Dec.
            31, 2024).
          </p>
        </div>
      </div>

      <form className="tools-vin-form" onSubmit={handleDecode}>
        <label htmlFor="vin-input" className="sr-only">
          17-character Vehicle Identification Number (VIN)
        </label>
        <input
          id="vin-input"
          type="text"
          maxLength={17}
          placeholder="Enter 17-character VIN (e.g. 1FTFW1E50NFA00001)"
          value={vinInput}
          onChange={(e) => setVinInput(e.target.value.toUpperCase())}
          className="tools-input"
        />
        <button type="submit" className="btn" disabled={loading}>
          {loading ? "Checking…" : "Check VIN"}
        </button>
      </form>

      {error && (
        <div className="prwora-result is-restricted" role="alert">
          <div className="prwora-result-title">
            <AlertCircle size={18} aria-hidden="true" />
            <strong>{error}</strong>
          </div>
        </div>
      )}

      {result && (
        <div
          className={`prwora-result ${result.isUsAssembled ? "is-eligible" : "is-restricted"}`}
          role="status"
          aria-live="polite"
        >
          <div className="prwora-verdict-bar">
            <div className="prwora-result-title">
              {result.isUsAssembled ? (
                <CheckCircle2 size={20} aria-hidden="true" />
              ) : (
                <AlertCircle size={20} aria-hidden="true" />
              )}
              <strong>
                {result.modelYear || "Vehicle"} {result.make || ""} {result.model || ""}
              </strong>
            </div>
            <span className={`prwora-pill ${result.isUsAssembled ? "is-ok" : "is-no"}`}>
              {result.isUsAssembled ? "U.S. Final Assembly" : "Non-U.S. Assembly"}
            </span>
          </div>
          <p className="prwora-verdict-sub">
            Plant location:{" "}
            <strong>
              {[result.plantCity, result.plantState, result.plantCountry]
                .filter(Boolean)
                .join(", ") || "Not reported by NHTSA"}
            </strong>
            .{" "}
            {result.isUsAssembled
              ? "Meets the U.S. final assembly requirement if the loan is for a new personal-use vehicle originated after Dec. 31, 2024."
              : "Vehicles assembled outside the United States do not qualify for the Schedule 1-A Part IV Car Loan Interest Deduction."}
          </p>
        </div>
      )}

      <p className="hint">
        Official source:{" "}
        <External href="https://vpic.nhtsa.dot.gov/decoder/">NHTSA vPIC VIN Decoder</External> ·{" "}
        <Link href="/guides/working-families-tax-cuts-schedule-1a/">
          Schedule 1-A deduction guide
        </Link>
      </p>
    </div>
  );
}

function SubstantialPresenceTool() {
  const [days2026, setDays2026] = useState("120");
  const [days2025, setDays2025] = useState("120");
  const [days2024, setDays2024] = useState("120");
  const [exemptStudent, setExemptStudent] = useState(false);

  const calc = useMemo(() => {
    if (exemptStudent) {
      return {
        weighted: 0,
        resident: false,
        reason:
          "Exempt individual (F/J/M/Q student within first 5 calendar years or teacher/trainee within 2 of 6 years): days in exempt status do not count toward SPT. Prepare Form 1040-NR and Form 8843 (refer if site lacks Foreign Student certification).",
      };
    }
    const d26 = Math.max(0, Math.min(365, Number(days2026) || 0));
    const d25 = Math.max(0, Math.min(365, Number(days2025) || 0));
    const d24 = Math.max(0, Math.min(366, Number(days2024) || 0));
    const weighted = d26 + d25 / 3 + d24 / 6;
    const resident = d26 >= 31 && weighted >= 183;
    return {
      weighted,
      resident,
      reason: resident
        ? "Meets both the 31-day current-year test and 183-day weighted 3-year test. Treated as a U.S. resident alien for tax purposes (Form 1040) unless a closer-connection or treaty tie-breaker applies."
        : d26 < 31
          ? "Fewer than 31 days in the U.S. during 2026. Treated as a nonresident alien (Form 1040-NR)."
          : "Weighted 3-year total is below 183 days. Treated as a nonresident alien (Form 1040-NR).",
    };
  }, [days2024, days2025, days2026, exemptStudent]);

  return (
    <div className="card tools-panel">
      <div className="tools-panel-head">
        <div>
          <h2>Substantial Presence Test (Pub 4011 — Form 1040 vs. 1040-NR)</h2>
          <p className="hint">
            Determine whether a non-U.S. citizen without a green card is a resident alien (Form
            1040) or nonresident alien (Form 1040-NR) for TY2026.
          </p>
        </div>
      </div>

      <label className="prwora-doc-chip tools-check">
        <input
          type="checkbox"
          checked={exemptStudent}
          onChange={(e) => setExemptStudent(e.target.checked)}
        />
        <span>
          <strong>Exempt individual</strong> (F/J/M/Q student in first 5 calendar years or
          teacher/trainee in 2 of last 6 years)
        </span>
      </label>

      {!exemptStudent && (
        <div className="tools-num-grid">
          <label className="tools-field">
            <span>2026 days in U.S. (× 1)</span>
            <input
              type="number"
              min={0}
              max={365}
              value={days2026}
              onChange={(e) => setDays2026(e.target.value)}
            />
          </label>
          <label className="tools-field">
            <span>2025 days in U.S. (× 1/3)</span>
            <input
              type="number"
              min={0}
              max={365}
              value={days2025}
              onChange={(e) => setDays2025(e.target.value)}
            />
          </label>
          <label className="tools-field">
            <span>2024 days in U.S. (× 1/6)</span>
            <input
              type="number"
              min={0}
              max={366}
              value={days2024}
              onChange={(e) => setDays2024(e.target.value)}
            />
          </label>
        </div>
      )}

      <div
        className={`prwora-result ${calc.resident ? "is-eligible" : "is-restricted"}`}
        role="status"
        aria-live="polite"
      >
        <div className="prwora-verdict-bar">
          <div className="prwora-result-title">
            {calc.resident ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <AlertCircle size={20} aria-hidden="true" />
            )}
            <strong>
              {calc.resident
                ? "Resident alien for tax purposes (Form 1040)"
                : "Nonresident alien (Form 1040-NR)"}
            </strong>
          </div>
          {!exemptStudent && (
            <span className={`prwora-pill ${calc.resident ? "is-ok" : "is-warn"}`}>
              Weighted total: {calc.weighted.toFixed(1)} days
            </span>
          )}
        </div>
        <p className="prwora-verdict-sub">{calc.reason}</p>
      </div>

      <p className="hint">
        <Link href="/guides/foreign-student-and-nonresident-form-1040nr/">
          Foreign Student &amp; Form 1040-NR guide
        </Link>
      </p>
    </div>
  );
}

/** Schedule 1-A Part II & III decrease fractional $1,000 increments to the next lower whole number; Part IV increases to the next higher whole number. */
function phaseOut(
  raw: number,
  magi: number,
  threshold: number,
  ratePerThousand: number,
  rounding: "floor" | "ceil",
): number {
  if (raw <= 0) return 0;
  if (magi <= threshold) return raw;
  const ratio = (magi - threshold) / 1000;
  const steps = rounding === "ceil" ? Math.ceil(ratio) : Math.floor(ratio);
  return Math.max(0, raw - steps * ratePerThousand);
}

function Schedule1AEstimator() {
  const [mfj, setMfj] = useState(false);
  const [mfs, setMfs] = useState(false);
  const [magi, setMagi] = useState("45000");
  const [tips, setTips] = useState("0");
  const [overtime, setOvertime] = useState("0");
  const [paystubOtTotal, setPaystubOtTotal] = useState("");
  const [carInterest, setCarInterest] = useState("0");
  const [seniors65, setSeniors65] = useState("0");
  const [copied, setCopied] = useState(false);

  const paystubPremium = Math.round((Math.max(0, Number(paystubOtTotal) || 0) / 3) * 100) / 100;

  function resetAll() {
    setMfj(false);
    setMfs(false);
    setMagi("45000");
    setTips("0");
    setOvertime("0");
    setPaystubOtTotal("");
    setCarInterest("0");
    setSeniors65("0");
    setCopied(false);
  }

  const calc = useMemo(() => {
    const m = Math.max(0, Number(magi) || 0);
    const tipsCap = mfs
      ? 0
      : phaseOut(Math.min(25000, Math.max(0, Number(tips) || 0)), m, mfj ? 300000 : 150000, 100, "floor");
    const otMax = mfj ? 25000 : 12500;
    const otCap = mfs
      ? 0
      : phaseOut(Math.min(otMax, Math.max(0, Number(overtime) || 0)), m, mfj ? 300000 : 150000, 100, "floor");
    const carCap = phaseOut(
      Math.min(10000, Math.max(0, Number(carInterest) || 0)),
      m,
      mfj ? 200000 : 100000,
      200,
      "ceil",
    );
    const seniorCount = Math.min(mfj ? 2 : 1, Math.max(0, Number(seniors65) || 0));
    const seniorCap = mfs
      ? 0
      : Math.max(
          0,
          seniorCount * 6000 - Math.max(0, m - (mfj ? 150000 : 75000)) * 0.06,
        );

    const total = tipsCap + otCap + carCap + seniorCap;
    return { tipsCap, otCap, carCap, seniorCap, total };
  }, [carInterest, magi, mfj, mfs, overtime, seniors65, tips]);

  return (
    <div className="card tools-panel">
      <div className="tools-panel-head">
        <div>
          <h2>Schedule 1-A (OBBBA) Deduction Estimator (TY2025–2028)</h2>
          <p className="hint">
            Uses official IRS Schedule 1-A rounding rules (Parts II–III floor $1,000 steps; Part IV
            rounds up $1,000 steps). Available whether itemizing or taking the standard deduction.
          </p>
        </div>
      </div>

      <div className="prwora-seg" role="radiogroup" aria-label="Filing status for Schedule 1-A">
        <button
          type="button"
          className={`prwora-seg-btn ${!mfj && !mfs ? "is-active" : ""}`}
          onClick={() => {
            setMfj(false);
            setMfs(false);
          }}
        >
          Single / HoH / QSS
        </button>
        <button
          type="button"
          className={`prwora-seg-btn ${mfj ? "is-active" : ""}`}
          onClick={() => {
            setMfj(true);
            setMfs(false);
          }}
        >
          Married Filing Jointly
        </button>
        <button
          type="button"
          className={`prwora-seg-btn ${mfs ? "is-active" : ""}`}
          onClick={() => {
            setMfj(false);
            setMfs(true);
          }}
        >
          Married Filing Separately
        </button>
      </div>

      <div className="tools-num-grid">
        <label className="tools-field">
          <span>Estimated MAGI ($)</span>
          <input type="number" min={0} value={magi} onChange={(e) => setMagi(e.target.value)} />
        </label>
        <label className="tools-field">
          <span>Qualified tips ($)</span>
          <input type="number" min={0} value={tips} onChange={(e) => setTips(e.target.value)} />
        </label>
        <label className="tools-field">
          <span>Qualified overtime (0.5x premium $)</span>
          <input type="number" min={0} value={overtime} onChange={(e) => setOvertime(e.target.value)} />
        </label>
        <label className="tools-field">
          <span>U.S.-assembled car loan interest ($)</span>
          <input
            type="number"
            min={0}
            value={carInterest}
            onChange={(e) => setCarInterest(e.target.value)}
          />
        </label>
        <label className="tools-field">
          <span>Eligible spouses age 65+ (0–{mfj ? 2 : 1})</span>
          <input
            type="number"
            min={0}
            max={mfj ? 2 : 1}
            value={seniors65}
            onChange={(e) => setSeniors65(e.target.value)}
          />
        </label>
      </div>

      <details className="prwora-disclosure" style={{ marginBottom: 14 }}>
        <summary>
          <Calculator size={14} aria-hidden="true" /> Paystub overtime helper (convert 1.5x overtime pay to qualified 0.5x premium)
        </summary>
        <div className="tools-num-grid" style={{ marginTop: 10 }}>
          <label className="tools-field">
            <span>Total 1.5x overtime pay on paystub ($)</span>
            <input
              type="number"
              min={0}
              placeholder="e.g. 6000"
              value={paystubOtTotal}
              onChange={(e) => setPaystubOtTotal(e.target.value)}
            />
          </label>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
            <button
              type="button"
              className="btn btn-outline"
              disabled={paystubPremium <= 0}
              onClick={() => setOvertime(String(Math.round(paystubPremium)))}
            >
              Use 1/3 premium (${Math.round(paystubPremium).toLocaleString("en-US")})
            </button>
          </div>
        </div>
      </details>

      <div className="prwora-result is-eligible" role="status" aria-live="polite">
        <div className="prwora-verdict-bar">
          <div className="prwora-result-title">
            <Calculator size={20} aria-hidden="true" />
            <strong>Estimated Schedule 1-A total: ${Math.round(calc.total).toLocaleString("en-US")}</strong>
          </div>
          <div className="figures-row-actions">
            {mfs && (
              <span className="prwora-pill is-warn">Tips, Overtime &amp; Senior require MFJ</span>
            )}
            <button
              type="button"
              className="figures-action-btn"
              onClick={() => {
                const status = mfj ? "MFJ" : mfs ? "MFS" : "Single/HoH/QSS";
                const text = [
                  `Schedule 1-A Estimate (no PII): $${Math.round(calc.total).toLocaleString("en-US")} total (${status}, MAGI $${Number(magi || 0).toLocaleString("en-US")})`,
                  `- Tips: $${Math.round(calc.tipsCap).toLocaleString("en-US")} | Overtime: $${Math.round(calc.otCap).toLocaleString("en-US")} | Car interest: $${Math.round(calc.carCap).toLocaleString("en-US")} | Senior 65+: $${Math.round(calc.seniorCap).toLocaleString("en-US")}`,
                ].join("\n");
                void navigator.clipboard?.writeText(text);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span>{copied ? "Copied" : "Copy note"}</span>
            </button>
            <button type="button" className="figures-action-btn" onClick={resetAll}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
        <div className="prwora-table-wrap">
          <table className="prwora-table">
            <thead>
              <tr>
                <th>Schedule 1-A Part</th>
                <th>Estimated deduction</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Part II — Qualified Tips</td>
                <td><strong>${Math.round(calc.tipsCap).toLocaleString("en-US")}</strong></td>
              </tr>
              <tr>
                <td>Part III — Qualified Overtime</td>
                <td><strong>${Math.round(calc.otCap).toLocaleString("en-US")}</strong></td>
              </tr>
              <tr>
                <td>Part IV — Car Loan Interest</td>
                <td><strong>${Math.round(calc.carCap).toLocaleString("en-US")}</strong></td>
              </tr>
              <tr>
                <td>Part V — Enhanced Senior (65+)</td>
                <td><strong>${Math.round(calc.seniorCap).toLocaleString("en-US")}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Childhood530ATool() {
  const [birthWindow, setBirthWindow] = useState<"2025_2028" | "under_18" | "18_plus">("2025_2028");
  const [isUsCitizen, setIsUsCitizen] = useState(true);
  const [hasValidSsn, setHasValidSsn] = useState(true);

  const getsPilotDeposit = birthWindow === "2025_2028" && isUsCitizen && hasValidSsn;
  const getsAccountOnly = birthWindow === "under_18" && hasValidSsn;

  return (
    <div className="card tools-panel">
      <div className="tools-panel-head">
        <div>
          <h2>530A Childhood Accounts (Form 4547) &amp; § 6409 Benefit Protection</h2>
          <p className="hint">
            Check Form 4547 eligibility for a 530A account and the $1,000 Treasury pilot deposit,
            plus federal benefit disregard rules.
          </p>
        </div>
      </div>

      <div className="prwora-seg" role="radiogroup" aria-label="Child age / birth window">
        <button
          type="button"
          className={`prwora-seg-btn ${birthWindow === "2025_2028" ? "is-active" : ""}`}
          onClick={() => setBirthWindow("2025_2028")}
        >
          Born 2025–2028
        </button>
        <button
          type="button"
          className={`prwora-seg-btn ${birthWindow === "under_18" ? "is-active" : ""}`}
          onClick={() => setBirthWindow("under_18")}
        >
          Under 18 (born before 2025)
        </button>
        <button
          type="button"
          className={`prwora-seg-btn ${birthWindow === "18_plus" ? "is-active" : ""}`}
          onClick={() => setBirthWindow("18_plus")}
        >
          Age 18 or older
        </button>
      </div>

      <div className="prwora-doc-chips">
        <label className="prwora-doc-chip tools-check">
          <input
            type="checkbox"
            checked={isUsCitizen}
            onChange={(e) => setIsUsCitizen(e.target.checked)}
          />
          <span>Child is a <strong>U.S. citizen</strong></span>
        </label>
        <label className="prwora-doc-chip tools-check">
          <input
            type="checkbox"
            checked={hasValidSsn}
            onChange={(e) => setHasValidSsn(e.target.checked)}
          />
          <span>Child has a <strong>valid SSN</strong> before election</span>
        </label>
      </div>

      <div
        className={`prwora-result ${getsPilotDeposit || getsAccountOnly ? "is-eligible" : "is-restricted"}`}
        role="status"
        aria-live="polite"
      >
        <div className="prwora-verdict-bar">
          <div className="prwora-result-title">
            {getsPilotDeposit || getsAccountOnly ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <AlertCircle size={20} aria-hidden="true" />
            )}
            <strong>
              {getsPilotDeposit
                ? "Eligible for 530A account + $1,000 Treasury pilot deposit"
                : getsAccountOnly
                  ? "Eligible for 530A account election (no $1,000 pilot deposit)"
                  : "Not eligible for Form 4547 election"}
            </strong>
          </div>
          <span className={`prwora-pill ${getsPilotDeposit ? "is-ok" : getsAccountOnly ? "is-warn" : "is-no"}`}>
            {getsPilotDeposit ? "File Form 4547 Part III" : getsAccountOnly ? "File Form 4547 Part II" : "Ineligible"}
          </span>
        </div>
        <p className="prwora-verdict-sub">
          {getsPilotDeposit
            ? "Check Form 4547 Part III to elect the $1,000 Treasury pilot contribution. Excluded from T.D. 10064 (PRWORA) restrictions, though the child must have a valid SSN."
            : getsAccountOnly
              ? "Children under 18 with a valid SSN can open a 530A account via Form 4547, but the $1,000 pilot contribution is limited to U.S.-citizen children born 2025–2028."
              : "Requires a qualifying child under age 18 with a valid SSN (and U.S. citizenship + 2025–2028 birth year for the $1,000 pilot deposit)."}
        </p>
        <p className="prwora-verdict-sub" style={{ marginBottom: 0 }}>
          <strong>26 U.S.C. § 6409 benefit protection:</strong> Federal tax refunds (including EITC
          and CTC) are disregarded as income and excluded from countable assets for{" "}
          <strong>12 months from receipt</strong> across SNAP, Medicaid, SSI, and TANF.
        </p>
      </div>

      <p className="hint">
        Official form:{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/f4547.pdf">IRS Form 4547</External> ·{" "}
        <External href="https://www.irs.gov/instructions/i4547">Form 4547 Instructions</External>
      </p>
    </div>
  );
}

function ScopeTriageTool() {
  const [incomeBand, setIncomeBand] = useState<"under_69" | "69_89" | "over_89">("under_69");
  const [stateCode, setStateCode] = useState<"CO" | "NJ" | "OTHER">("OTHER");
  const [noFedRequirement, setNoFedRequirement] = useState(false);
  const [outOfScopeItem, setOutOfScopeItem] = useState(false);
  const [copied, setCopied] = useState(false);

  function resetTriage() {
    setIncomeBand("under_69");
    setStateCode("OTHER");
    setNoFedRequirement(false);
    setOutOfScopeItem(false);
    setCopied(false);
  }

  const recommendation = useMemo(() => {
    if (outOfScopeItem) {
      return {
        tone: "is-restricted" as const,
        pill: "Out of VITA scope",
        title: "Refer outside VITA/TCE",
        detail:
          "Items like rental property (except military), Schedule C losses, or complex digital asset trades are out of VITA/TCE scope (Pub 5683 / Pub 4012). Refer to a qualified preparer or LITC if controversy exists.",
      };
    }
    if (noFedRequirement && (stateCode === "CO" || stateCode === "NJ")) {
      return {
        tone: "is-eligible" as const,
        pill: `SimpleFile (${stateCode})`,
        title: `Route to SimpleFile ${stateCode} State-Only (15 min)`,
        detail:
          stateCode === "CO"
            ? "Colorado households with no federal filing requirement (<$15,000 Single / <$26,000 MFJ) can file state-only on SimpleFile with no income documents."
            : "New Jersey households with no federal filing requirement (<$10,000 Single / <$20,000 MFJ) can claim state child credits on SimpleFile in ~15 minutes.",
      };
    }
    if (incomeBand === "under_69") {
      return {
        tone: "is-eligible" as const,
        pill: "In-person VITA or GetYourRefund Assist",
        title: "Eligible for full-service VITA / TCE or GetYourRefund Assist",
        detail:
          "Serve in person at a local VITA/TCE site (use the IRS Site Locator for interpretation or paper intake) or route to GetYourRefund Assist (<$69,000, covering TY2023–2025).",
      };
    }
    if (incomeBand === "69_89") {
      return {
        tone: "is-eligible" as const,
        pill: "GetYourRefund FileMyself / FSA",
        title: "Route to Facilitated Self-Assistance (FileMyself <$89,000)",
        detail:
          "Above the $69,000 full-service Assist threshold, taxpayers under $89,000 can self-prepare via GetYourRefund FileMyself (supports Form 1040-NR).",
      };
    }
    return {
      tone: "is-restricted" as const,
      pill: "Above VITA income limit",
      title: "Refer to IRS Free File / commercial self-prep",
      detail:
        "Household income exceeds the $89,000 FileMyself limit. Confirm whether local TCE (age 60+) or military VITA rules apply before turning away.",
    };
  }, [incomeBand, noFedRequirement, outOfScopeItem, stateCode]);

  return (
    <div className="card tools-panel">
      <div className="tools-panel-head">
        <div>
          <h2>VITA Scope &amp; Routing Triage (Pub 5683)</h2>
          <p className="hint">
            Route taxpayers at greeting between in-person VITA/TCE, GetYourRefund, SimpleFile
            (CO/NJ), or out-of-scope referral.
          </p>
        </div>
      </div>

      <div className="tools-num-grid">
        <div>
          <p className="tools-sublabel">Household income</p>
          <div className="prwora-seg">
            <button
              type="button"
              className={`prwora-seg-btn ${incomeBand === "under_69" ? "is-active" : ""}`}
              onClick={() => setIncomeBand("under_69")}
            >
              Under $69,000
            </button>
            <button
              type="button"
              className={`prwora-seg-btn ${incomeBand === "69_89" ? "is-active" : ""}`}
              onClick={() => setIncomeBand("69_89")}
            >
              $69k–$89k
            </button>
            <button
              type="button"
              className={`prwora-seg-btn ${incomeBand === "over_89" ? "is-active" : ""}`}
              onClick={() => setIncomeBand("over_89")}
            >
              Over $89,000
            </button>
          </div>
        </div>
        <div>
          <p className="tools-sublabel">State</p>
          <div className="prwora-seg">
            {(["OTHER", "CO", "NJ"] as const).map((s) => (
              <button
                key={s}
                type="button"
                className={`prwora-seg-btn ${stateCode === s ? "is-active" : ""}`}
                onClick={() => setStateCode(s)}
              >
                {s === "OTHER" ? "Other state" : s}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="prwora-doc-chips">
        <label className="prwora-doc-chip tools-check">
          <input
            type="checkbox"
            checked={noFedRequirement}
            onChange={(e) => setNoFedRequirement(e.target.checked)}
          />
          <span>No federal filing requirement (state credit only)</span>
        </label>
        <label className="prwora-doc-chip tools-check">
          <input
            type="checkbox"
            checked={outOfScopeItem}
            onChange={(e) => setOutOfScopeItem(e.target.checked)}
          />
          <span>Out-of-scope topic (rental, Schedule C loss, complex crypto)</span>
        </label>
      </div>

      <div className={`prwora-result ${recommendation.tone}`} role="status" aria-live="polite">
        <div className="prwora-verdict-bar">
          <div className="prwora-result-title">
            <Compass size={20} aria-hidden="true" />
            <strong>{recommendation.title}</strong>
          </div>
          <div className="figures-row-actions">
            <span className={`prwora-pill ${recommendation.tone === "is-eligible" ? "is-ok" : "is-warn"}`}>
              {recommendation.pill}
            </span>
            <button
              type="button"
              className="figures-action-btn"
              onClick={() => {
                const text = [
                  `Intake Triage Slip (no PII): ${recommendation.title} [${recommendation.pill}]`,
                  `Income: ${incomeBand} | State: ${stateCode}${noFedRequirement ? " | No federal filing req" : ""}${outOfScopeItem ? " | Out-of-scope trigger" : ""}`,
                  `Guidance: ${recommendation.detail}`,
                ].join("\n");
                void navigator.clipboard?.writeText(text);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span>{copied ? "Copied" : "Copy note"}</span>
            </button>
            <button type="button" className="figures-action-btn" onClick={resetTriage}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
        <p className="prwora-verdict-sub" style={{ marginBottom: 0 }}>
          {recommendation.detail}
        </p>
      </div>
    </div>
  );
}

const PRIVACY_ITEMS = [
  { id: "passwords", label: "Browser 'Offer to save passwords' is OFF on all site laptops" },
  { id: "payments", label: "Browser 'Save and fill payment methods' (routing/account numbers) is OFF" },
  { id: "addresses", label: "Browser 'Save and fill addresses / SSNs' autofill is OFF" },
  { id: "downloads", label: "Downloads & browsing history cleared on exit; zero taxpayer PDFs stored locally" },
  { id: "form13715", label: "Revised Form 13715 (Rev. 10-2026) & Form 15272 security plan submitted" },
];

function WorkstationPrivacyTool() {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const doneCount = PRIVACY_ITEMS.filter((item) => checked[item.id]).length;
  const allDone = doneCount === PRIVACY_ITEMS.length;

  return (
    <div className="card tools-panel">
      <div className="tools-panel-head">
        <div>
          <h2>Shared Workstation Privacy &amp; Form 13715 Check (Pub 4299 / QSR #10)</h2>
          <p className="hint">
            Pre-opening check for site coordinators and IT leads. Never store SSNs, bank routing
            numbers, or taxpayer PDFs in browser autofill or local folders.
          </p>
        </div>
      </div>

      <div className="tools-checklist">
        {PRIVACY_ITEMS.map((item) => (
          <label key={item.id} className="prwora-doc-chip tools-check-full">
            <input
              type="checkbox"
              checked={Boolean(checked[item.id])}
              onChange={(e) =>
                setChecked((prev) => ({ ...prev, [item.id]: e.target.checked }))
              }
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>

      <div
        className={`prwora-result ${allDone ? "is-eligible" : "is-restricted"}`}
        role="status"
        aria-live="polite"
      >
        <div className="prwora-verdict-bar">
          <div className="prwora-result-title">
            {allDone ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <Lock size={20} aria-hidden="true" />
            )}
            <strong>
              {allDone
                ? "Workstation meets Pub 4299 & QSR #10 privacy checks"
                : `${doneCount} of ${PRIVACY_ITEMS.length} privacy checks verified`}
            </strong>
          </div>
          <span className={`prwora-pill ${allDone ? "is-ok" : "is-warn"}`}>
            {allDone ? "Ready to open" : "Action needed"}
          </span>
        </div>
      </div>
    </div>
  );
}

const REFUND_CUTOFF_YEARS: Array<{
  taxYear: number;
  standardDeadline: string;
  extendedDeadline: string;
  efileNote: string;
}> = [
  {
    taxYear: 2022,
    standardDeadline: "April 15, 2026",
    extendedDeadline: "October 15, 2026",
    efileNote: "IRS MeF e-file closed for TY2022; must paper-file Form 1040 if extension keeps the refund open, or verify if April 15, 2026 cutoff passed.",
  },
  {
    taxYear: 2023,
    standardDeadline: "April 15, 2027",
    extendedDeadline: "October 15, 2027",
    efileNote: "TY2023 prior-year return can still be e-filed during the 2027 filing season if MeF supports it; otherwise paper-file with certified mail.",
  },
  {
    taxYear: 2024,
    standardDeadline: "April 18, 2028",
    extendedDeadline: "October 16, 2028",
    efileNote: "Within the 3-year IRC § 6511 refund window. Pull IRS Wage & Income Transcript if W-2s or 1099s are missing.",
  },
  {
    taxYear: 2025,
    standardDeadline: "April 15, 2029",
    extendedDeadline: "October 15, 2029",
    efileNote: "Open for e-file and refund claims. Check Form 1040 withholding, EITC, and CTC eligibility.",
  },
];

function RefundCutoffTool() {
  const [selectedYear, setSelectedYear] = useState<number>(2023);
  const [hadExtension, setHadExtension] = useState(false);
  const [copied, setCopied] = useState(false);

  const info =
    REFUND_CUTOFF_YEARS.find((row) => row.taxYear === selectedYear) ?? REFUND_CUTOFF_YEARS[1];
  const cutoffStr = hadExtension ? info.extendedDeadline : info.standardDeadline;
  const cutoffDate = new Date(cutoffStr);
  const now = new Date();
  const msLeft = cutoffDate.getTime() - now.getTime();
  const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
  const isOpen = daysLeft >= 0;

  return (
    <div className="card tools-panel">
      <div className="tools-panel-head">
        <div>
          <h2>Prior-Year 3-Year Refund Cutoff (IRC § 6511)</h2>
          <p className="hint">
            Check the statutory 3-year deadline to claim an unclaimed prior-year refund and what
            records to pull when W-2s/1099s are missing.
          </p>
        </div>
      </div>

      <div className="tools-num-grid">
        <div>
          <p className="tools-sublabel">Prior tax year</p>
          <div className="prwora-seg">
            {REFUND_CUTOFF_YEARS.map((row) => (
              <button
                key={row.taxYear}
                type="button"
                className={`prwora-seg-btn ${selectedYear === row.taxYear ? "is-active" : ""}`}
                onClick={() => setSelectedYear(row.taxYear)}
              >
                TY {row.taxYear}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end" }}>
          <label className="prwora-doc-chip tools-check">
            <input
              type="checkbox"
              checked={hadExtension}
              onChange={(e) => setHadExtension(e.target.checked)}
            />
            <span>Filed a timely Form 4868 extension (Oct. 15)</span>
          </label>
        </div>
      </div>

      <div
        className={`prwora-result ${isOpen ? "is-eligible" : "is-restricted"}`}
        role="status"
        aria-live="polite"
      >
        <div className="prwora-verdict-bar">
          <div className="prwora-result-title">
            <Clock size={20} aria-hidden="true" />
            <strong>
              TY {info.taxYear} refund deadline: {cutoffStr}
            </strong>
          </div>
          <div className="figures-row-actions">
            <span className={`prwora-pill ${isOpen ? "is-ok" : "is-warn"}`}>
              {isOpen ? `Open (${daysLeft} days left)` : "3-year window expired"}
            </span>
            <button
              type="button"
              className="figures-action-btn"
              onClick={() => {
                const text = [
                  `TY ${info.taxYear} Refund Cutoff (no PII): ${cutoffStr} — ${isOpen ? `Open (${daysLeft} days left)` : "3-year window expired"}`,
                  `Extension: ${hadExtension ? "Yes (Form 4868)" : "No"} | Note: ${info.efileNote}`,
                  "Source: IRC § 6511(a)/(b)",
                ].join("\n");
                void navigator.clipboard?.writeText(text);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span>{copied ? "Copied" : "Copy note"}</span>
            </button>
          </div>
        </div>
        <p className="prwora-verdict-sub">{info.efileNote}</p>
        <ul className="reject-steps" style={{ marginTop: 8 }}>
          <li>
            <strong>Missing W-2 or 1099?</strong> Have the taxpayer sign in to their IRS Online
            Account (or submit Form 4506-T) to get a free <strong>Wage &amp; Income Transcript</strong>.
          </li>
          <li>
            <strong>Paper-filing near deadline:</strong> Send by USPS Certified Mail with Return
            Receipt before {cutoffStr} to prove timely postmark under IRC § 7502.
          </li>
        </ul>
      </div>
    </div>
  );
}

const TOOL_TABS: Array<{ id: ToolTab; label: string; Icon: typeof Car }> = [
  { id: "vin", label: "Car VIN check", Icon: Car },
  { id: "spt", label: "1040 vs. 1040-NR", Icon: Globe2 },
  { id: "obbba", label: "2025–2028 deductions", Icon: ShieldCheck },
  { id: "530a", label: "530A child accounts", Icon: Baby },
  { id: "triage", label: "In-scope check", Icon: Compass },
  { id: "refund-cutoff", label: "3-year refund cutoff", Icon: Clock },
  { id: "privacy", label: "Site laptop privacy", Icon: Lock },
];

export function ToolsPage() {
  const initialTab = (() => {
    if (typeof window === "undefined") return "vin" as ToolTab;
    const param = new URLSearchParams(window.location.search).get("tab") as ToolTab | null;
    return param && TOOL_TABS.some((t) => t.id === param) ? param : "vin";
  })();
  const [activeTab, setActiveTab] = useState<ToolTab>(initialTab);

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const currentIndex = TOOL_TABS.findIndex((t) => t.id === activeTab);
    let nextIndex = -1;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % TOOL_TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + TOOL_TABS.length) % TOOL_TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TOOL_TABS.length - 1;
    if (nextIndex >= 0) {
      event.preventDefault();
      const nextTab = TOOL_TABS[nextIndex];
      setActiveTab(nextTab.id);
      document.getElementById(`tool-tab-${nextTab.id}`)?.focus();
    }
  }

  return (
    <SiteShell section="guides">
      <div className="wrap page">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "Tax prep reference", href: "/guides/" },
            { label: "Calculators & checks" },
          ]}
        />
        <PrepReferenceSubnav active="tools" />
        <h1>Calculators &amp; intake checks</h1>
        <p className="lead">
          Quick checks for intake and quality review. Nothing entered here is saved or sent. Also
          see the <Link href="/prwora/">Refundable credits check</Link>.
        </p>

        <div
          className="prwora-seg tools-tabs"
          role="tablist"
          aria-label="Volunteer calculators and checks"
          onKeyDown={handleTabKeyDown}
        >
          {TOOL_TABS.map(({ id, label, Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                id={`tool-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                className={`prwora-seg-btn ${selected ? "is-active" : ""}`}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={15} aria-hidden="true" /> {label}
              </button>
            );
          })}
        </div>

        {(
          [
            { id: "vin", node: <VinDecoderTool /> },
            { id: "spt", node: <SubstantialPresenceTool /> },
            { id: "obbba", node: <Schedule1AEstimator /> },
            { id: "530a", node: <Childhood530ATool /> },
            { id: "triage", node: <ScopeTriageTool /> },
            { id: "refund-cutoff", node: <RefundCutoffTool /> },
            { id: "privacy", node: <WorkstationPrivacyTool /> },
          ] as const
        ).map(({ id, node }) => (
          <div
            key={id}
            role="tabpanel"
            aria-labelledby={`tool-tab-${id}`}
            {...(activeTab !== id ? ({ hidden: "until-found" } as Record<string, unknown>) : {})}
            ref={(el) => {
              if (!el) return;
              el.onbeforematch = () => setActiveTab(id);
            }}
          >
            {node}
          </div>
        ))}
      </div>
    </SiteShell>
  );
}
