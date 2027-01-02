import { Router, type IRouter, type Request, type Response } from "express";
import { getNeonPool, NeonNotConfiguredError } from "@workspace/db/neon";
import {
  AskAssistantBody,
  AskAssistantResponse,
  DraftMemoBody,
  EvaluateHouseholdBody,
  EvaluateRuleBody,
  EvaluateRuleResponse,
  GetAssistantRulesResponse,
  GetAssistantStatusResponse,
  RunDslBody,
  StreamAssistantBody,
} from "@workspace/api-zod";
import {
  containsPersonalDetails,
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
  ASSISTANT_PRIVACY_SCREENING_UNAVAILABLE_MESSAGE,
} from "../lib/privacy";
import { assistantPersonNameDetector } from "../lib/presidio-person-name-detector";
import {
  resolveConfiguredLlmProvider,
  SUPPORTED_LLM_PROVIDERS,
} from "../lib/llm-provider";
import {
  getAssistantCorpusSummary,
  loadActiveTaxParametersAndYear,
  retrieveGroundedEvidence,
} from "../lib/assistant-retrieval";
import {
  generateCheckedAnswer,
  generateCheckedStreamAnswer,
  type CheckedAnswer,
} from "../lib/assistant-answer";
import {
  evaluateNeurosymbolicRuleById,
  RULE_CATALOG,
  type AssistantSourceScope,
  type RuleEvaluationTrace,
} from "../lib/neurosymbolic-rules";
import {
  evaluateHouseholdGraph,
  extractFactsFromConversation,
} from "../lib/household-fact-graph";
import { DSL_TEMPLATES, runDeclarativeDsl } from "../lib/declarative-rules-dsl";
import { searchFederalAuthorities } from "../lib/legal-authorities";
import { draftTechnicalMemo, type MemoCorrectionRef } from "../lib/memo-drafter";
import { assistantRateLimit } from "../middlewares/rate-limit";

const router: IRouter = Router();

const EMPTY_VERIFICATION = {
  passed: false,
  checkedFigures: [] as string[],
  unverifiedFigures: [] as string[],
  unknownCitations: [] as string[],
  failedQuotes: [] as string[],
  uncitedSentenceCount: 0,
  rejectionReasons: [] as string[],
  citationCount: 0,
};

const NOT_COVERED_MESSAGE =
  "The sources on this site do not answer that question. Check IRS.gov, or ask a site coordinator. The closest sources are below.";

async function allowAssistantInput(
  req: Request,
  res: Response,
  texts: string[],
): Promise<boolean> {
  if (texts.some(containsPersonalDetails)) {
    req.log.warn(
      { code: "PRIVACY_BLOCKED" },
      "Assistant rejected content containing personal details",
    );
    res.status(422).json({
      error: ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
      code: "PRIVACY_BLOCKED",
    });
    return false;
  }

  try {
    if (!(await assistantPersonNameDetector.detect(texts))) {
      return true;
    }
    req.log.warn(
      { code: "PRIVACY_BLOCKED" },
      "Assistant rejected content containing a likely person name",
    );
    res.status(422).json({
      error: ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
      code: "PRIVACY_BLOCKED",
    });
    return false;
  } catch {
    req.log.error(
      { code: "PRIVACY_SCREENING_UNAVAILABLE" },
      "Assistant request blocked because privacy screening failed",
    );
    res.status(503).json({
      error: ASSISTANT_PRIVACY_SCREENING_UNAVAILABLE_MESSAGE,
      code: "PRIVACY_SCREENING_UNAVAILABLE",
    });
    return false;
  }
}

