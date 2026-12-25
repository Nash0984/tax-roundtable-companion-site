// Every passenger vehicle sold in the United States has a check digit in position 9: 49 CFR 565.15(c).

const VALUES: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

/** Capital letters, with spaces and dashes taken out. */
export const cleanVin = (text: string) => text.toUpperCase().replace(/[\s-]/g, "");

/** What is wrong with a typed VIN, or an empty string when it can be looked up. */
export function vinProblem(vin: string): string {
  // 17 letters and digits without I, O or Q: matches "1HGCM82633A004352", rejects "1HGCM82633A00435O".
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) {
    return "Enter a valid 17-character VIN (the letters I, O and Q are never used).";
  }
  const sum = [...vin].reduce((total, char, i) => total + (VALUES[char] ?? Number(char)) * WEIGHTS[i]!, 0);
  const expected = sum % 11 === 10 ? "X" : String(sum % 11);
  return vin[8] === expected ? "" : "A character in this VIN is wrong. Check it against the car's papers and type it again.";
}
