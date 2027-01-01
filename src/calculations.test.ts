import { describe, expect, it } from "vitest";
import {
  calculateEarningsCents,
  calculateMonthlyEarningsCents,
  durationMinutes,
  hourlyRateCents,
  parseMoneyToCents,
  parseHoursToMinutes,
  rateForDate,
} from "./calculations";
import type { PayRate } from "./types";

const rates: PayRate[] = [
  { id: "base", effectiveFrom: "1970-01-01", workdayRateCents: 1500, specialRateCents: 2200, createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "summer", effectiveFrom: "2026-06-01", workdayRateCents: 1800, specialRateCents: 2600, createdAt: "2026-05-20T00:00:00.000Z" },
];

describe("durationMinutes", () => {
  it("calculates a same-day shift", () => {
    expect(durationMinutes("08:15", "17:45")).toBe(570);
  });

  it("rejects equal and overnight times", () => {
    expect(() => durationMinutes("08:00", "08:00")).toThrow();
    expect(() => durationMinutes("22:00", "06:00")).toThrow();
  });

  it("rejects malformed time values", () => {
    expect(() => durationMinutes("eight", "17:00")).toThrow();
  });
});

describe("historical hourly rates", () => {
  it("selects the latest rate effective on the requested date", () => {
    expect(rateForDate(rates, "2026-05-31")?.id).toBe("base");
    expect(rateForDate(rates, "2026-06-01")?.id).toBe("summer");
  });

  it("returns no rate before the first effective date", () => {
    expect(rateForDate(rates, "1969-12-31")).toBeUndefined();
  });

  it("selects the correct tariff for each day type", () => {
    expect(hourlyRateCents(rates[0], "workday")).toBe(1500);
    expect(hourlyRateCents(rates[0], "special")).toBe(2200);
  });
});

describe("calculateEarningsCents", () => {
  it("calculates earnings in cents", () => {
    expect(calculateEarningsCents(480, 2500)).toBe(20000);
  });

  it("rounds each shift to the nearest kopeck", () => {
    expect(calculateEarningsCents(1, 100)).toBe(2);
  });
});

describe("parseMoneyToCents", () => {
  it.each([
    ["16,00", 1600],
    ["17.00", 1700],
    ["16", 1600],
    ["16,5", 1650],
    [" 1 234,56 ", 123456],
    ["1 234,56", 123456],
  ])("parses %s as kopecks", (input, expected) => {
    expect(parseMoneyToCents(input)).toBe(expected);
  });

  it.each(["", " ", "16,000", "16.2.1", "16,2.1", "-16,00", "abc", "16 Br", ",50"])(
    "rejects invalid amount %s",
    (input) => expect(parseMoneyToCents(input)).toBeNull(),
  );
});

describe("parseHoursToMinutes", () => {
  it.each([["160",9600],["160,5",9605],["160.25",9625],["160.25",9625],["160:25",9625],["23,25",1405],["23.25",1405],["23:25",1405],["12.233333333333333",743],["12,233333333333333",743],["12:233333333333333",743],["168.23333333333332",10103],["0",0],["744",44640]])("parses %s as hours and minutes", (input, expected) => {
    expect(parseHoursToMinutes(input)).toBe(expected);
  });
  it.each(["", "-1", "1:60", "1,60", "745", "744:01", "abc", "8 ч"])("rejects invalid hours %s", (input) => {
    expect(parseHoursToMinutes(input)).toBeNull();
  });
});

describe("calculateMonthlyEarningsCents", () => {
  it("subtracts weekend hours from the total before applying the ordinary rate", () => {
    // 223 h 15 min total, including 12 h 30 min at the special rate.
    expect(calculateMonthlyEarningsCents(13395, 750, 1500, 2200)).toBe(
      Math.round(12645 * 1500 / 60) + Math.round(750 * 2200 / 60),
    );
  });

  it("rejects special hours greater than total hours", () => {
    expect(() => calculateMonthlyEarningsCents(600, 601, 1500, 2200)).toThrow();
  });

  it("handles zero special hours", () => {
    expect(calculateMonthlyEarningsCents(480, 0, 2500, 3000)).toBe(20000);
  });
});