function handleAssistantDbError(res: Response, err: unknown): void {
  if (err instanceof NeonNotConfiguredError) {
    res.status(503).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  res.status(503).json({
    error: "Current IRS and volunteer references could not be loaded. Try again shortly.",
    code: "DB_ERROR",
  });
}

router.get("/assistant/status", async (req, res): Promise<void> => {
  try {
    const provider = resolveConfiguredLlmProvider();
    const summary = await getAssistantCorpusSummary();
    const payload = GetAssistantStatusResponse.parse({
      providerConfigured: Boolean(provider),
      provider: provider?.provider ?? null,
      model: provider?.model ?? null,
      supportedProviders: [...SUPPORTED_LLM_PROVIDERS],
      rulesApiConnected: summary.rulesApiConnected,
      rulesSource: summary.rulesSource,
      activeTaxYear: summary.activeTaxYear,
      publishedGuidesCount: summary.publishedGuidesCount,
      verifiedCorrectionsCount: summary.verifiedCorrectionsCount,
      taxParametersCount: summary.taxParametersCount,
      ragChunksCount: summary.ragChunksCount,
      embeddedChunksCount: summary.embeddedChunksCount,
    });
    res.json(payload);
  } catch (err) {
    req.log.error({ err }, "Failed to read assistant status");
    handleAssistantDbError(res, err);
  }
});

router.get("/assistant/rules", async (req, res): Promise<void> => {
  try {
    const { activeTaxYear, taxYears } = await loadActiveTaxParametersAndYear();
    const payload = GetAssistantRulesResponse.parse({
      activeTaxYear,
      taxYears,
      rules: RULE_CATALOG as unknown as Record<string, unknown>[],
    });
    res.json(payload);
  } catch (err) {
    req.log.error({ err }, "Failed to load assistant rule catalog");
    handleAssistantDbError(res, err);
  }
});

router.post("/assistant/evaluate-rule", assistantRateLimit, async (req, res): Promise<void> => {
  const parsed = EvaluateRuleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please select a valid rule module and non-identifying inputs.",
      code: "INVALID_RULE_INPUT",
    });
    return;
  }

  const facts = parsed.data.facts ?? {};
  const textValues = Object.values(facts)
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  if (textValues.length > 0 && !(await allowAssistantInput(req, res, textValues))) {
    return;
  }

  try {
    const { activeTaxYear, taxParameters } = await loadActiveTaxParametersAndYear();
    const targetYear = parsed.data.taxYear ?? activeTaxYear;
    const ruleTrace = evaluateNeurosymbolicRuleById(
      parsed.data.ruleId,
      targetYear,
      taxParameters,
      facts,
    );
    const ruleMeta = RULE_CATALOG.find((item) => item.id === parsed.data.ruleId);
    const retrieved = ruleMeta
      ? await retrieveGroundedEvidence(ruleMeta.title, targetYear, 4, "all")
      : { evidence: [] };

    const payload = EvaluateRuleResponse.parse({
      ruleTrace,
      evidence: retrieved.evidence,
    });
    res.json(payload);
  } catch (err) {
    req.log.error({ err }, "Failed to evaluate neurosymbolic tax rule");
    handleAssistantDbError(res, err);
  }
});

router.post("/assistant/evaluate-household", assistantRateLimit, async (req, res): Promise<void> => {
  const parsed = EvaluateHouseholdBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please supply valid non-identifying household facts.",
      code: "INVALID_HOUSEHOLD_INPUT",
    });
    return;
  }

  const facts = parsed.data.facts ?? {};
  const textValues = Object.values(facts).filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0,
  );
  if (textValues.length > 0 && !(await allowAssistantInput(req, res, textValues))) {
    return;
  }

  try {
    const { activeTaxYear, taxParameters } = await loadActiveTaxParametersAndYear();
    const targetYear = parsed.data.taxYear ?? activeTaxYear;
    const evaluation = evaluateHouseholdGraph(targetYear, taxParameters, facts);
    res.json(evaluation);
  } catch (err) {
    req.log.error({ err }, "Failed to evaluate household fact graph");
    handleAssistantDbError(res, err);
  }
});

