const SPANISH_MARKER =
  /\b(?:antes|español|espanol|créditos|creditos|reembolso|impuesto|si tiene|para|de)\b|[áéíóúñ¿¡]/i;

const LEADING_SPANISH_HEADING = /^(?:español|espanol)\b/i;

const TITLE_SPANISH_TOKEN = /(español|espanol)/i;

/** Returns "es" when a handout section heading marks a Spanish-language section. */
export function sectionLanguage(heading?: string): "es" | undefined {
  const trimmed = heading?.trim();
  if (!trimmed) return undefined;
  return LEADING_SPANISH_HEADING.test(trimmed) ? "es" : undefined;
}

/** Splits "English / Spanish" text when the right side contains Spanish markers. */
export function splitBilingualText(text: string): { en: string; es: string } | null {
  const separatorIndex = text.indexOf(" / ");
  if (separatorIndex === -1) return null;
  const en = text.slice(0, separatorIndex).trim();
  const es = text.slice(separatorIndex + 3).trim();
  if (!en || !es || !SPANISH_MARKER.test(es)) return null;
  return { en, es };
}

/** Returns true when a handout heading pairs English and Spanish with " / ". */
export function isBilingualHeading(heading?: string): boolean {
  return heading ? splitBilingualText(heading) !== null : false;
}

/** Finds an inline "Español" token in a handout title so it can carry lang="es". */
export function splitTitleSpanishToken(
  title: string,
): { before: string; es: string; after: string } | null {
  const match = TITLE_SPANISH_TOKEN.exec(title);
  if (!match || match.index === undefined) return null;
  return {
    before: title.slice(0, match.index),
    es: match[1],
    after: title.slice(match.index + match[1].length),
  };
}
