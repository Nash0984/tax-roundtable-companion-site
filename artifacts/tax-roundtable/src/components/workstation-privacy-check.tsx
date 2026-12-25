import { useState } from "react";
import { CheckCircle2, Lock } from "lucide-react";

const PRIVACY_ITEMS = [
  { id: "passwords", label: "Browser 'Offer to save passwords' is OFF on all site laptops" },
  { id: "payments", label: "Browser 'Save and fill payment methods' (routing/account numbers) is OFF" },
  { id: "addresses", label: "Browser 'Save and fill addresses / SSNs' autofill is OFF" },
  { id: "downloads", label: "Downloads & browsing history cleared on exit; zero taxpayer PDFs stored locally" },
  { id: "form13715", label: "Revised Form 13715 (Rev. 10-2026) & Form 15272 security plan submitted" },
];

export function WorkstationPrivacyCheck() {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const doneCount = PRIVACY_ITEMS.filter((item) => checked[item.id]).length;
  const allDone = doneCount === PRIVACY_ITEMS.length;

  return (
    <section
      className="card tools-panel"
      id="laptop-privacy"
      aria-labelledby="laptop-privacy-heading"
      style={{ marginTop: 24, marginBottom: 24, scrollMarginTop: 88 }}
    >
      <div className="tools-panel-head">
        <div>
          <h2 id="laptop-privacy-heading">Shared Workstation Privacy &amp; Form 13715 Check (Pub 4299 / QSR #10)</h2>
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
                ? `All ${PRIVACY_ITEMS.length} privacy checks verified`
                : `${doneCount} of ${PRIVACY_ITEMS.length} privacy checks verified`}
            </strong>
          </div>
          <span className={`prwora-pill ${allDone ? "is-ok" : "is-warn"}`}>
            {allDone ? "Privacy checks done" : "Action needed"}
          </span>
        </div>
      </div>
    </section>
  );
}
