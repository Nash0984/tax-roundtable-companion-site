import type { getNeonPool } from "@workspace/db/neon";
import { resolveGuideTemplateTokens } from "./text-utils";

type Pool = ReturnType<typeof getNeonPool>;

/**
 * Stored text names a figure instead of repeating it, as in
 * `{{param:qualifying_relative_gross_income_limit@prior}}`. This loads the
 * current figures once and returns a function that fills them into rows.
 */
export async function loadFigureFiller(
  pool: Pool,
): Promise<<T extends Record<string, unknown>>(row: T) => T> {
  const [seasons, parameters] = await Promise.all([
    pool.query("SELECT tax_year FROM tax_seasons WHERE is_active = true ORDER BY tax_year DESC LIMIT 1"),
    pool.query("SELECT parameter_key, tax_year, value_text FROM tax_parameters WHERE status = 'active'"),
  ]);
  const activeTaxYear = Number(seasons.rows[0]?.tax_year ?? 0);
  const params = new Map<string, string>(
    parameters.rows.map((row) => [`${row.parameter_key}@${row.tax_year}`, String(row.value_text)]),
  );
  return (row) => {
    const guideTaxYear = Number(row.taxYear) || activeTaxYear;
    return Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        typeof value === "string"
          ? resolveGuideTemplateTokens(value, { activeTaxYear, guideTaxYear, params })
          : value,
      ]),
    ) as typeof row;
  };
}
