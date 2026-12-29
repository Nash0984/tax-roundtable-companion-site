import colors from "@/constants/colors";
import { useTheme } from "@/lib/theme-context";

/**
 * Returns the design tokens for the active color scheme, honoring any
 * in-app theme preference override (system / light / dark).
 */
export function useColors() {
  const { resolvedScheme } = useTheme();
  const palette = resolvedScheme === "dark" ? colors.dark : colors.light;
  return { ...palette, radius: colors.radius };
}
