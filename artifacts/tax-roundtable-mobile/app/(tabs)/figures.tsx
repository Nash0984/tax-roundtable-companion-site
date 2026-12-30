import React, { useMemo, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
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
import { type TaxParameterItem } from "@/lib/roundtable-api";
import { useRoundtable } from "@/lib/roundtable-context";

interface FigureRow {
  key: string;
  label: string;
  current?: TaxParameterItem;
  prior?: TaxParameterItem;
  deltaLabel: string | null;
}

export default function FiguresScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { data, isRefreshing, refresh, askInAssistant } = useRoundtable();
  const [query, setQuery] = useState("");
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  const currentYear = data?.activeTaxYear ?? 2026;
  const priorYear = currentYear - 1;

  const rows = useMemo<FigureRow[]>(() => {
    const params = data?.parameters ?? [];
    const grouped = new Map<string, FigureRow>();
    for (const p of params) {
      const existing = grouped.get(p.parameterKey) ?? {
        key: p.parameterKey,
        label: p.label,
        deltaLabel: null,
      };
      if (p.taxYear === currentYear) existing.current = p;
      else if (p.taxYear === priorYear) existing.prior = p;
      grouped.set(p.parameterKey, existing);
    }
    const q = query.trim().toLowerCase();
    return Array.from(grouped.values())
      .map((row) => {
        if (row.current?.valueNumeric != null && row.prior?.valueNumeric != null) {
          const diff = Math.round((row.current.valueNumeric - row.prior.valueNumeric) * 100) / 100;
          const abs = Math.abs(diff);
          const prefix = diff > 0 ? "+" : "-";
          const isCents =
            row.current.valueType === "decimal" &&
            row.current.valueText.toLowerCase().includes("cent");
          row.deltaLabel =
            diff === 0
              ? "Unchanged"
              : row.current.valueType === "currency"
                ? `${prefix}$${abs.toLocaleString()}`
                : row.current.valueType === "percent"
                  ? `${prefix}${abs.toLocaleString()}%`
                  : isCents
                    ? `${prefix}${abs.toLocaleString()}¢`
                    : `${prefix}${abs.toLocaleString()}`;
        }
        return row;
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.label.toLowerCase().includes(q) ||
          (r.current?.valueText ?? "").toLowerCase().includes(q) ||
          (r.current?.authorityCitation ?? "").toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) => ((a.current ?? a.prior)?.sortOrder ?? 0) - ((b.current ?? b.prior)?.sortOrder ?? 0),
      );
  }, [data?.parameters, currentYear, priorYear, query]);

  const shareFigure = async (row: FigureRow) => {
    const primary = row.current ?? row.prior;
    if (!primary) return;
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await Share.share({
      message: `${row.label} (TY ${primary.taxYear}): ${primary.valueText} (${primary.authorityCitation})`,
    });
  };

  const topPad = Platform.OS === "web" ? 67 : insets.top + 10;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: topPad }]}>
      <View style={styles.headerBlock}>
        <Text style={[styles.heading, { color: colors.foreground }]}>
          {currentYear} Tax Figures
        </Text>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.input, borderColor: colors.border, borderRadius: colors.radius },
          ]}
        >
          <Feather name="search" size={16} color={colors.mutedForeground} />
          <TextInput
            testID="input-mobile-figures-search"
            style={[styles.searchInput, { color: colors.foreground }]}
            placeholder="Filter standard deduction, EITC, CTC, mileage…"
            placeholderTextColor={colors.mutedForeground}
            value={query}
            onChangeText={setQuery}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Feather name="x" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(item) => item.key}
        refreshing={isRefreshing}
        onRefresh={refresh}
        scrollEnabled={rows.length > 0}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Feather name="hash" size={28} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              No figures match "{query}". Try a shorter word.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const primary = item.current ?? item.prior;
          return (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius },
              ]}
            >
              <Text style={[styles.label, { color: colors.foreground }]}>{item.label}</Text>
              <View style={styles.valuesRow}>
                <View style={styles.valCol}>
                  <Text style={[styles.valCaption, { color: colors.mutedForeground }]}>
                    TY {currentYear}
                  </Text>
                  <Text style={[styles.valCurrent, { color: colors.primary }]}>
                    {item.current?.valueText ?? "-"}
                  </Text>
                </View>
                <View style={styles.valCol}>
                  <Text style={[styles.valCaption, { color: colors.mutedForeground }]}>
                    TY {priorYear}
                  </Text>
                  <Text style={[styles.valPrior, { color: colors.mutedForeground }]}>
                    {item.prior?.valueText ?? "-"}
                  </Text>
                </View>
                {item.deltaLabel && (
                  <View
                    style={[
                      styles.deltaPill,
                      {
                        backgroundColor:
                          item.deltaLabel === "Unchanged" ? colors.muted : colors.successBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.deltaText,
                        {
                          color:
                            item.deltaLabel === "Unchanged"
                              ? colors.mutedForeground
                              : colors.successText,
                        },
                      ]}
                    >
                      {item.deltaLabel}
                    </Text>
                  </View>
                )}
              </View>
              {primary?.authorityCitation ? (
                <Text style={[styles.cite, { color: colors.mutedForeground }]}>
                  {primary.authorityCitation}
                </Text>
              ) : null}
              <View style={[styles.footRow, { borderTopColor: colors.border }]}>
                <Pressable
                  onPress={() => shareFigure(item)}
                  style={[styles.btn, { borderColor: colors.border }]}
                >
                  <Feather name="share-2" size={14} color={colors.foreground} />
                  <Text style={[styles.btnText, { color: colors.foreground }]}>Cite</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    setReportTarget({
                      publication: `TY ${currentYear} Tax Figures`,
                      page: item.label.slice(0, 40),
                      initialNote: `Outdated or incorrect figure for ${item.label} (currently ${primary?.valueText ?? "listed"}): `,
                      sourceUrl: primary?.authorityUrl,
                    })
                  }
                  style={[styles.btn, { borderColor: colors.border }]}
                  accessibilityLabel={`Report outdated figure for ${item.label}`}
                >
                  <Feather name="flag" size={13} color={colors.foreground} />
                  <Text style={[styles.btnText, { color: colors.foreground }]}>Report</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    askInAssistant(
                      `Explain the ${currentYear} ${item.label} rule and any free tax prep scope limits.`,
                    )
                  }
                  style={[styles.btn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                >
                  <Feather name="message-circle" size={14} color={colors.primaryForeground} />
                  <Text style={[styles.btnText, { color: colors.primaryForeground }]}>Ask</Text>
                </Pressable>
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
  headerBlock: { paddingHorizontal: 16, gap: 10, paddingBottom: 12 },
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
  listContent: { paddingHorizontal: 16, paddingBottom: 110, gap: 12 },
  card: { padding: 15, borderWidth: 1, gap: 10 },
  label: { fontSize: 15, fontFamily: "Inter_700Bold", lineHeight: 20 },
  valuesRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  valCol: { gap: 2 },
  valCaption: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" },
  valCurrent: { fontSize: 18, fontFamily: "Inter_700Bold" },
  valPrior: { fontSize: 15, fontFamily: "Inter_500Medium" },
  deltaPill: { marginLeft: "auto", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  deltaText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  cite: { fontSize: 12, fontFamily: "Inter_400Regular" },
  footRow: { flexDirection: "row", gap: 8, paddingTop: 10, borderTopWidth: 1 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
  },
  btnText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  emptyBox: { paddingVertical: 48, alignItems: "center", gap: 10 },
  emptyText: { fontSize: 14, fontFamily: "Inter_500Medium" },
});
