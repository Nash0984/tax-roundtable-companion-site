import { Router, type IRouter, type Response } from "express";
import { NeonNotConfiguredError } from "@workspace/db/neon";
import {
  AskAssistantBody,
  AskAssistantResponse,
  GetAssistantStatusResponse,
  SearchCorpusQueryParams,
  SearchCorpusResponse,
} from "@workspace/api-zod";
import { containsPersonalDetails } from "../lib/privacy";
import {
  resolveConfiguredLlmProvider,
  SUPPORTED_LLM_PROVIDERS,
} from "../lib/llm-provider";
import {
  getAssistantCorpusSummary,
  retrieveGroundedEvidence,
} from "../lib/assistant-retrieval";
import {
  buildGroundedPrompt,
  verifyGroundedAnswer,
} from "../lib/assistant-verification";

const router: IRouter = Router();

const EMPTY_VERIFICATION = {
  passed: false,
  checkedFigures: [] as string[],
  unverifiedFigures: [] as string[],
  unknownCitations: [] as string[],
  failedQuotes: [] as string[],
  citationCount: 0,
};

function handleAssistantDbError(res: Response, err: unknown): void {
  if (err instanceof NeonNotConfiguredError) {
    res.status(503).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  res.status(503).json({
    error: "Could not read tax rules and reference sources from the database.",
    code: "DB_ERROR",
  });
}

router.get("/search", async (req, res): Promise<void> => {
  const parsed = SearchCorpusQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please enter a search query between 1 and 500 characters.",
      code: "INVALID_QUERY",
    });
    return;
  }

  const query = parsed.data.q.trim();
  if (!query) {
    res.status(400).json({
      error: "Please enter a search query first.",
      code: "INVALID_QUERY",
    });
    return;
  }

  if (containsPersonalDetails(query)) {
    req.log.warn({ code: "PRIVACY_BLOCKED" }, "Search rejected query containing personal details");
    res.status(422).json({
      error:
        "This looks like an SSN, ITIN, EIN, email address, or phone number. Remove personal details before searching.",
      code: "PRIVACY_BLOCKED",
    });
    return;
  }

  try {
    const limit = parsed.data.limit ?? 15;
    const { evidence } = await retrieveGroundedEvidence(query, parsed.data.taxYear, limit);
    const payload = SearchCorpusResponse.parse({
      query,
      taxYear: parsed.data.taxYear ?? null,
      total: evidence.length,
      results: evidence,
    });
    res.json(payload);
  } catch (err) {
    req.log.error({ err }, "Failed to execute unified search");
    handleAssistantDbError(res, err);
  }
});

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
      embeddingProviderConfigured: summary.embeddingProviderConfigured,
      embeddingModel: summary.embeddingModel,
      pgvectorEnabled: summary.pgvectorEnabled,
    });
    res.json(payload);
  } catch (err) {
    req.log.error({ err }, "Failed to read assistant status");
    handleAssistantDbError(res, err);
  }
});

router.post("/assistant/ask", async (req, res): Promise<void> => {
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

  if (containsPersonalDetails(question)) {
    req.log.warn({ code: "PRIVACY_BLOCKED" }, "Assistant rejected question containing personal details");
    res.status(422).json({
      error:
        "This looks like an SSN, ITIN, EIN, email address, or phone number. Remove personal details before asking.",
      code: "PRIVACY_BLOCKED",
    });
    return;
  }

  let evidence;
  try {
    const retrieved = await retrieveGroundedEvidence(question, parsed.data.taxYear, 6);
    evidence = retrieved.evidence;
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
        "No LLM provider credential is configured in server secrets yet. Showing the matched effective-dated tax parameters and verified sources directly instead of generating an answer.",
      verification: EMPTY_VERIFICATION,
      evidence,
    });
    res.json(payload);
    return;
  }

  let rawAnswer: string;
  try {
    const prompt = buildGroundedPrompt(question, evidence);
    rawAnswer = await provider.generate({
      system: prompt.system,
      user: prompt.user,
      maxOutputTokens: 1200,
      temperature: 0,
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
    });
    res.json(payload);
    return;
  }

  const verification = verifyGroundedAnswer(rawAnswer, evidence, question);
  if (!verification.passed) {
    req.log.warn(
      {
        providerId: provider.id,
        unknownCitations: verification.unknownCitations.length,
        unverifiedFigures: verification.unverifiedFigures.length,
        failedQuotes: verification.failedQuotes.length,
        citationCount: verification.citationCount,
      },
      "Model response failed deterministic citation/figure verification",
    );
    const payload = AskAssistantResponse.parse({
      status: "verification_failed",
      answer: null,
      providerId: provider.id,
      message:
        "The generated answer failed deterministic citation, figure, or quotation checks, so it was withheld. Review the matched tax parameters and verified sources below.",
      verification,
      evidence,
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
  });
  res.json(payload);
});

export default router;
