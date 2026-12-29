import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { fetchMobileBootstrap, type MobileBootstrapData } from "@/lib/roundtable-api";

const CACHE_KEY = "tax_roundtable_mobile_bootstrap_v1";

interface RoundtableContextValue {
  data: MobileBootstrapData | null;
  isLoading: boolean;
  isRefreshing: boolean;
  isOfflineCache: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  pendingQuestion: string | null;
  consumePendingQuestion: () => string | null;
  askInAssistant: (question: string) => void;
}

const RoundtableContext = createContext<RoundtableContextValue | null>(null);

export function RoundtableProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [cachedData, setCachedData] = useState<MobileBootstrapData | null>(null);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);

  useEffect(() => {
    void AsyncStorage.getItem(CACHE_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as MobileBootstrapData;
        setCachedData({
          ...parsed,
          taxSeasons: Array.isArray(parsed.taxSeasons) ? parsed.taxSeasons : [],
          prompts: Array.isArray(parsed.prompts) ? parsed.prompts : [],
          letters: Array.isArray(parsed.letters) ? parsed.letters : [],
          rejectCodes: Array.isArray(parsed.rejectCodes) ? parsed.rejectCodes : [],
        });
      } catch {}
    });
  }, []);

  const query = useQuery({
    queryKey: ["mobile-bootstrap"],
    queryFn: async () => {
      const fresh = await fetchMobileBootstrap();
      void AsyncStorage.setItem(CACHE_KEY, JSON.stringify(fresh));
      return fresh;
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const data = query.data ?? cachedData;
  const isOfflineCache = !query.data && Boolean(cachedData);

  const refresh = useCallback(async () => {
    await query.refetch();
  }, [query]);

  const askInAssistant = useCallback(
    (question: string) => {
      setPendingQuestion(question);
      router.push("/(tabs)/assistant");
    },
    [router],
  );

  const consumePendingQuestion = useCallback(() => {
    const q = pendingQuestion;
    if (q) setPendingQuestion(null);
    return q;
  }, [pendingQuestion]);

  return (
    <RoundtableContext.Provider
      value={{
        data,
        isLoading: query.isLoading && !cachedData,
        isRefreshing: query.isRefetching,
        isOfflineCache,
        error: query.error instanceof Error ? query.error.message : null,
        refresh,
        pendingQuestion,
        consumePendingQuestion,
        askInAssistant,
      }}
    >
      {children}
    </RoundtableContext.Provider>
  );
}

export function useRoundtable() {
  const ctx = useContext(RoundtableContext);
  if (!ctx) throw new Error("useRoundtable must be used inside RoundtableProvider");
  return ctx;
}
