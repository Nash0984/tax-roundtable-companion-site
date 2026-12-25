import { useMemo } from "react";
import { useHandouts, useTrainingData, type SiteBootstrapData } from "@/lib/site-data";
import { buildSearchDocuments, indexDocuments } from "@/tools/site-search";

/** Everything the site can find. Handouts and training load only when a search is open. */
export function useSearchIndex(data: SiteBootstrapData | undefined, enabled = true) {
  const handouts = useHandouts(enabled);
  const training = useTrainingData(enabled);
  const index = useMemo(
    () => (data && enabled ? indexDocuments(buildSearchDocuments(data, handouts.data?.handouts, training.data)) : []),
    [data, enabled, handouts.data, training.data],
  );
  return {
    index,
    loading: handouts.isLoading || training.isLoading,
    /** True when handouts or training could not be loaded, so results may be missing some. */
    incomplete: Boolean(handouts.error || training.error),
  };
}
