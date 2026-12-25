import { useMemo, useState } from "react";
import { Calculator, Car, CheckCircle2, Globe2, ShieldCheck, AlertCircle } from "lucide-react";
import { Link } from "wouter";
import {
  Breadcrumbs,
  External,
  PrepReferenceSubnav,
  SiteShell,
} from "@/components/content-ui";

type ToolTab = "vin" | "spt" | "obbba";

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
        d26: 0,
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
      d26,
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

function phaseOut(raw: number, magi: number, threshold: number, ratePerThousand = 100): number {
  if (raw <= 0) return 0;
  if (magi <= threshold) return raw;
  const excessThousands = Math.ceil((magi - threshold) / 1000);
  return Math.max(0, raw - excessThousands * ratePerThousand);
}

function Schedule1AEstimator() {
  const [mfj, setMfj] = useState(false);
  const [mfs, setMfs] = useState(false);
  const [magi, setMagi] = useState("45000");
  const [tips, setTips] = useState("0");
  const [overtime, setOvertime] = useState("0");
  const [carInterest, setCarInterest] = useState("0");
  const [seniors65, setSeniors65] = useState("0");

  const calc = useMemo(() => {
    const m = Math.max(0, Number(magi) || 0);
    const tipsCap = phaseOut(Math.min(25000, Math.max(0, Number(tips) || 0)), m, mfj ? 300000 : 150000);
    const otMax = mfj ? 25000 : 12500;
    const otCap = mfs ? 0 : phaseOut(Math.min(otMax, Math.max(0, Number(overtime) || 0)), m, mfj ? 300000 : 150000);
    const carCap = phaseOut(Math.min(10000, Math.max(0, Number(carInterest) || 0)), m, mfj ? 200000 : 100000, 200);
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
            Estimate capped and MAGI-phased-out Schedule 1-A deductions (available whether itemizing
            or taking the standard deduction).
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
          <span>Qualified overtime ($)</span>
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

      <div className="prwora-result is-eligible" role="status" aria-live="polite">
        <div className="prwora-verdict-bar">
          <div className="prwora-result-title">
            <Calculator size={20} aria-hidden="true" />
            <strong>Estimated Schedule 1-A total: ${Math.round(calc.total).toLocaleString("en-US")}</strong>
          </div>
          {mfs && <span className="prwora-pill is-warn">Overtime &amp; Senior excluded on MFS</span>}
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

export function ToolsPage() {
  const [activeTab, setActiveTab] = useState<ToolTab>("vin");

  return (
    <SiteShell section="guides">
      <div className="wrap page">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "Tax prep reference", href: "/guides/" },
            { label: "Volunteer calculators" },
          ]}
        />
        <PrepReferenceSubnav active="tools" />
        <h1>Volunteer calculators &amp; lookups</h1>
        <p className="lead">
          Zero-PII intake and quality-review helpers. Nothing entered here is stored or logged. Also
          see the <Link href="/prwora/">PRWORA / T.D. 10064 refundable credit check</Link>.
        </p>

        <div className="prwora-seg tools-tabs" role="tablist" aria-label="Volunteer calculators">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "vin"}
            className={`prwora-seg-btn ${activeTab === "vin" ? "is-active" : ""}`}
            onClick={() => setActiveTab("vin")}
          >
            <Car size={15} aria-hidden="true" /> Vehicle VIN Check
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "spt"}
            className={`prwora-seg-btn ${activeTab === "spt" ? "is-active" : ""}`}
            onClick={() => setActiveTab("spt")}
          >
            <Globe2 size={15} aria-hidden="true" /> Substantial Presence Test
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "obbba"}
            className={`prwora-seg-btn ${activeTab === "obbba" ? "is-active" : ""}`}
            onClick={() => setActiveTab("obbba")}
          >
            <ShieldCheck size={15} aria-hidden="true" /> Schedule 1-A Estimator
          </button>
        </div>

        {activeTab === "vin" && <VinDecoderTool />}
        {activeTab === "spt" && <SubstantialPresenceTool />}
        {activeTab === "obbba" && <Schedule1AEstimator />}
      </div>
    </SiteShell>
  );
}
