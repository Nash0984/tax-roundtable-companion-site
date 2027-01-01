import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  containsPersonalDetails,
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
} from "@/privacy/find-taxpayer-id-numbers";
import {
  formatApiError,
  streamGroundedAssistant,
  useSiteData,
  type AssistantAnswerData,
  type AssistantEvidenceItemData,
  type AssistantSourceScope,
  type RuleEvaluationTrace,
} from "@/lib/site-data";

export interface ChatTurn {
  id: string;
  question: string;
  stage: "retrieving" | "generating" | "done" | "error";
  streamedText: string;
  evidence: AssistantEvidenceItemData[];
  ruleTrace: RuleEvaluationTrace | null;
  response: AssistantAnswerData | null;
  errorMessage?: string;
}

interface AssistantContextValue {
  turns: ChatTurn[];
  isStreaming: boolean;
  warning: string;
  selectedYear: number | undefined;
  sourceScope: AssistantSourceScope;
  drawerOpen: boolean;
  setSelectedYear: (year: number | undefined) => void;
  setSourceScope: (scope: AssistantSourceScope) => void;
  setDrawerOpen: (open: boolean) => void;
  clearTurns: () => void;
  stopStreaming: () => void;
  askQuestion: (question: string) => Promise<boolean>;
  openWithQuestion: (question: string, autoSend?: boolean) => void;
  draftQuestion: string;
  setDraftQuestion: (value: string) => void;
}

const AssistantContext = createContext<AssistantContextValue | null>(null);

export function AssistantProvider({ children }: { children: ReactNode }) {
  const { data } = useSiteData();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [warning, setWarning] = useState("");
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined);
  const [sourceScope, setSourceScope] = useState<AssistantSourceScope>("all");
  const [yearInitialized, setYearInitialized] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draftQuestion, setDraftQuestion] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const turnsRef = useRef<ChatTurn[]>(turns);
  turnsRef.current = turns;

  useEffect(() => {
    if (!yearInitialized && data?.activeTaxYear) {
      setSelectedYear(data.activeTaxYear);
      setYearInitialized(true);
    }
  }, [data?.activeTaxYear, yearInitialized]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const clearTurns = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setWarning("");
    setTurns([]);
  }, []);

  const askQuestion = useCallback(
    async (rawQuestion: string): Promise<boolean> => {
      const text = rawQuestion.trim();
      if (!text || isStreaming) return false;

      const priorHistory = turnsRef.current
        .filter((t) => t.stage === "done" && t.response?.status === "verified_answer" && t.response.answer)
        .slice(-2)
        .map((t) => ({
          question: t.question.slice(0, 400),
          answer: (t.response?.answer ?? "").slice(0, 1200),
        }));

      if (
        containsPersonalDetails(text) ||
        priorHistory.some(
          (turn) =>
            containsPersonalDetails(turn.question) || containsPersonalDetails(turn.answer),
        )
      ) {
        setWarning(ASSISTANT_PRIVACY_BLOCKED_MESSAGE);
        return false;
      }

      setWarning("");
      setDraftQuestion("");
      setIsStreaming(true);

      const turnId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setTurns((prev) => [
        ...prev,
        {
          id: turnId,
          question: text,
          stage: "retrieving",
          streamedText: "",
          evidence: [],
          ruleTrace: null,
          response: null,
        },
      ]);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await streamGroundedAssistant(
          {
            question: text,
            taxYear: selectedYear,
            sourceScope,
            history: priorHistory.length > 0 ? priorHistory : undefined,
          },
          {
            onStage: (stage) => {
              setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, stage } : t)));
            },
            onEvidence: (evidence) => {
              setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, evidence } : t)));
            },
            onRuleTrace: (ruleTrace) => {
              setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, ruleTrace } : t)));
            },
            onDelta: (delta) => {
              setTurns((prev) =>
                prev.map((t) =>
                  t.id === turnId
                    ? { ...t, stage: "generating", streamedText: t.streamedText + delta }
                    : t,
                ),
              );
            },
            onDone: (response) => {
              setTurns((prev) =>
                prev.map((t) =>
                  t.id === turnId
                    ? {
                        ...t,
                        stage: "done",
                        evidence: response.evidence,
                        ruleTrace: response.ruleTrace ?? t.ruleTrace,
                        response,
                        streamedText: response.answer ?? t.streamedText,
                      }
                    : t,
                ),
              );
            },
          },
          controller.signal,
        );
      } catch (err) {
        if (controller.signal.aborted) {
          setTurns((prev) =>
            prev.map((t) =>
              t.id === turnId
                ? {
                    ...t,
                    stage: "done",
                    errorMessage: t.streamedText ? undefined : "Stopped.",
                  }
                : t,
            ),
          );
        } else {
          const apiError = formatApiError(err, "assistant");
          if (apiError.code === "PRIVACY_BLOCKED") {
            setTurns((prev) => prev.filter((t) => t.id !== turnId));
            setWarning(apiError.message);
            return false;
          }
          if (apiError.code === "PRIVACY_SCREENING_UNAVAILABLE") {
            setTurns((prev) => prev.filter((t) => t.id !== turnId));
            setDraftQuestion(text);
            setWarning(apiError.message);
            return false;
          }
          setTurns((prev) =>
            prev.map((t) =>
              t.id === turnId ? { ...t, stage: "error", errorMessage: apiError.message } : t,
            ),
          );
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
      }
      return true;
    },
    [isStreaming, selectedYear, sourceScope],
  );

  const openWithQuestion = useCallback(
    (q: string, autoSend = true) => {
      setDrawerOpen(true);
      if (autoSend) {
        void askQuestion(q);
      } else {
        setDraftQuestion(q);
      }
    },
    [askQuestion],
  );

  return (
    <AssistantContext.Provider
      value={{
        turns,
        isStreaming,
        warning,
        selectedYear,
        sourceScope,
        drawerOpen,
        setSelectedYear,
        setSourceScope,
        setDrawerOpen,
        clearTurns,
        stopStreaming,
        askQuestion,
        openWithQuestion,
        draftQuestion,
        setDraftQuestion,
      }}
    >
      {children}
    </AssistantContext.Provider>
  );
}

export function useAssistantChat(): AssistantContextValue {
  const ctx = useContext(AssistantContext);
  if (!ctx) {
    throw new Error("useAssistantChat must be used within AssistantProvider");
  }
  return ctx;
}
