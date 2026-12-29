import { Moon, Sun } from "lucide-react";
import { useColorScheme } from "@/lib/theme";

export function ThemeToggle() {
  const { resolved, stored, toggle } = useColorScheme();
  const isDark = resolved === "dark";
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";
  const title =
    stored === null
      ? `${label} (currently following system)`
      : `${label}`;

  return (
    <button
      type="button"
      className="nav-theme-btn"
      data-testid="button-toggle-theme"
      aria-label={label}
      title={title}
      onClick={toggle}
    >
      {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
      <span className="sr-only">{label}</span>
    </button>
  );
}