router.get("/assistant/dsl/templates", async (req, res): Promise<void> => {
  try {
    const { activeTaxYear, taxYears } = await loadActiveTaxParametersAndYear();
    res.json({
      activeTaxYear,
      taxYears,
      templates: DSL_TEMPLATES,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to load declarative DSL templates");
    handleAssistantDbError(res, err);
  }
});

router.post("/assistant/dsl/run", assistantRateLimit, async (req, res): Promise<void> => {
  const parsed = RunDslBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please provide valid rule source text (up to 12,000 characters).",
      code: "INVALID_DSL_INPUT",
    });
    return;
  }

  const stringInputs = Object.values(parsed.data.inputs ?? {}).filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0,
  );
  if (!(await allowAssistantInput(req, res, [parsed.data.source, ...stringInputs]))) {
    return;
  }

  try {
    const { activeTaxYear, taxParameters } = await loadActiveTaxParametersAndYear();
    const targetYear = parsed.data.taxYear ?? activeTaxYear;
    const result = runDeclarativeDsl(
      parsed.data.source,
      targetYear,
      taxParameters,
      parsed.data.inputs ?? {},
    );
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Failed to run declarative rules DSL");
    handleAssistantDbError(res, err);
  }
});

router.get("/assistant/authorities", async (req, res): Promise<void> => {
  const q = typeof req.query.q === "string" ? req.query.q.slice(0, 200) : "";
  const typeFilter = typeof req.query.type === "string" ? req.query.type.slice(0, 40) : "all";
  if (q && !(await allowAssistantInput(req, res, [q]))) {
    return;
  }

  try {
    const { taxParameters } = await loadActiveTaxParametersAndYear();
    let correctionPubs: { publicationLabel: string; count: number }[] = [];
    try {
      const pool = getNeonPool();
      const corrRes = await pool.query<{ publication_label: string; cnt: string }>(
        `SELECT publication_label, COUNT(*)::text AS cnt
           FROM pub_corrections
          WHERE show_on_site = true
          GROUP BY publication_label`,
      );
      correctionPubs = corrRes.rows.map((r) => ({
        publicationLabel: r.publication_label,
        count: Number(r.cnt) || 0,
      }));
    } catch {
      correctionPubs = [];
    }
    res.json(searchFederalAuthorities(q, typeFilter, taxParameters, correctionPubs));
  } catch (err) {
    req.log.error({ err }, "Failed to search federal authorities");
    handleAssistantDbError(res, err);
  }
});

router.post("/assistant/draft-memo", assistantRateLimit, async (req, res): Promise<void> => {
  const parsed = DraftMemoBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please supply valid non-identifying memo inputs.",
      code: "INVALID_MEMO_INPUT",
    });
    return;
  }

  const facts = parsed.data.facts ?? {};
  const screenTexts = [
    parsed.data.issueTitle ?? "",
    parsed.data.noticeCode ?? "",
    ...Object.values(facts).filter((v): v is string => typeof v === "string"),
  ].filter((t) => t.trim().length > 0);
  if (screenTexts.length > 0 && !(await allowAssistantInput(req, res, screenTexts))) {
    return;
  }

  try {
    const { activeTaxYear, taxParameters } = await loadActiveTaxParametersAndYear();
    const targetYear = parsed.data.taxYear ?? activeTaxYear;
    let corrections: MemoCorrectionRef[] = [];
    try {
      const pool = getNeonPool();
      const corrRes = await pool.query<{
        publication_label: string;
        page: string;
        status: string;
        what_to_do_instead: string;
      }>(
        `SELECT publication_label, page, status, what_to_do_instead
           FROM pub_corrections
          WHERE show_on_site = true AND tax_year = $1
          ORDER BY updated_at DESC
          LIMIT 8`,
        [targetYear],
      );
      corrections = corrRes.rows.map((r) => ({
        publication: r.publication_label,
        page: r.page,
        status: r.status,
        whatToDoInstead: r.what_to_do_instead,
      }));
    } catch {
      corrections = [];
    }

    const memo = draftTechnicalMemo({
      issueTitle: parsed.data.issueTitle ?? "",
      noticeCode: parsed.data.noticeCode,
      focusRuleId: parsed.data.focusRuleId,
      taxYear: targetYear,
      facts,
      params: taxParameters,
      corrections,
    });
    res.json(memo);
  } catch (err) {
    req.log.error({ err }, "Failed to draft technical memo");
    handleAssistantDbError(res, err);
  }
});

