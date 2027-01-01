import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";
import * as Haptics from "expo-haptics";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { streamAssistantAnswer, type AssistantCitation } from "@/lib/roundtable-api";
import {
  AssistantRequestError,
  buildVerifiedAssistantHistory,
} from "@/lib/assistant-stream";
import { useRoundtable } from "@/lib/roundtable-context";
import {
  containsPersonalDetails,
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
  PERSONAL_DETAILS_GUIDANCE,
} from "@workspace/api-zod/privacy";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  evidence?: AssistantCitation[];
  verified?: boolean;
}

let msgCounter = 0;
function nextId() {
  msgCounter += 1;
  return `m-${Date.now()}-${msgCounter}`;
}

export default function AssistantScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { pendingQuestion, consumePendingQuestion, data } = useRoundtable();
  const activeYear = data?.activeTaxYear ?? new Date().getFullYear();
  const seasonYears = (data?.taxSeasons ?? [])
    .map((s) => s.taxYear)
    .filter((yr) => yr <= activeYear)
    .sort((a, b) => b - a);
  const availableYears = seasonYears.length > 0 ? seasonYears : [activeYear, activeYear - 1];
  const liveStarters = (data?.prompts ?? [])
    .filter((p) => p.placement === "assistant_starter" && p.label.trim().length > 0)
    .map((p) => p.label);
  const starters = liveStarters;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [taxYear, setTaxYear] = useState<number | undefined>(activeYear);
  const [isStreaming, setIsStreaming] = useState(false);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (data?.activeTaxYear) setTaxYear(data.activeTaxYear);
  }, [data?.activeTaxYear]);

  const sendQuestion = async (raw: string) => {
    const text = raw.trim();
    if (!text || isStreaming) return;

    const safeHistory = buildVerifiedAssistantHistory(messages);
    if (
      containsPersonalDetails(text) ||
      safeHistory.some(
        (turn) =>
          containsPersonalDetails(turn.question) || containsPersonalDetails(turn.answer),
      )
    ) {
      setInput(text);
      setPrivacyError(ASSISTANT_PRIVACY_BLOCKED_MESSAGE);
      return;
    }

    setPrivacyError(null);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const userMsg: ChatMessage = { id: nextId(), role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let assistantId: string | null = null;
    let accumulated = "";

    try {
      const result = await streamAssistantAnswer({
        question: text,
        taxYear,
        history: safeHistory,
        signal: controller.signal,
        onDelta: (delta) => {
          accumulated += delta;
          if (!assistantId) {
            assistantId = nextId();
            const id = assistantId;
            setMessages((prev) => [...prev, { id, role: "assistant", content: accumulated }]);
          } else {
            const id = assistantId;
            setMessages((prev) =>
              prev.map((m) => (m.id === id ? { ...m, content: accumulated } : m)),
            );
          }
        },
        onEvidence: (ev) => {
          if (assistantId) {
            const id = assistantId;
            setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, evidence: ev } : m)));
          }
        },
      });

      const finalText = result.answer || result.message || "No verified answer available.";
      const verified = result.status === "verified_answer" && Boolean(result.answer);
      if (!assistantId) {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: "assistant", content: finalText, evidence: result.evidence, verified },
        ]);
      } else {
        const id = assistantId;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === id ? { ...m, content: finalText, evidence: result.evidence, verified } : m,
          ),
        );
      }
    } catch (err) {
      if (err instanceof AssistantRequestError && err.code === "PRIVACY_BLOCKED") {
        setMessages((prev) => prev.filter((message) => message.id !== userMsg.id));
        setPrivacyError(err.message);
        return;
      }
      if (
        err instanceof AssistantRequestError &&
        err.code === "PRIVACY_SCREENING_UNAVAILABLE"
      ) {
        setMessages((prev) => prev.filter((message) => message.id !== userMsg.id));
        setInput(text);
        setPrivacyError(err.message);
        return;
      }
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Stopped."
          : err instanceof Error
            ? err.message
            : "Could not reach the Tax law assistant.";
      setMessages((prev) => [...prev, { id: nextId(), role: "assistant", content: msg }]);
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  useEffect(() => {
    if (!pendingQuestion || isStreaming) return;
    const q = consumePendingQuestion();
    if (q) void sendQuestion(q);
  }, [pendingQuestion, isStreaming, consumePendingQuestion]);

  const topPad = Platform.OS === "web" ? 67 : insets.top + 10;
  const reversed = [...messages].reverse();

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background, paddingTop: topPad }]}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      <View style={[styles.headerRow, { borderBottomColor: colors.border }]}>
        <Text style={[styles.heading, { color: colors.foreground }]}>Tax law assistant</Text>
        <View style={styles.yearRow}>
          {availableYears.map((yr) => (
            <Pressable
              key={yr}
              onPress={() => setTaxYear(yr)}
              style={[
                styles.yearPill,
                {
                  backgroundColor: taxYear === yr ? colors.primary : colors.card,
                  borderColor: taxYear === yr ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.yearText,
                  { color: taxYear === yr ? colors.primaryForeground : colors.foreground },
                ]}
              >
                TY {yr}
              </Text>
            </Pressable>
          ))}
          {messages.length > 0 && !isStreaming && (
            <Pressable
              onPress={() => {
                setMessages([]);
                setPrivacyError(null);
              }}
              hitSlop={8}
              style={styles.clearBtn}
              accessibilityRole="button"
              accessibilityLabel="Clear conversation"
            >
              <Feather name="rotate-ccw" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
      </View>

      {messages.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
            <Feather name="book-open" size={24} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            Cited IRS tax-law answers
          </Text>
          <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
            {PERSONAL_DETAILS_GUIDANCE}
          </Text>
          {starters.length > 0 && (
            <View style={styles.starterList}>
              {starters.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => void sendQuestion(s)}
                  style={[
                    styles.starterCard,
                    { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius },
                  ]}
                >
                  <Text style={[styles.starterText, { color: colors.foreground }]}>{s}</Text>
                  <Feather name="arrow-up-right" size={16} color={colors.accent} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : (
        <FlatList
          data={reversed}
          inverted
          keyExtractor={(item) => item.id}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chatList}
          ListHeaderComponent={
            isStreaming ? (
              <View style={styles.typingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.typingText, { color: colors.mutedForeground }]}>
                  Checking IRS sources…
                </Text>
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.bubble,
                item.role === "user"
                  ? [styles.userBubble, { backgroundColor: colors.primary }]
                  : [styles.botBubble, { backgroundColor: colors.card, borderColor: colors.border }],
              ]}
            >
              <Text
                style={[
                  styles.bubbleText,
                  { color: item.role === "user" ? colors.primaryForeground : colors.foreground },
                ]}
              >
                {item.content}
              </Text>
              {item.evidence && item.evidence.length > 0 && (
                <View style={styles.evRow}>
                  {item.evidence.slice(0, 4).map((ev) => (
                    <View key={ev.label} style={[styles.evChip, { backgroundColor: colors.secondary }]}>
                      <Text style={[styles.evText, { color: colors.primary }]} numberOfLines={1}>
                        {ev.label} · {ev.title}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        />
      )}

      {privacyError && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          style={[styles.privacyError, { color: colors.destructive, borderColor: colors.border }]}
        >
          {privacyError}
        </Text>
      )}
      <View
        style={[
          styles.composerWrap,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            paddingBottom: Platform.OS === "web" ? 96 : Math.max(insets.bottom, 12) + 74,
          },
        ]}
      >
        <TextInput
          ref={inputRef}
          testID="input-mobile-assistant"
          style={[
            styles.composerInput,
            { backgroundColor: colors.background, color: colors.foreground, borderColor: colors.border },
          ]}
          placeholder="Ask a tax-law or scope question…"
          placeholderTextColor={colors.mutedForeground}
          value={input}
          onChangeText={(value) => {
            setInput(value);
            setPrivacyError(null);
          }}
          accessibilityLabel="Ask a tax question"
          submitBehavior="newline"
          multiline
          maxLength={1500}
        />
        {isStreaming ? (
          <Pressable
            onPress={() => abortRef.current?.abort()}
            style={[styles.sendBtn, { backgroundColor: colors.destructive }]}
            accessibilityRole="button"
            accessibilityLabel="Stop response"
          >
            <Feather name="square" size={16} color={colors.destructiveForeground} />
          </Pressable>
        ) : (
          <Pressable
            testID="button-mobile-assistant-send"
            disabled={!input.trim()}
            onPress={() => {
              void sendQuestion(input);
              inputRef.current?.focus();
            }}
            accessibilityRole="button"
            accessibilityLabel="Send question"
            accessibilityState={{ disabled: !input.trim() }}
            style={[
              styles.sendBtn,
              { backgroundColor: colors.primary, opacity: input.trim() ? 1 : 0.45 },
            ]}
          >
            <Feather name="arrow-up" size={18} color={colors.primaryForeground} />
          </Pressable>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  heading: { fontSize: 20, fontFamily: "Inter_700Bold" },
  yearRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  yearPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  yearText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  clearBtn: { padding: 6 },
  emptyWrap: { flex: 1, padding: 20, justifyContent: "center", alignItems: "center", gap: 10 },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  emptySub: { fontSize: 13, textAlign: "center", fontFamily: "Inter_400Regular" },
  starterList: { width: "100%", gap: 10, marginTop: 12 },
  starterCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    padding: 14,
    borderWidth: 1,
  },
  starterText: { flex: 1, fontSize: 14, fontFamily: "Inter_500Medium", lineHeight: 19 },
  chatList: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  typingRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  typingText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  bubble: { padding: 13, borderRadius: 14, maxWidth: "90%", gap: 8 },
  userBubble: { alignSelf: "flex-end" },
  botBubble: { alignSelf: "flex-start", borderWidth: 1 },
  bubbleText: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  evRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  evChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, maxWidth: "100%" },
  evText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  composerWrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  privacyError: {
    marginHorizontal: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
});
