/** Keeps what a person can mean by an amount: "$17,000.50" becomes "17000.50" and "-200" stays negative. */
export function typedNumber(text: string): string {
  const sign = /^\s*[($]*\s*[-−(]/.test(text) ? "-" : "";
  const [whole = "", ...rest] = text.replace(/[^\d.]/g, "").split(".");
  return `${sign}${whole}${rest.length > 0 ? `.${rest.join("")}` : ""}`;
}
