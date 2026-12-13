import { describe, expect, it } from "vitest";
import { isPastReviewDate } from "./mark-guides-due-for-review";

describe("review dates", () => {
  it("marks a guide due on or after its October review date", () => {
    expect(isPastReviewDate("2027-10-01", "2027-09-30")).toBe(false);
    expect(isPastReviewDate("2027-10-01", "2027-10-01")).toBe(true);
    expect(isPastReviewDate("", "2027-10-01")).toBe(false);
  });
});
