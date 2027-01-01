import { describe, expect, it } from "vitest";
import { getEffectiveDay, getProductionDay } from "./productionCalendar";
import type { DayOverride } from "./types";

describe("Belarus production calendar", () => {
  it("recognizes the transferred working day in 2027", () => {
    const day = getProductionDay("2027-05-08");
    expect(day.dayType).toBe("workday");
    expect(day.kind).toBe("transferred-workday");
  });

  it("recognizes the transferred day off in 2027", () => {
    const day = getProductionDay("2027-05-10");
    expect(day.dayType).toBe("special");
    expect(day.kind).toBe("transferred-day-off");
  });

  it("recognizes a public holiday", () => {
    const day = getProductionDay("2027-05-11");
    expect(day.dayType).toBe("special");
    expect(day.kind).toBe("holiday");
  });

  it("gives a personal override priority over the production calendar", () => {
    const override: DayOverride = {
      date: "2027-05-11",
      dayType: "workday",
      note: "Мой рабочий день",
      updatedAt: "2026-12-31T12:00:00.000Z",
    };
    const day = getEffectiveDay("2027-05-11", [override]);
    expect(day.dayType).toBe("workday");
    expect(day.kind).toBe("manual");
    expect(day.label).toBe("Мой рабочий день");
  });

  it("uses the production calendar when no override exists", () => {
    expect(getEffectiveDay("2027-05-11", []).kind).toBe("holiday");
  });
});