router.post("/assistant/ask", assistantRateLimit, async (req, res): Promise<void> => {
  const parsed = AskAssistantBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please enter a question between 1 and 1,500 characters.",
      code: "INVALID_QUESTION",
    });
    return;
  }

  const question = parsed.data.question.trim();
  if (!question) {
    res.status(400).json({
      error: "Please enter a question first.",
      code: "INVALID_QUESTION",
    });
    return;
  }

  const screenTexts = [
    question,
    ...Object.values(parsed.data.factState ?? {}).filter(
      (v): v is string => typeof v === "string" && v.trim().length > 0,
    ),
  ];
  if (!(await allowAssistantInput(req, res, screenTexts))) return;

  const sourceScope: AssistantSourceScope = parsed.data.sourceScope ?? "all";
  const extracted = extractFactsFromConversation(question, [], parsed.data.factState);
  let evidence;
  let ruleTrace: RuleEvaluationTrace | null = null;
  try {
    const retrieved = await retrieveGroundedEvidence(
      question,
      parsed.data.taxYear,
      8,
      sourceScope,
    );
    evidence = retrieved.evidence;
    if (extracted.primaryRuleId) {
      ruleTrace = evaluateNeurosymbolicRuleById(
        extracted.primaryRuleId,
        parsed.data.taxYear ?? retrieved.activeTaxYear,
        retrieved.taxParameters,
        extracted.facts,
        extracted.origins,
      );
    }
  } catch (err) {
    req.log.error({ err }, "Failed to retrieve grounded evidence");
    handleAssistantDbError(res, err);
    return;
  }

  if (evidence.length === 0) {
    const payload = AskAssistantResponse.parse({
      status: "no_matching_evidence",
      answer: null,
      providerId: null,
      message:
        "No verified tax parameter, rule, published guide, or Pub correction matched that question. Check the primary IRS source or ask a qualified site coordinator.",
      verification: EMPTY_VERIFICATION,
      evidence: [],
      ruleTrace,
      activeFacts: extracted.factEntries,
    });
    res.json(payload);
    return;
  }

  const provider = resolveConfiguredLlmProvider();
  if (!provider) {
    req.log.info(
      { evidenceCount: evidence.length, status: "provider_not_configured" },
      "Returned retrieved rules and sources without LLM synthesis",
    );
    const payload = AskAssistantResponse.parse({
      status: "provider_not_configured",
      answer: null,
      providerId: null,
      message:
        "Automated answers are unavailable right now. The matched tax parameters and verified sources are shown below instead.",
      verification: EMPTY_VERIFICATION,
      evidence,
      ruleTrace,
      activeFacts: extracted.factEntries,
    });
    res.json(payload);
    return;
  }

  let checked: CheckedAnswer;
  try {
    checked = await generateCheckedAnswer({
      question,
      taxYear: parsed.data.taxYear,
      evidence,
      generate: (request) => provider.generate(request),
    });
  } catch (err) {
    req.log.error({ err, providerId: provider.id }, "LLM provider call failed");
    const payload = AskAssistantResponse.parse({
      status: "provider_error",
      answer: null,
      providerId: provider.id,
      message:
        "The configured LLM provider could not generate a response right now. Showing the matched tax parameters and verified sources directly.",
      verification: EMPTY_VERIFICATION,
      evidence,
      ruleTrace,
    });
    res.json(payload);
    return;
  }

  const { answer: rawAnswer, verification } = checked;
  if (checked.notCovered) {
    res.json(
      AskAssistantResponse.parse({
        status: "no_matching_evidence",
        answer: null,
        providerId: provider.id,
        message: NOT_COVERED_MESSAGE,
        verification: EMPTY_VERIFICATION,
        evidence,
        ruleTrace,
      }),
    );
    return;
  }
  if (!verification.passed) {
    req.log.warn(
      {
        providerId: provider.id,
        attempts: checked.attempts,
        unknownCitations: verification.unknownCitations.length,
        unverifiedFigures: verification.unverifiedFigures.length,
        failedQuotes: verification.failedQuotes.length,
        uncitedSentenceCount: verification.uncitedSentenceCount,
        rejectionReasons: verification.rejectionReasons,
        unsupportedSentenceCount: verification.unsupportedSentenceCount,
        citationCount: verification.citationCount,
      },
      "Model response failed deterministic source-text verification",
    );
    const payload = AskAssistantResponse.parse({
      status: "verification_failed",
      answer: null,
      providerId: provider.id,
      message:
        "The answer did not pass our check against its sources, so it is not shown. The closest sources are below.",
      verification,
      evidence,
      ruleTrace,
    });
    res.json(payload);
    return;
  }

  req.log.info(
    {
      providerId: provider.id,
      evidenceCount: evidence.length,
      citationCount: verification.citationCount,
      checkedFiguresCount: verification.checkedFigures.length,
    },
    "Returned verified grounded assistant answer",
  );

  const payload = AskAssistantResponse.parse({
    status: "verified_answer",
    answer: rawAnswer,
    providerId: provider.id,
    message:
      "Grounded answer verified against retrieved tax parameters and approved sources.",
    verification,
    evidence,
    ruleTrace,
    activeFacts: extracted.factEntries,
  });
  res.json(payload);
});

