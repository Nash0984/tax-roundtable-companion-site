import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Link } from "wouter";
import { safeHttpsHref } from "@/components/content-ui";
import { useAssistantChat } from "@/lib/assistant-context";
import {
  draftTechnicalMemoApi,
  fetchAssistantRules,
  formatApiError,
  searchFederalAuthoritiesApi,
  type DraftedMemoData,
  type RuleId,
  type SiteShellData,
} from "@/lib/site-data";
import {
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
  containsPersonalDetails,
} from "@/privacy/find-taxpayer-id-numbers";
import { redactAndExtractNotice, type RedactionReport } from "@/tools/client-redactor";

const AUTHORITY_FILTERS = [
  { id: "all", label: "All federal authority" },
  { id: "statute", label: "Statutes (IRC)" },
  { id: "supreme_court", label: "Supreme Court" },
  { id: "appellate_case", label: "Appellate cases" },
  { id: "tax_court", label: "Tax Court" },
  { id: "regulation", label: "Treasury Reg / T.D." },
  { id: "rev_proc", label: "Rev. Procs" },
  { id: "irs_pub", label: "IRS Pubs" },
];

const SAMPLE_NOTICE = `Taxpayer Name: Jane Example
SSN: 123-45-6789
Phone: (555) 234-5678
Email: jane@example.com
Address: 123 Maple Street
Notice: CP3219A
Tax Year: 2025
Filing status: Single
Wages: $34,500
Deficiency amount: $2,400`;

