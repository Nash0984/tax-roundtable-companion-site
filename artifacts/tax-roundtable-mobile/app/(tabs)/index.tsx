import React from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { buildWebToolUrl } from "@/lib/mobile-lookup";
import { getApiBaseUrl, getApiEnvironmentInfo } from "@/lib/roundtable-api";
import { useRoundtable } from "@/lib/roundtable-context";
import { useTheme } from "@/lib/theme-context";
import type { ThemePreference } from "@/lib/theme-preference";

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function FieldHomeScreen() {
  const colors = useColors();
  const { preference, setPreference } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const apiEnv = getApiEnvironmentInfo();
  const { data, isLoading, isRefreshing, isOfflineCache, error, refresh, askInAssistant } =
    useRoundtable();
  const activeYear = data?.activeTaxYear ?? new Date().getFullYear();

  const topPad = Platform.OS === "web" ? 67 : insets.top + 12;

  const go = (path: "/(tabs)/rejects" | "/(tabs)/figures" | "/(tabs)/assistant") => {
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(path);
  };

  const openWebTool = (path: "/prwora/" | "/tools/" | "/handouts/") => {
    const url = buildWebToolUrl(getApiBaseUrl(), path);
    if (!url) return;
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void WebBrowser.openBrowserAsync(url);
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topPad, paddingBottom: 110 }]}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={colors.primary} />
      }
    >
      <View style={[styles.hero, { backgroundColor: colors.primary, borderRadius: colors.radius + 4 }]}>
        <View style={styles.heroTopRow}>
          <View style={styles.seasonPill}>
            <Text style={styles.seasonPillText}>
              Tax Year {activeYear} Field Guide
            </Text>
          </View>
          {isOfflineCache && (
            <View style={styles.offlinePill}>
              <Feather name="wifi-off" size={12} color="#fcd34d" />
              <Text style={styles.offlineText}>Saved copy</Text>
            </View>
          )}
        </View>
        <Text style={styles.heroTitle}>Free Tax Prep Navigator</Text>
        <Text style={styles.heroSubtitle}>
          Live reference for IRS-certified volunteers across VITA, TCE, and community free tax prep
          sites.
        </Text>
      </View>

      {isLoading && !data ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.mutedText, { color: colors.mutedForeground }]}>
            Loading IRS figures and reject codes…
          </Text>
        </View>
      ) : error && !data ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.destructive }]}>Can't load tax information</Text>
          <Text style={[styles.mutedText, { color: colors.mutedForeground }]}>{error}</Text>
          <Pressable
            testID="button-home-retry"
            onPress={refresh}
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={{ color: colors.primaryForeground, fontFamily: "Inter_600SemiBold" }}>
              Try again
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
            QUICK FIELD TOOLS
          </Text>
          <View style={styles.quickGrid}>
            <Pressable
              testID="card-quick-rejects"
              onPress={() => go("/(tabs)/rejects")}
              style={({ pressed }) => [
                styles.quickCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderRadius: colors.radius,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={[styles.iconWrap, { backgroundColor: colors.secondary }]}>
                <Feather name="tool" size={20} color={colors.primary} />
              </View>
              <Text style={[styles.quickTitle, { color: colors.foreground }]}>
                Letters &amp; Rejects
              </Text>
              <Text style={[styles.quickSub, { color: colors.mutedForeground }]}>
                {(data?.letters?.length ?? 0) + (data?.rejectCodes?.length ?? 0)} IRS letters &amp; fixes
              </Text>
            </Pressable>

            <Pressable
              testID="card-quick-figures"
              onPress={() => go("/(tabs)/figures")}
              style={({ pressed }) => [
                styles.quickCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderRadius: colors.radius,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={[styles.iconWrap, { backgroundColor: colors.secondary }]}>
                <Feather name="hash" size={20} color={colors.primary} />
              </View>
              <Text style={[styles.quickTitle, { color: colors.foreground }]}>
                {activeYear} Figures
              </Text>
              <Text style={[styles.quickSub, { color: colors.mutedForeground }]}>
                Deductions &amp; credits desk sheet
              </Text>
            </Pressable>
          </View>

          <Pressable
            testID="card-quick-assistant"
            onPress={() => go("/(tabs)/assistant")}
            style={({ pressed }) => [
              styles.assistantBanner,
              {
                backgroundColor: colors.card,
                borderColor: colors.accent,
                borderRadius: colors.radius,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <View style={[styles.iconWrap, { backgroundColor: colors.accent }]}>
              <Feather name="message-square" size={20} color={colors.accentForeground} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickTitle, { color: colors.foreground }]}>
                Ask the Tax law assistant
              </Text>
              <Text style={[styles.quickSub, { color: colors.mutedForeground }]}>
                Streaming answers cited directly to IRS Pubs 4012, 17 &amp; 1040 Instructions
              </Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
          </Pressable>

          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
            WEB CALCULATORS &amp; HANDOUTS
          </Text>
          <View style={styles.webToolsRow}>
            {(
              [
                { path: "/prwora/", label: "Refundable credits check", icon: "shield" },
                { path: "/tools/", label: "Calculators", icon: "sliders" },
                { path: "/handouts/", label: "Handouts", icon: "file-text" },
              ] as const
            ).map((tool) => (
              <Pressable
                key={tool.path}
                onPress={() => openWebTool(tool.path)}
                style={({ pressed }) => [
                  styles.webToolChip,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderRadius: colors.radius,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Feather name={tool.icon} size={14} color={colors.primary} />
                <Text style={[styles.webToolText, { color: colors.foreground }]}>{tool.label}</Text>
              </Pressable>
            ))}
          </View>

          {data && data.hotTopics.length > 0 && (
            <>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
                HOT TOPICS FROM VOLUNTEER SITES
              </Text>
              {data.hotTopics.slice(0, 4).map((topic) => (
                <Pressable
                  key={topic.topicAreaId}
                  onPress={() =>
                    topic.topicAreaId === "software-and-efile"
                      ? go("/(tabs)/rejects")
                      : askInAssistant(
                          `What are the most important ${activeYear} IRS rules and scope checks for ${topic.topicName}?`,
                        )
                  }
                  style={({ pressed }) => [
                    styles.card,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      borderRadius: colors.radius,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <View style={styles.topicHead}>
                    <Text style={[styles.cardTitle, { color: colors.foreground, flex: 1 }]}>
                      {topic.topicName}
                    </Text>
                    <View
                      style={[
                        styles.countBadge,
                        {
                          backgroundColor:
                            topic.possibleErrorsCount > 0 ? colors.warnBg : colors.secondary,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.countBadgeText,
                          {
                            color:
                              topic.possibleErrorsCount > 0 ? colors.warnText : colors.primary,
                          },
                        ]}
                      >
                        {topic.messagesCount.toLocaleString()} threads
                      </Text>
                    </View>
                  </View>
                  {topic.namedReferences.length > 0 && (
                    <Text style={[styles.mutedText, { color: colors.mutedForeground }]}>
                      Most cited: {topic.namedReferences.slice(0, 4).join(" · ")}
                    </Text>
                  )}
                </Pressable>
              ))}
            </>
          )}

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: colors.radius,
              },
            ]}
          >
            <View style={styles.themeHeader}>
              <Feather name="moon" size={16} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.foreground }]}>Appearance</Text>
            </View>
            <View style={styles.themeSegmentRow}>
              {THEME_OPTIONS.map((opt) => {
                const selected = preference === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    testID={`button-theme-${opt.value}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (Platform.OS !== "web") {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                      setPreference(opt.value);
                    }}
                    style={({ pressed }) => [
                      styles.themeOption,
                      {
                        backgroundColor: selected ? colors.primary : colors.secondary,
                        borderColor: selected ? colors.primary : colors.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.themeOptionText,
                        { color: selected ? colors.primaryForeground : colors.secondaryForeground },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {data?.contentAsOf ? (
            <Text style={[styles.footerNote, { color: colors.mutedForeground }]}>
              Verified sources as of {data.contentAsOf} ·{" "}
              {apiEnv.isProduction ? "Production API" : "Development API"}. Independent volunteer
              reference, not an official IRS app.
            </Text>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 14 },
  hero: { padding: 20, gap: 8 },
  heroTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  seasonPill: {
    backgroundColor: "rgba(255,255,255,0.16)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  seasonPillText: { color: "#ffffff", fontSize: 12, fontFamily: "Inter_600SemiBold" },
  offlinePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(0,0,0,0.28)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  offlineText: { color: "#fcd34d", fontSize: 11, fontFamily: "Inter_600SemiBold" },
  heroTitle: { color: "#ffffff", fontSize: 24, fontFamily: "Inter_700Bold", lineHeight: 30 },
  heroSubtitle: { color: "#dbeafe", fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  sectionLabel: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.6,
    marginTop: 6,
  },
  quickGrid: { flexDirection: "row", gap: 12 },
  quickCard: { flex: 1, padding: 16, borderWidth: 1, gap: 8 },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  quickTitle: { fontSize: 15, fontFamily: "Inter_700Bold" },
  quickSub: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 17 },
  assistantBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderWidth: 1.5,
  },
  webToolsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  webToolChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  webToolText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  card: { padding: 15, borderWidth: 1, gap: 6 },
  topicHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  countBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  countBadgeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  mutedText: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 18 },
  centerBox: { paddingVertical: 48, alignItems: "center", gap: 12 },
  retryBtn: {
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  themeHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  themeSegmentRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  themeOption: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
  },
  themeOptionText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  footerNote: { fontSize: 12, textAlign: "center", marginTop: 8, lineHeight: 18 },
});
