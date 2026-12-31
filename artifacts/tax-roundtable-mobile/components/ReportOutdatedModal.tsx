import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";
import { submitMobileErrataReport } from "@/lib/roundtable-api";
import {
  containsPersonalDetails,
  PERSONAL_DETAILS_BLOCKED_MESSAGE,
} from "@workspace/api-zod/privacy";

export interface ReportTarget {
  publication: string;
  page: string;
  initialNote: string;
  sourceUrl?: string;
}

export function ReportOutdatedModal({
  target,
  onClose,
}: {
  target: ReportTarget | null;
  onClose: () => void;
}) {
  const colors = useColors();
  const [whatIsWrong, setWhatIsWrong] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setWhatIsWrong(target.initialNote);
      setSourceUrl(target.sourceUrl && target.sourceUrl.startsWith("https://") ? target.sourceUrl : "");
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [target]);

  if (!target) return null;

  const handleSubmit = async () => {
    const trimmed = whatIsWrong.trim();
    if (trimmed.length < 5) {
      setErrorMsg("Describe what changed or looks outdated (at least 5 characters).");
      return;
    }
    if (containsPersonalDetails(`${target.publication} ${target.page} ${trimmed} ${sourceUrl}`)) {
      setErrorMsg(PERSONAL_DETAILS_BLOCKED_MESSAGE);
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await submitMobileErrataReport({
        publication: target.publication.slice(0, 120),
        page: target.page.slice(0, 40),
        whatIsWrong: trimmed.slice(0, 1500),
        primarySourceUrl: sourceUrl.trim().startsWith("https://") ? sourceUrl.trim() : "",
      });
      if (Platform.OS !== "web") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setSuccessMsg(result.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save report. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={Boolean(target)} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={[styles.title, { color: colors.foreground }]}>Report outdated info</Text>
              <Text style={[styles.subtitle, { color: colors.mutedForeground }]} numberOfLines={1}>
                {target.publication}
                {target.page ? ` · ${target.page}` : ""}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close report form">
              <Feather name="x" size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            <View style={[styles.privacyBox, { backgroundColor: colors.muted }]}>
              <Feather name="shield" size={14} color={colors.primary} />
              <Text style={[styles.privacyText, { color: colors.mutedForeground }]}>
                Sent to the moderator errata queue for IRS source review. Do not enter taxpayer
                names, SSNs, or contact details.
              </Text>
            </View>

            {successMsg ? (
              <View style={[styles.banner, { backgroundColor: colors.successBg }]}>
                <Text style={[styles.bannerText, { color: colors.successText }]}>{successMsg}</Text>
              </View>
            ) : (
              <>
                {errorMsg && (
                  <View style={[styles.banner, { backgroundColor: colors.warnBg }]}>
                    <Text style={[styles.bannerText, { color: colors.warnText }]}>{errorMsg}</Text>
                  </View>
                )}

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.foreground }]}>
                    What changed or needs updating?
                  </Text>
                  <TextInput
                    testID="input-mobile-report-details"
                    style={[
                      styles.textarea,
                      {
                        backgroundColor: colors.input,
                        borderColor: colors.border,
                        color: colors.foreground,
                      },
                    ]}
                    multiline
                    numberOfLines={4}
                    maxLength={1500}
                    value={whatIsWrong}
                    onChangeText={setWhatIsWrong}
                    placeholder="Describe the updated TaxSlayer path, IRS figure, or Pub page…"
                    placeholderTextColor={colors.mutedForeground}
                    textAlignVertical="top"
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.foreground }]}>
                    IRS source link (optional https://)
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.input,
                        borderColor: colors.border,
                        color: colors.foreground,
                      },
                    ]}
                    value={sourceUrl}
                    onChangeText={setSourceUrl}
                    placeholder="https://www.irs.gov/…"
                    placeholderTextColor={colors.mutedForeground}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                  />
                </View>
              </>
            )}

            <View style={styles.footer}>
              <Pressable
                onPress={onClose}
                style={[styles.btn, { borderColor: colors.border }]}
                disabled={submitting}
              >
                <Text style={[styles.btnText, { color: colors.foreground }]}>
                  {successMsg ? "Done" : "Cancel"}
                </Text>
              </Pressable>
              {!successMsg && (
                <Pressable
                  testID="button-mobile-submit-report"
                  onPress={handleSubmit}
                  style={[
                    styles.btn,
                    styles.btnPrimary,
                    { backgroundColor: colors.primary, borderColor: colors.primary },
                  ]}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={colors.primaryForeground} />
                  ) : (
                    <Text style={[styles.btnText, { color: colors.primaryForeground }]}>
                      Send to moderators
                    </Text>
                  )}
                </Pressable>
              )}
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.55)",
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    maxHeight: "88%",
    paddingBottom: 24,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    gap: 12,
  },
  headerText: { flex: 1, gap: 2 },
  title: { fontSize: 17, fontFamily: "Inter_700Bold" },
  subtitle: { fontSize: 12, fontFamily: "Inter_500Medium" },
  body: { paddingHorizontal: 18, gap: 14, paddingBottom: 8 },
  privacyBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 10,
    borderRadius: 10,
  },
  privacyText: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 17 },
  banner: { padding: 12, borderRadius: 10 },
  bannerText: { fontSize: 13, fontFamily: "Inter_500Medium", lineHeight: 19 },
  field: { gap: 6 },
  label: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  textarea: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    minHeight: 100,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  footer: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 4 },
  btn: {
    paddingHorizontal: 16,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimary: { minWidth: 150 },
  btnText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
