export function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}

// Marks that belong inside tax terms ("c-3", "$5,300") but not on a word's edges.
const EDGE_MARKS = ".,'-";

export function trimEdgeMarks(word: string): string {
  let start = 0;
  while (start < word.length && EDGE_MARKS.includes(word[start])) start += 1;
  let end = word.length;
  while (end > start && EDGE_MARKS.includes(word[end - 1])) end -= 1;
  return word.slice(start, end);
}

export function stripMarkdownLinks(value: string): string {
  const parts = value.split("[");
  for (let i = 1; i < parts.length; i += 1) {
    const mid = parts[i].indexOf("](");
    const end = mid > 0 ? parts[i].indexOf(")", mid + 2) : -1;
    parts[i] =
      end > mid + 2
        ? parts[i].slice(0, mid) + parts[i].slice(end + 1)
        : `[${parts[i]}`;
  }
  return parts.join("");
}

export function plainText(value: string): string {
  return stripMarkdownLinks(value.replaceAll("`", ""));
}

export interface GuideTemplateContext {
  activeTaxYear: number;
  guideTaxYear: number;
  params: Map<string, string>;
}

export function resolveGuideTemplateTokens(
  input: string,
  ctx: GuideTemplateContext,
): string {
  if (!input.includes("{{")) return input;
  let result = "";
  let i = 0;
  while (i < input.length) {
    const start = input.indexOf("{{", i);
    if (start === -1) {
      result += input.slice(i);
      break;
    }
    const end = input.indexOf("}}", start + 2);
    if (end === -1) {
      result += input.slice(i);
      break;
    }
    result += input.slice(i, start);
    const match = input.slice(start, end + 2);
    const token = input.slice(start + 2, end).trim();
    if (token === "active_tax_year") {
      result += String(ctx.activeTaxYear);
    } else if (token === "guide_tax_year") {
      result += String(ctx.guideTaxYear);
    } else if (token === "prior_tax_year") {
      result += String(ctx.guideTaxYear - 1);
    } else if (token.startsWith("param:")) {
      const rest = token.slice("param:".length);
      const [key, yearSpec] = rest.split("@");
      const targetYear =
        yearSpec === "prior"
          ? ctx.guideTaxYear - 1
          : yearSpec && /^\d{4}$/.test(yearSpec)
            ? Number(yearSpec)
            : ctx.guideTaxYear;
      const found =
        ctx.params.get(`${key}@${targetYear}`) ??
        ctx.params.get(`${key}@${ctx.activeTaxYear}`);
      result += found !== undefined ? found : match;
    } else {
      result += match;
    }
    i = end + 2;
  }
  return result;
}