router.post("/assistant/ask/stream", assistantRateLimit, async (req, res): Promise<void> => {
  const parsed = StreamAssistantBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please enter a question between 1 and 1,500 characters.",
      code: "INVALID_QUESTION",
    });
    return;
  }

  const question = parsed.data.question.trim();
  if (!question) {
    res.status(400).json({
      error: "Please enter a question first.",
      code: "INVALID_QUESTION",
    });
    return;
  }

  const history = parsed.data.history ?? [];
  const privacyScreeningTexts = [
    question,
    ...history.flatMap((turn) => [turn.question, turn.answer]),
    ...Object.values(parsed.data.factState ?? {}).filter(
      (v): v is string => typeof v === "string" && v.trim().length > 0,
    ),
  ];
  if (!(await allowAssistantInput(req, res, privacyScreeningTexts))) return;

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const abortController = new AbortController();
  let closed = false;
  res.on("close", () => {
    if (!res.writableEnded) {
      closed = true;
      abortController.abort();
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (closed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  sendEvent("stage", { stage: "retrieving" });

  const extracted = extractFactsFromConversation(question, history, parsed.data.factState);
  const retrievalQuery =
    history.length > 0 && question.split(/\s+/).length <= 8
      ? `${history[history.length - 1].question} ${question}`
      : question;
  const sourceScope: AssistantSourceScope = parsed.data.sourceScope ?? "all";

  let evidence;
  let ruleTrace: RuleEvaluationTrace | null = null;
  try {
    const retrieved = await retrieveGroundedEvidence(
      retrievalQuery,
      parsed.data.taxYear,
      8,
      sourceScope,
    );
    evidence = retrieved.evidence;
    if (extracted.primaryRuleId) {
      ruleTrace = evaluateNeurosymbolicRuleById(
        extracted.primaryRuleId,
        parsed.data.taxYear ?? retrieved.activeTaxYear,
        retrieved.taxParameters,
        extracted.facts,
        extracted.origins,
      );
    }
  } catch (err) {
    req.log.error({ err }, "Failed to retrieve grounded evidence during stream");
    const code = err instanceof NeonNotConfiguredError ? err.code : "DB_ERROR";
    const error =
      err instanceof NeonNotConfiguredError
        ? err.message
        : "Current IRS and volunteer references could not be loaded. Try again shortly.";
    sendEvent("error", { code, error });
    res.end();
    return;
  }

  sendEvent("evidence", { evidence });
  if (extracted.factEntries.length > 0) {
    sendEvent("fact_state", { activeFacts: extracted.factEntries });
  }
  if (ruleTrace) {
    sendEvent("rule_trace", { ruleTrace });
  }

  if (evidence.length === 0) {
    sendEvent(
      "done",
      AskAssistantResponse.parse({
        status: "no_matching_evidence",
        answer: null,
        providerId: null,
        message:
          "No verified tax parameter, rule, published guide, or Pub correction matched that question. Check the primary IRS source or ask a qualified site coordinator.",
        verification: EMPTY_VERIFICATION,
        evidence: [],
        ruleTrace,
        activeFacts: extracted.factEntries,
      }),
    );
    res.end();
    return;
  }

  const provider = resolveConfiguredLlmProvider();
  if (!provider) {
    sendEvent(
      "done",
      AskAssistantResponse.parse({
        status: "provider_not_configured",
        answer: null,
        providerId: null,
        message:
          "Automated answers are unavailable right now. The matched tax parameters and verified sources are shown below instead.",
        verification: EMPTY_VERIFICATION,
        evidence,
        ruleTrace,
        activeFacts: extracted.factEntries,
      }),
    );
    res.end();
    return;
  }

  sendEvent("stage", { stage: "generating", providerId: provider.id });

  let checked: CheckedAnswer;
  try {
    checked = await generateCheckedStreamAnswer({
      question,
      taxYear: parsed.data.taxYear,
      evidence,
      history,
      generateStream: (request, onDraftChunk) =>
        provider.generateStream(request, onDraftChunk, abortController.signal),
      retry: (request) => {
        if (closed) throw new Error("The reader left.");
        return provider.generate(request);
      },
      onVerifiedAnswer: (answer) => {
        if (!closed) sendEvent("delta", { text: answer });
      },
    });
  } catch (err) {
    if (closed) return;
    req.log.error({ err, providerId: provider.id }, "LLM provider stream call failed");
    sendEvent(
      "done",
      AskAssistantResponse.parse({
        status: "provider_error",
        answer: null,
        providerId: provider.id,
        message:
          "The configured LLM provider could not generate a response right now. Showing the matched tax parameters and verified sources directly.",
        verification: EMPTY_VERIFICATION,
        evidence,
        ruleTrace,
      }),
    );
    res.end();
    return;
  }

  if (closed) return;

  const { answer: rawAnswer, verification } = checked;
  if (checked.notCovered) {
    sendEvent(
      "done",
      AskAssistantResponse.parse({
        status: "no_matching_evidence",
        answer: null,
        providerId: provider.id,
        message: NOT_COVERED_MESSAGE,
        verification: EMPTY_VERIFICATION,
        evidence,
        ruleTrace,
      }),
    );
    res.end();
    return;
  }
  if (!verification.passed) {
    req.log.warn(
      {
        providerId: provider.id,
        attempts: checked.attempts,
        unknownCitations: verification.unknownCitations.length,
        unverifiedFigures: verification.unverifiedFigures.length,
        failedQuotes: verification.failedQuotes.length,
        uncitedSentenceCount: verification.uncitedSentenceCount,
        rejectionReasons: verification.rejectionReasons,
        unsupportedSentenceCount: verification.unsupportedSentenceCount,
        citationCount: verification.citationCount,
      },
      "Streamed model response failed deterministic source-text verification",
    );
    sendEvent(
      "done",
      AskAssistantResponse.parse({
        status: "verification_failed",
        answer: null,
        providerId: provider.id,
        message:
          "The answer did not pass our check against its sources, so it is not shown. The closest sources are below.",
        verification,
        evidence,
        ruleTrace,
      }),
    );
    res.end();
    return;
  }

  sendEvent(
    "done",
    AskAssistantResponse.parse({
      status: "verified_answer",
      answer: rawAnswer,
      providerId: provider.id,
      message:
        "Grounded answer verified against retrieved tax parameters and approved sources.",
      verification,
      evidence,
      ruleTrace,
      activeFacts: extracted.factEntries,
    }),
  );
  res.end();
});

export default router;