export function ResearchMemoWorkbench({
  data,
  onSwitchToChat,
}: {
  data: SiteShellData;
  onSwitchToChat: () => void;
}) {
  const { factStateMap, mergeFacts, openWithQuestion, setSelectedYear } = useAssistantChat();

  // Federal legal authority citator state
  const [authQuery, setAuthQuery] = useState("");
  const [authType, setAuthType] = useState("all");
  const authoritiesQuery = useQuery({
    queryKey: ["federal-authorities", authQuery, authType],
    queryFn: () => searchFederalAuthoritiesApi(authQuery, authType),
    staleTime: 60_000,
    retry: 1,
  });
  const rulesQuery = useQuery({
    queryKey: ["assistant-rules"],
    queryFn: fetchAssistantRules,
    staleTime: 300_000,
    retry: 1,
  });
  const ruleCatalog = rulesQuery.data?.rules ?? [];

  // Zero-PII local redactor state
  const [rawNoticeText, setRawNoticeText] = useState("");
  const [redaction, setRedaction] = useState<RedactionReport | null>(null);

  // Technical issue memo drafter state
  const [issueTitle, setIssueTitle] = useState("");
  const [noticeCode, setNoticeCode] = useState("");
  const [focusRuleId, setFocusRuleId] = useState<RuleId | "">("");
  const [memoYear, setMemoYear] = useState<number>(data.activeTaxYear);
  const [memo, setMemo] = useState<DraftedMemoData | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [memoError, setMemoError] = useState("");
  const [copiedMemo, setCopiedMemo] = useState(false);

  const availableYears = useMemo(
    () => [...new Set(data.taxSeasons.map((s) => s.taxYear))].sort((a, b) => b - a),
    [data.taxSeasons],
  );

  function handleRunRedactor() {
    if (!rawNoticeText.trim()) return;
    const report = redactAndExtractNotice(rawNoticeText);
    setRedaction(report);
    if (report.detectedNoticeCodes[0]) {
      setNoticeCode(report.detectedNoticeCodes[0]);
    }
    if (report.detectedTaxYear && availableYears.includes(report.detectedTaxYear)) {
      setMemoYear(report.detectedTaxYear);
    }
    if (Object.keys(report.extractedFacts).length > 0) {
      mergeFacts(report.extractedFacts);
    }
  }

  function handleLoadSample() {
    setRawNoticeText(SAMPLE_NOTICE);
    const report = redactAndExtractNotice(SAMPLE_NOTICE);
    setRedaction(report);
    if (report.detectedNoticeCodes[0]) setNoticeCode(report.detectedNoticeCodes[0]);
    if (Object.keys(report.extractedFacts).length > 0) mergeFacts(report.extractedFacts);
  }

  function handleFileSelect(file: File | undefined) {
    if (!file) return;
    if (file.size > 200_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setRawNoticeText(content);
      setRedaction(redactAndExtractNotice(content));
    };
    reader.readAsText(file);
  }

  async function handleDraftMemo(event: FormEvent) {
    event.preventDefault();
    if (containsPersonalDetails(issueTitle) || containsPersonalDetails(noticeCode)) {
      setMemoError(ASSISTANT_PRIVACY_BLOCKED_MESSAGE);
      return;
    }

    setDrafting(true);
    setMemoError("");
    try {
      const combinedFacts = {
        ...factStateMap,
        ...(redaction?.extractedFacts ?? {}),
      };
      const res = await draftTechnicalMemoApi({
        issueTitle: issueTitle.trim() || undefined,
        noticeCode: noticeCode.trim() || undefined,
        focusRuleId: focusRuleId || undefined,
        taxYear: memoYear,
        facts: combinedFacts,
      });
      setMemo(res);
    } catch (err) {
      setMemoError(formatApiError(err, "assistant").message);
    } finally {
      setDrafting(false);
    }
  }

  function handleCopyMemo() {
    if (!memo) return;
    void navigator.clipboard?.writeText(memo.markdown);
    setCopiedMemo(true);
    window.setTimeout(() => setCopiedMemo(false), 2000);
  }

  function handleAskFromNotice() {
    if (!redaction) return;
    const code = redaction.detectedNoticeCodes[0] ?? redaction.detectedRejectCodes[0];
    const prompt = code
      ? `For tax year ${memoYear}, what are the deadlines, taxpayer options, and VITA/LITC steps for IRS code ${code}?`
      : `For tax year ${memoYear}, review this redacted summary and identify applicable rules: ${redaction.redactedText.slice(0, 400)}`;
    setSelectedYear(memoYear);
    onSwitchToChat();
    openWithQuestion(prompt, true);
  }

  return (
    <div className="research-workbench" data-testid="research-memo-workbench">
      {/* 1. Zero-PII Local Notice Redactor & Extractor */}
      <section className="workbench-card" aria-labelledby="redactor-heading">
        <div className="workbench-card-head">
          <div>
            <h2 id="redactor-heading">
              <ShieldCheck size={18} aria-hidden="true" /> Zero-PII local notice redactor &amp; fact extractor
            </h2>
            <p>
              Paste text from an IRS letter or load a local <code>.txt</code> worksheet. Personal
              identifiers (SSN, ITIN, EIN, names, emails, phones, addresses, bank numbers) are
              stripped in your browser before anything can be sent to the rule engine or memo drafter.
              Raw documents are never uploaded.
            </p>
          </div>
        </div>

        <div className="redactor-actions-top">
          <button type="button" className="figures-action-btn" onClick={handleLoadSample}>
            Load sample non-PII notice
          </button>
          <label className="figures-action-btn redactor-file-label">
            <span>Open local .txt file</span>
            <input
              type="file"
              accept=".txt,.md,.csv"
              className="sr-only"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
            />
          </label>
        </div>

        <label className="sr-only" htmlFor="notice-raw-input">
          Paste IRS notice text to redact locally
        </label>
        <textarea
          id="notice-raw-input"
          className="input redactor-textarea"
          rows={5}
          placeholder="Paste IRS notice or worksheet text here. Local redaction removes IDs and contact details before processing…"
          value={rawNoticeText}
          onChange={(e) => setRawNoticeText(e.target.value)}
        />

        <div className="rule-sim-submit-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!rawNoticeText.trim()}
            data-testid="button-redact-notice"
            onClick={handleRunRedactor}
          >
            Redact locally &amp; extract non-PII facts
          </button>
        </div>

        {redaction && (
          <div className="redactor-output" data-testid="redactor-output">
            <div className="redactor-summary-row">
              <strong>{redaction.totalRedactions} personal identifier(s) removed locally</strong>
              {redaction.detectedNoticeCodes.length > 0 && (
                <span>Notice codes: {redaction.detectedNoticeCodes.join(", ")}</span>
              )}
              {redaction.detectedRejectCodes.length > 0 && (
                <span>Reject codes: {redaction.detectedRejectCodes.join(", ")}</span>
              )}
              {redaction.detectedTaxYear && <span>Detected TY {redaction.detectedTaxYear}</span>}
            </div>
            <pre className="redactor-pre">{redaction.redactedText}</pre>
            <div className="rule-trace-actions">
              <button
                type="button"
                className="figures-action-btn is-ai"
                onClick={handleAskFromNotice}
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>Ask assistant using redacted summary</span>
              </button>
              <Link className="figures-action-btn" href="/letters-and-rejects/">
                Open IRS letters &amp; reject codes
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* 2. Technical Issue Memo Drafter */}
      <section className="workbench-card" aria-labelledby="memo-heading">
        <div className="workbench-card-head">
          <div>
            <h2 id="memo-heading">
              <FileText size={18} aria-hidden="true" /> Zero-PII technical issue memo drafter
            </h2>
            <p>
              Generates a structured, exportable Markdown memo combining your active household facts,
              Form 1040 computation, active publication corrections, and verified federal authorities.
              Works deterministically with zero external LLM calls required.
            </p>
          </div>
        </div>

        <form className="memo-form" onSubmit={handleDraftMemo}>
          <div className="rule-sim-fields">
            <div className="rule-sim-field">
              <label htmlFor="memo-title">Memo title (optional)</label>
              <input
                id="memo-title"
                className="input"
                type="text"
                placeholder="e.g., TY 2025 CP3219A Tax Court Deadline Review"
                value={issueTitle}
                onChange={(e) => setIssueTitle(e.target.value)}
              />
            </div>
            <div className="rule-sim-field">
              <label htmlFor="memo-notice">Notice or reject code (optional)</label>
              <input
                id="memo-notice"
                className="input"
                type="text"
                placeholder="e.g., CP3219A or F8962-070"
                value={noticeCode}
                onChange={(e) => setNoticeCode(e.target.value)}
              />
            </div>
            <div className="rule-sim-field">
              <label htmlFor="memo-rule">Primary rule focus</label>
              <select
                id="memo-rule"
                className="input"
                value={focusRuleId}
                onChange={(e) => setFocusRuleId(e.target.value as RuleId | "")}
              >
                <option value="">Auto-select from active facts</option>
                {ruleCatalog.length > 0 ? (
                  ruleCatalog.map((rule) => (
                    <option key={rule.id} value={rule.id}>
                      {rule.title}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="vita_scope">VITA / TCE intake scope</option>
                    <option value="standard_deduction">Standard deduction &amp; age 65+</option>
                    <option value="eitc">Earned Income Tax Credit (EITC)</option>
                    <option value="ctc">Child Tax Credit &amp; ODC</option>
                    <option value="social_security">Taxable Social Security</option>
                    <option value="spt_residency">Substantial Presence Test</option>
                    <option value="hardship_fpl">Hardship &amp; 250% FPL</option>
                    <option value="tax_court_post_filing">Tax Court &amp; deficiency</option>
                    <option value="schedule_1a">Schedule 1-A deductions (tips, OT, car loan, senior)</option>
                    <option value="schedule_c_se">Schedule C scope, mileage &amp; SE tax</option>
                    <option value="education_credits">Education credits (AOTC / LLC, Form 8863)</option>
                    <option value="aca_ptc">ACA Form 8962 &amp; 400% FPL cliff</option>
                    <option value="pension_1099r">1099-R Simplified Method (Pub. 575)</option>
                    <option value="filing_status">Filing status decision tree</option>
                    <option value="dependent_qualifier">Dependent qualifier (QC / QR)</option>
                    <option value="prwora_credits">PRWORA / T.D. 10064 credit matrix</option>
                    <option value="refund_deadlines">IRC 6511 refund &amp; e-file deadlines</option>
                    <option value="w4_withholding">Form W-4 Step 3 withholding</option>
                  </>
                )}
              </select>
            </div>
            <div className="rule-sim-field">
              <label htmlFor="memo-year">Tax year</label>
              <select
                id="memo-year"
                className="input"
                value={memoYear}
                onChange={(e) => setMemoYear(Number(e.target.value))}
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    TY {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {memoError && (
            <div className="alert alert-warn" role="alert">
              {memoError}
            </div>
          )}

          <div className="rule-sim-submit-row">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={drafting}
              data-testid="button-draft-memo"
            >
              <FileText size={15} aria-hidden="true" />
              <span>{drafting ? "Drafting memo…" : "Draft structured memo"}</span>
            </button>
          </div>
        </form>

        {memo && (
          <div className="memo-output" data-testid="memo-output">
            <div className="memo-output-head">
              <div>
                <h3>{memo.title}</h3>
                <p>{memo.shortConclusion}</p>
              </div>
              <button type="button" className="figures-action-btn" onClick={handleCopyMemo}>
                {copiedMemo ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>{copiedMemo ? "Copied Markdown" : "Copy Markdown"}</span>
              </button>
            </div>
            <pre className="memo-markdown-pre">{memo.markdown}</pre>
          </div>
        )}
      </section>

      {/* 3. Federal Legal Authority & Citator Index */}
      <section className="workbench-card" aria-labelledby="authorities-heading">
        <div className="workbench-card-head">
          <div>
            <h2 id="authorities-heading">
              <Scale size={18} aria-hidden="true" /> Federal legal authority &amp; citator index
            </h2>
            <p>
              {authoritiesQuery.data?.scopeDisclosure ??
                "Search curated Title 26 IRC sections, U.S. Supreme Court, Appellate, and Tax Court opinions, Treasury Decisions, Rev. Procs, and IRS Publications."}
            </p>
          </div>
        </div>

        <div className="authority-filter-row">
          <div className="authority-search-wrap">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              className="input"
              aria-label="Search federal tax authorities"
              placeholder="Search citation, case, topic (e.g., Boechler, 6213, EITC, 86)…"
              value={authQuery}
              onChange={(e) => setAuthQuery(e.target.value)}
            />
          </div>
          <select
            className="input authority-type-select"
            aria-label="Filter by authority type"
            value={authType}
            onChange={(e) => setAuthType(e.target.value)}
          >
            {AUTHORITY_FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        {authoritiesQuery.data && (
          <ul className="authority-list" data-testid="authority-list">
            {authoritiesQuery.data.authorities.map(({ entry, typeLabel, matchingParameters, correctionCount }) => {
              const href = safeHttpsHref(entry.url);
              return (
                <li key={entry.id} className="authority-item">
                  <div className="authority-item-top">
                    <span className="authority-type-tag">{typeLabel}</span>
                    <span className="authority-status-tag">{entry.status}</span>
                    {correctionCount > 0 && (
                      <Link className="authority-errata-tag" href="/errata/">
                        {correctionCount} active errata
                      </Link>
                    )}
                  </div>
                  <h3>{entry.citation}</h3>
                  <p className="authority-title">{entry.title}</p>
                  <p>{entry.summary}</p>
                  <p className="authority-holding">
                    <strong>Key rule / holding:</strong> {entry.keyHoldingOrRule}
                  </p>
                  {matchingParameters.length > 0 && (
                    <div className="authority-params">
                      {matchingParameters.map((mp) => (
                        <span key={`${mp.parameterKey}-${mp.taxYear}`} className="authority-param-chip">
                          TY {mp.taxYear}: {mp.label} = <strong>{mp.valueText}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="chat-source-links">
                    {href && (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        Primary source <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    )}
                    {entry.relatedRuleIds[0] && (
                      <Link href={`/assistant/?mode=simulator&rule=${entry.relatedRuleIds[0]}`}>
                        Test rule proof
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
            {authoritiesQuery.data.authorities.length === 0 && (
              <li className="authority-empty">No matching federal authorities for that query.</li>
            )}
          </ul>
        )}
      </section>
    </div>
  );
}
