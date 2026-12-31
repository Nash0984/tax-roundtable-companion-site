import React, { useMemo, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { ReportOutdatedModal, type ReportTarget } from "@/components/ReportOutdatedModal";
import {
  buildMobileLookupEntries,
  filterMobileLookupEntries,
  type MobileLookupEntry,
} from "@/lib/mobile-lookup";
import { useRoundtable } from "@/lib/roundtable-context";

export default function RejectCodesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { data, isRefreshing, refresh, askInAssistant } = useRoundtable();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  const letters = data?.letters ?? [];
  const codes = data?.rejectCodes ?? [];

  const entries = useMemo(() => buildMobileLookupEntries(letters, codes), [letters, codes]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const c of codes) if (c.category) set.add(c.category);
    return Array.from(set);
  }, [codes]);

  const filtered = useMemo(
    () => filterMobileLookupEntries(entries, query, filter),
    [entries, query, filter],
  );

  const shareEntry = async (item: MobileLookupEntry) => {
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const codeLabel = item.codes.join(" / ");
    const msg =
      item.kind === "letter"
        ? [
            `${codeLabel}: ${item.title}`,
            item.deadline ? `Deadline: ${item.deadline}` : "",
            ...item.steps.map((s, i) => `${i + 1}. ${s}`),
            item.sources[0]?.label ? `Source: ${item.sources[0].label}` : "",
          ]
            .filter(Boolean)
            .join("\n")
        : [
            `${codeLabel}: ${item.title}`,
            item.taxslayerPath ? `TaxSlayer: ${item.taxslayerPath}` : "",
            ...item.steps.map((s, i) => `${i + 1}. ${s}`),
            item.sources[0]?.label ? `Source: ${item.sources[0].label}` : "",
          ]
            .filter(Boolean)
            .join("\n");
    await Share.share({ message: msg });
  };

  const topPad = Platform.OS === "web" ? 67 : insets.top + 10;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: topPad }]}>
      <View style={styles.headerBlock}>
        <Text style={[styles.heading, { color: colors.foreground }]}>IRS Letters &amp; Rejects</Text>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.input, borderColor: colors.border, borderRadius: colors.radius },
          ]}
        >
          <Feather name="search" size={16} color={colors.mutedForeground} />
          <TextInput
            testID="input-mobile-reject-search"
            style={[styles.searchInput, { color: colors.foreground }]}
            placeholder="Code or notice (CP75, 5071C, IND-507, F8962…)"
            placeholderTextColor={colors.mutedForeground}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Feather name="x" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {[
            { id: "all", label: `All (${entries.length})` },
            { id: "letter", label: `IRS Letters (${letters.length})` },
            { id: "reject", label: `Reject Codes (${codes.length})` },
            ...categories.map((cat) => ({ id: cat, label: cat })),
          ].map((chip) => {
            const active = filter === chip.id;
            return (
              <Pressable
                key={chip.id}
                onPress={() => setFilter(chip.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.primaryForeground : colors.foreground },
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.key}
        refreshing={isRefreshing}
        onRefresh={refresh}
        scrollEnabled={filtered.length > 0}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Feather name="search" size={28} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              No letters or reject codes match "{query}". Try a shorter word.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const primaryCode = item.codes[0] ?? "";
          return (
            <View
              testID={`mobile-lookup-${primaryCode}`}
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius },
              ]}
            >
              <View style={styles.codeRow}>
                <View style={[styles.codePill, { backgroundColor: colors.secondary }]}>
                  <Text style={[styles.codeText, { color: colors.primary }]}>
                    {item.codes.join(" / ")}
                  </Text>
                </View>
                <View
                  style={[
                    styles.sevPill,
                    {
                      backgroundColor:
                        item.urgent || item.tag === "Very common" ? colors.warnBg : colors.muted,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.sevText,
                      {
                        color:
                          item.urgent || item.tag === "Very common"
                            ? colors.warnText
                            : colors.mutedForeground,
                      },
                    ]}
                  >
                    {item.tag}
                  </Text>
                </View>
              </View>
              <Text style={[styles.title, { color: colors.foreground }]}>{item.title}</Text>
              <Text style={[styles.summary, { color: colors.mutedForeground }]}>{item.summary}</Text>

              {item.deadline ? (
                <View style={[styles.pathBox, { backgroundColor: colors.warnBg }]}>
                  <Feather name="clock" size={14} color={colors.warnText} />
                  <Text style={[styles.pathText, { color: colors.warnText }]}>
                    Deadline: {item.deadline}
                  </Text>
                </View>
              ) : null}

              {item.taxslayerPath ? (
                <View style={[styles.pathBox, { backgroundColor: colors.muted }]}>
                  <Feather name="sliders" size={14} color={colors.primary} />
                  <Text style={[styles.pathText, { color: colors.foreground }]}>
                    {item.taxslayerPath}
                  </Text>
                </View>
              ) : null}

              {item.steps.length > 0 && (
                <View style={styles.stepsList}>
                  {item.steps.map((step, i) => (
                    <Text key={i} style={[styles.stepText, { color: colors.foreground }]}>
                      {i + 1}. {step}
                    </Text>
                  ))}
                </View>
              )}

              {item.kind === "letter" && item.papers.length > 0 && (
                <Text style={[styles.summary, { color: colors.foreground }]}>
                  <Text style={{ fontFamily: "Inter_600SemiBold" }}>Documents: </Text>
                  {item.papers.join("; ")}
                </Text>
              )}

              {item.siteNote ? (
                <Text style={[styles.summary, { color: colors.mutedForeground }]}>
                  <Text style={{ fontFamily: "Inter_600SemiBold" }}>Site note: </Text>
                  {item.siteNote}
                </Text>
              ) : null}

              <View style={[styles.footRow, { borderTopColor: colors.border }]}>
                <Text style={[styles.citeText, { color: colors.mutedForeground }]} numberOfLines={2}>
                  {item.sources[0]?.label ?? ""}
                </Text>
                <View style={styles.actions}>
                  <Pressable
                    onPress={() => shareEntry(item)}
                    style={[styles.actionBtn, { borderColor: colors.border }]}
                  >
                    <Feather name="share-2" size={14} color={colors.foreground} />
                    <Text style={[styles.actionText, { color: colors.foreground }]}>Share</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      setReportTarget({
                        publication:
                          item.kind === "letter"
                            ? `IRS Letter ${primaryCode}`
                            : `E-File Reject ${primaryCode}`,
                        page: item.taxslayerPath
                          ? item.taxslayerPath.slice(0, 40)
                          : item.taxYear
                            ? `TY ${item.taxYear}`
                            : item.deadline.slice(0, 40) || "Notice details",
                        initialNote: `Outdated guidance for ${primaryCode} (${item.title}): `,
                        sourceUrl: item.sources[0]?.url,
                      })
                    }
                    style={[styles.actionBtn, { borderColor: colors.border }]}
                    accessibilityLabel={`Report outdated guidance for ${primaryCode}`}
                  >
                    <Feather name="flag" size={13} color={colors.foreground} />
                    <Text style={[styles.actionText, { color: colors.foreground }]}>Report</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      askInAssistant(
                        item.kind === "letter"
                          ? `How should a free tax prep site help a client with IRS notice ${primaryCode} (${item.title})?`
                          : `How do I resolve IRS e-file reject ${primaryCode} (${item.title}) at a free tax prep site?`,
                      )
                    }
                    style={[styles.actionBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                  >
                    <Feather name="message-circle" size={14} color={colors.primaryForeground} />
                    <Text style={[styles.actionText, { color: colors.primaryForeground }]}>Ask</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        }}
      />
      <ReportOutdatedModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerBlock: { paddingHorizontal: 16, gap: 10, paddingBottom: 10 },
  heading: { fontSize: 24, fontFamily: "Inter_700Bold" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  chipsRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  listContent: { paddingHorizontal: 16, paddingBottom: 110, gap: 12 },
  card: { padding: 15, borderWidth: 1, gap: 8 },
  codeRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  codePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  codeText: { fontSize: 14, fontFamily: "Inter_700Bold" },
  sevPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  sevText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  title: { fontSize: 15, fontFamily: "Inter_700Bold", lineHeight: 21 },
  summary: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 19 },
  pathBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 10,
    borderRadius: 8,
  },
  pathText: { flex: 1, fontSize: 12, fontFamily: "Inter_600SemiBold", lineHeight: 17 },
  stepsList: { gap: 5, marginTop: 2 },
  stepText: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 19 },
  footRow: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  citeText: { flex: 1, fontSize: 11, fontFamily: "Inter_400Regular" },
  actions: { flexDirection: "row", gap: 8 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  emptyBox: { paddingVertical: 48, alignItems: "center", gap: 10 },
  emptyText: { fontSize: 14, fontFamily: "Inter_500Medium" },
});
