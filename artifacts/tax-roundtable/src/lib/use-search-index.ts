import { useMemo } from "react";
import {
  useFullSiteBootstrap,
  useHandouts,
  useTrainingData,
  type SiteShellData,
} from "@/lib/site-data";
import { buildSearchDocuments, indexDocuments } from "@/tools/site-search";

/** Everything the site can find. Full bootstrap, handouts, and training load only when search opens. */
export function useSearchIndex(_shell: SiteShellData | undefined, enabled = true) {
  const bootstrap = useFullSiteBootstrap(enabled);
  const handouts = useHandouts(enabled);
  const training = useTrainingData(enabled);
  const index = useMemo(
    () =>
      enabled && bootstrap.data
        ? indexDocuments(buildSearchDocuments(bootstrap.data, handouts.data?.handouts, training.data))
        : [],
    [bootstrap.data, enabled, handouts.data, training.data],
  );
  return {
    index,
    synonyms: bootstrap.data?.searchSynonyms ?? [],
    loading: bootstrap.isLoading || handouts.isLoading || training.isLoading,
    /** True when handouts or training could not be loaded, so results may be missing some. */
    incomplete: Boolean(handouts.error || training.error),
    error: bootstrap.error ?? null,
    refetch: () => {
      void bootstrap.refetch();
    },
  };
}
