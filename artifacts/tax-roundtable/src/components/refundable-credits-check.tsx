import { useId, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { Link } from "wouter";
import { ChoiceGroup } from "@/components/choice-group";
import { External, InlineText, safeHttpsHref } from "@/components/content-ui";
import { CopyNoteButton } from "@/components/copy-note-button";
import {
  formatApiError,
  formatDate,
  useImmigrationStatuses,
  useSiteData,
  type ImmigrationStatusRecord,
} from "@/lib/site-data";
import {
  findByStatusCode,
  refundableCredits,
  refundedPartStatus,
  type CreditFiling,
  type CreditResult,
} from "@/tools/refundable-credits";

const PART_LABELS: Record<ImmigrationStatusRecord["refundedPart"], string> = {
  yes: "Qualifies",
  no: "Does not qualify",
  conditions: "Qualifies only if conditions are met",
  unsettled: "Not settled",
};

const RESULT_LABELS: Record<CreditResult, string> = {
  yes: "Yes",
  no: "No",
  ask: "Get advice",
  none: "This credit is never refunded",
};
const RESULT_TONES: Record<CreditResult, string> = { yes: "ok", no: "no", ask: "warn", none: "neutral" };

interface PersonAnswers {
  ssn: "yes" | "no" | null;
  statusId: string;
}
const BLANK: PersonAnswers = { ssn: null, statusId: "" };

function PersonQuestions({
  who,
  statuses,
  answers,
  onChange,
}: {
  who: string;
  statuses: ImmigrationStatusRecord[];
  answers: PersonAnswers;
  onChange: (answers: PersonAnswers) => void;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const matches = findByStatusCode(statuses, code);
  const status = statuses.find((item) => item.id === answers.statusId);

  function lookUp(text: string) {
    setCode(text);
    const found = findByStatusCode(statuses, text);
    if (found.length === 1) onChange({ ...answers, statusId: found[0]!.id });
  }

  return (
    <section className="credits-person" aria-labelledby={`${id}-who`}>
      <h3 id={`${id}-who`}>{who}</h3>
      <ChoiceGroup
        legend="Social Security number valid for work?"
        hint="Issued by the due date of the return, including extensions. A card marked “Not valid for employment” or an ITIN is a no."
        choices={[
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ]}
        value={answers.ssn}
        onChange={(ssn) => onChange({ ...answers, ssn })}
      />
      <div className="credits-status">
        <label className="tools-field">
          <span>Citizenship or immigration status on the day the return is filed</span>
          <select
            className="input"
            value={answers.statusId}
            onChange={(event) => onChange({ ...answers, statusId: event.target.value })}
          >
            <option value="">Choose a status</option>
            {statuses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="tools-field">
          <span>Or enter the code on the card or I-94</span>
          <input
            className="input"
            value={code}
            maxLength={10}
            autoComplete="off"
            placeholder="Example: C08"
            onChange={(event) => lookUp(event.target.value)}
          />
        </label>
      </div>
      <div role="status">
        {code.trim().length > 1 && matches.length === 0 && (
          <p className="hint">No status here uses that code. Choose from the list instead.</p>
        )}
        {matches.length > 1 && (
          <p className="hint">
            That code can mean more than one status: {matches.map((item) => item.name).join("; ")}. Choose the one
            the papers show.
          </p>
        )}
        {status && (
          <p className="hint">
            <strong>{PART_LABELS[status.refundedPart]}.</strong> {status.note}
          </p>
        )}
      </div>
    </section>
  );
}

function StatusList({ statuses }: { statuses: ImmigrationStatusRecord[] }) {
  return (
    <details className="credits-all">
      <summary>See every status and the papers that show it</summary>
      <table className="tbl stack">
        <caption>Who can be paid the refunded part of the four credits</caption>
        <thead>
          <tr>
            <th scope="col">Status</th>
            <th scope="col">Papers</th>
            <th scope="col">Refunded part</th>
            <th scope="col">Law</th>
          </tr>
        </thead>
        <tbody>
          {statuses.map((item) => (
            <tr key={item.id}>
              <td>
                <strong>{item.name}</strong>
              </td>
              <td data-label="Papers">{item.documents}</td>
              <td data-label="Refunded part">
                {PART_LABELS[item.refundedPart]}
                {item.note && <span className="credits-note">{item.note}</span>}
              </td>
              <td data-label="Law">
                {safeHttpsHref(item.authorityUrl) ? (
                  <External href={item.authorityUrl}>{item.authorityCitation}</External>
                ) : (
                  item.authorityCitation
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

const VERDICTS = {
  yes: {
    tone: "is-eligible",
    title: "The refunded part can be paid",
    text: "Someone on the return is a U.S. citizen, U.S. national or qualified alien (the federal law's term for certain eligible noncitizens). They say so themselves on Schedule 3-A (Form 1040), under penalty of perjury. Check where the form stands, below, before you file. The other rules for each credit still apply.",
  },
  no: {
    tone: "is-restricted",
    title: "Credits can lower the tax, but the refunded part cannot be paid",
    text: "No one on the return has a status that qualifies on the day the credit is first claimed. The credits marked Yes below still bring the tax owed down, to zero if they are large enough.",
  },
  ask: {
    tone: "is-restricted",
    title: "Get advice before claiming the refunded part",
    text: "This status qualifies only in some cases, and a volunteer should not decide it. Refer the filer to a Low Income Taxpayer Clinic or an immigration legal aid program. The credits marked Yes below still bring the tax owed down.",
  },
} as const;

/** The rule, its form and the lawsuits change on different days, so each has its own setting. */
const RULE_PARTS = [
  { term: "The rule", key: "credits_check_rule_status" },
  { term: "The form", key: "credits_check_form_status" },
  { term: "The lawsuits", key: "credits_check_lawsuit_status" },
  { term: "Form 1040", key: "credits_check_form_1040_question_status" },
] as const;

function RuleStatus({ settings }: { settings: Record<string, string | undefined> }) {
  const parts = RULE_PARTS.filter(({ key }) => settings[key]);
  if (parts.length === 0) return null;
  return (
    <section className="credits-rule-status" aria-labelledby="credits-rule-heading" data-testid="credits-rule-status">
      <h3 id="credits-rule-heading">Where the rule stands</h3>
      <dl>
        {parts.map(({ term, key }) => (
          <div key={key}>
            <dt>{term}</dt>
            <dd>
              <InlineText text={settings[key]!} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function CreditsForm({
  statuses,
  settings,
  embedded,
}: {
  statuses: ImmigrationStatusRecord[];
  settings: Record<string, string | undefined>;
  embedded: boolean;
}) {
  const [filing, setFiling] = useState<CreditFiling | null>(null);
  const [separateRule, setSeparateRule] = useState<"apart-6-months" | "written-agreement" | "no" | null>(null);
  const [paidHome, setPaidHome] = useState<"yes" | "no" | null>(null);
  const [taxpayer, setTaxpayer] = useState(BLANK);
  const [spouse, setSpouse] = useState(BLANK);
  const [round, setRound] = useState(0);

  const statusOf = (answers: PersonAnswers) => statuses.find((item) => item.id === answers.statusId);
  const person = (answers: PersonAnswers) => {
    const status = statusOf(answers);
    return answers.ssn && status ? { workSsn: answers.ssn === "yes", status: status.refundedPart } : null;
  };
  const first = person(taxpayer);
  const second = filing === "joint" ? person(spouse) : null;
  const separateAnswered =
    filing !== "separate" ||
    (separateRule !== null && (separateRule !== "apart-6-months" || paidHome !== null));
  const complete =
    filing && first && (filing !== "joint" || second) && separateAnswered
      ? {
          filing,
          taxpayer: first,
          spouse: second ?? undefined,
          livedApartWithChild: separateRule === "apart-6-months",
          legallySeparatedWithChild: separateRule === "written-agreement",
          paidOverHalfHomeCost: separateRule === "apart-6-months" ? paidHome === "yes" : false,
        }
      : null;

  function reset() {
    setFiling(null);
    setSeparateRule(null);
    setPaidHome(null);
    setTaxpayer(BLANK);
    setSpouse(BLANK);
    setRound((n) => n + 1);
  }

  let result: ReactNode = (
    <p className="hint" role="status">
      Answer every question to see which credits fit.
    </p>
  );
  if (complete) {
    const rows = refundableCredits(complete);
    const verdict = VERDICTS[refundedPartStatus(complete)];
    const note = [
      `Credits check: ${verdict.title}`,
      ...rows.map(
        (row) =>
          `${row.credit}: lowers tax ${RESULT_LABELS[row.againstTax]}; refunded part ${RESULT_LABELS[row.refunded]}. ${row.note}`,
      ),
      "Source: T.D. 10064 (91 FR 85190); 26 U.S.C. 23, 24, 25A, 32",
    ].join("\n");
    result = (
      <div className={`check-result ${verdict.tone}`} role="status" data-testid="credits-result">
        <h3>{verdict.title}</h3>
        <p>{verdict.text}</p>
        <table className="tbl stack">
          <caption className="sr-only">What each credit can do on this return</caption>
          <thead>
            <tr>
              <th scope="col">Credit</th>
              <th scope="col">Lowers the tax owed</th>
              <th scope="col">Part above the tax is paid out</th>
              <th scope="col">Also check</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.credit}>
                <td>
                  <strong>{row.credit}</strong>
                  <span className="credits-note">{row.form}</span>
                </td>
                <td data-label="Lowers the tax owed">
                  <span className={`check-pill is-${RESULT_TONES[row.againstTax]}`}>
                    {RESULT_LABELS[row.againstTax]}
                  </span>
                </td>
                <td data-label="Part above the tax is paid out">
                  <span className={`check-pill is-${RESULT_TONES[row.refunded]}`}>{RESULT_LABELS[row.refunded]}</span>
                </td>
                <td data-label="Also check">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="figures-row-actions">
          <CopyNoteButton text={note} />
          <button type="button" className="figures-action-btn" onClick={reset}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>Start over</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <ChoiceGroup
        legend="Filing status"
        choices={[
          { value: "unmarried", label: "Single, head of household or qualifying surviving spouse" },
          { value: "joint", label: "Married filing jointly" },
          { value: "separate", label: "Married filing separately" },
        ]}
        value={filing}
        onChange={(next) => {
          setFiling(next);
          if (next !== "separate") {
            setSeparateRule(null);
            setPaidHome(null);
          }
        }}
      />
      {filing === "separate" && (
        <>
          <ChoiceGroup
            legend="Did a qualifying child live with the filer for more than half the year, and did the spouses live apart?"
            hint="For EITC on a separate return, either living apart the last 6 months or living apart at year-end under a written separation agreement qualifies. For the Adoption Credit, only living apart the last 6 months counts."
            choices={[
              { value: "apart-6-months", label: "Yes — lived apart for the last 6 months" },
              { value: "written-agreement", label: "Yes — lived apart at year-end under a written separation agreement" },
              { value: "no", label: "No" },
            ]}
            value={separateRule}
            onChange={(next) => {
              setSeparateRule(next);
              if (next !== "apart-6-months") setPaidHome(null);
            }}
          />
          {separateRule === "apart-6-months" && (
            <ChoiceGroup
              legend="Did the filer also pay more than half the cost of keeping up the home?"
              hint="Required for the Adoption Credit on a separate return; not required for the EITC separated-spouse rule."
              choices={[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ]}
              value={paidHome}
              onChange={setPaidHome}
            />
          )}
        </>
      )}
      {filing && (
        <div className={`credits-people${filing === "joint" ? " is-pair" : ""}`} key={round}>
          <PersonQuestions
            who={filing === "joint" ? "First spouse" : "Filer"}
            statuses={statuses}
            answers={taxpayer}
            onChange={setTaxpayer}
          />
          {filing === "joint" && (
            <PersonQuestions who="Second spouse" statuses={statuses} answers={spouse} onChange={setSpouse} />
          )}
        </div>
      )}
      {result}
      <RuleStatus settings={settings} />
      {/* The guide that embeds this check says the same in its own section. */}
      {!embedded && (
        <section className="credits-who" aria-labelledby="credits-who-heading">
          <h3 id="credits-who-heading">Who does what</h3>
          <ul className="credits-reminders">
            <li>
              <strong>The filer certifies.</strong> They answer for themselves on the return, under penalty of perjury.
            </li>
            <li>
              <strong>The volunteer prepares the return.</strong> The rule does not ask a preparer to check immigration
              papers. The papers listed here help a person find their own status.
            </li>
            <li>
              <strong>The IRS can ask later.</strong> If it does, the filer gets a chance to send papers.
            </li>
          </ul>
        </section>
      )}
      <section className="credits-who" aria-labelledby="credits-remember-heading">
        <h3 id="credits-remember-heading">Also remember</h3>
        <ul className="credits-reminders">
          <li>
            A refund that includes the EITC or the Additional Child Tax Credit{" "}
            <External href="https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/when-to-expect-your-refund-if-you-claimed-the-earned-income-tax-credit-or-additional-child-tax-credit">
              cannot go out before February 15
            </External>
            . The hold covers the whole refund.
          </li>
          <li>The Premium Tax Credit and 530A accounts are outside this rule, and refunds of federal income tax withheld from wages are not affected.</li>
          <li>
            If the EITC, Child Tax Credit or American Opportunity Credit was denied in an earlier year, the return may
            need <External href="https://www.irs.gov/forms-pubs/about-form-8862">Form 8862</External>.
          </li>
          <li>Volunteers do not decide immigration status or give legal advice.</li>
          <li>
            <Link href="/handouts/prwora-greeter-card-en-es/">Print bilingual EN/ES greeter card</Link> for intake.
          </li>
        </ul>
      </section>
      <StatusList statuses={statuses} />
      <p className="small muted">Checked {formatDate(statuses[0]!.verifiedOn)}.</p>
    </>
  );
}

/** Asks SSN and status separately for each person, because the law treats them separately. */
export function RefundableCreditsCheck({ embedded = false }: { embedded?: boolean }) {
  const { data: site } = useSiteData();
  const { data, error, refetch } = useImmigrationStatuses();
  const apiError = error && !data ? formatApiError(error) : null;
  return (
    <section
      className="card credits-check"
      aria-labelledby="credits-check-heading"
      data-testid="section-credits-check"
    >
      <h2 id="credits-check-heading">
        {embedded ? "Check who can be paid the refunded part of a credit" : "Answer for the people on the return"}
      </h2>
      <p className="hint">Nothing you enter is saved or sent.</p>
      {data && data.statuses.length > 0 ? (
        <CreditsForm statuses={data.statuses} settings={site?.settings ?? {}} embedded={embedded} />
      ) : apiError ? (
        <div className="alert alert-warn" role="alert">
          <p>
            <strong>{apiError.title}.</strong> {apiError.message}
          </p>
          <button type="button" className="btn btn-outline" onClick={() => void refetch()}>
            Retry
          </button>
        </div>
      ) : (
        <div className="credits-loading" role="status" aria-live="polite">
          <p>{data ? "The list of statuses is not published yet." : "Loading the list of statuses…"}</p>
        </div>
      )}
    </section>
  );
}
