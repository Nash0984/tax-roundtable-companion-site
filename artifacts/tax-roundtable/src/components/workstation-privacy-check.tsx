import { useState } from "react";
import { CheckCircle2, Lock } from "lucide-react";

const PRIVACY_ITEMS = [
  { id: "passwords", label: "The browser does not offer to save passwords" },
  { id: "payments", label: "The browser does not save or fill in payment and bank details" },
  { id: "addresses", label: "The browser does not save or fill in names and addresses" },
  { id: "downloads", label: "Downloads and history clear when the browser closes, and no client file is saved on the laptop" },
  { id: "form13715", label: "Form 13715 (Rev. 10-2026) and the security plan, Form 15272, are sent to the IRS" },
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
          <h2 id="laptop-privacy-heading">Laptop privacy check</h2>
          <p className="hint">
            For every shared laptop, before the site opens. It follows IRS Publication 4299 and Quality
            Site Requirement 10.
          </p>
        </div>
      </div>

      <div className="tools-checklist">
        {PRIVACY_ITEMS.map((item) => (
          <label key={item.id} className="check-chip tools-check-full">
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
        className={`check-result ${allDone ? "is-eligible" : "is-restricted"}`}
        role="status"
        aria-live="polite"
      >
        <div className="check-result-bar">
          <div className="check-result-title">
            {allDone ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <Lock size={20} aria-hidden="true" />
            )}
            <strong>
              {allDone
                ? "This laptop is ready"
                : `${doneCount} of ${PRIVACY_ITEMS.length} done`}
            </strong>
          </div>
          <span className={`check-pill ${allDone ? "is-ok" : "is-warn"}`}>
            {allDone ? "Done" : "Not ready"}
          </span>
        </div>
      </div>
    </section>
  );
}
