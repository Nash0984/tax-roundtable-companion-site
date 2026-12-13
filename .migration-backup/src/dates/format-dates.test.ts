import { describe, expect, it } from "vitest";
import { formatCalendarDate, formatMomentInSiteTimeZone, formatMonthAndYear, monthInSiteTimeZone, nextOctoberReviewDate, todayInSiteTimeZone } from "./format-dates";

describe("date formats", () => {
  it("shows calendar dates the way U.S. readers expect", () => {
    expect(formatCalendarDate("2026-12-11")).toBe("Dec 11, 2026");
    expect(formatMonthAndYear("2027-10-01")).toBe("October 2027");
  });

  it("shows moments in Eastern time", () => {
    expect(formatMomentInSiteTimeZone("2026-12-12T01:00:00.000Z")).toBe("Dec 11, 2026, 8:00 PM ET");
  });

  it("uses the Eastern calendar day near midnight", () => {
    const lateEvening = new Date("2026-12-12T03:30:00.000Z"); // 10:30 PM Dec 11 in New York
    expect(todayInSiteTimeZone(lateEvening)).toBe("2026-12-11");
    expect(monthInSiteTimeZone(lateEvening)).toBe("2026-12");
  });

  it("schedules the next review for October, when the new Pub 4012 comes out", () => {
    expect(nextOctoberReviewDate("2026-12-11")).toBe("2027-10-01");
    expect(nextOctoberReviewDate("2027-03-02")).toBe("2027-10-01");
    expect(nextOctoberReviewDate("2027-10-15")).toBe("2028-10-01");
  });
});
