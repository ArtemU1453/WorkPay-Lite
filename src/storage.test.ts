import { describe, expect, it } from "vitest";
import { validateBackup, type WorkPayBackup } from "./storage";

const validBackup: WorkPayBackup = {
  app: "WorkPay",
  schemaVersion: 1,
  exportedAt: "2026-12-31T12:00:00.000Z",
  data: {
    rates: [{
      id: "rate-1", effectiveFrom: "2026-01-01",
      workdayRateCents: 1500, specialRateCents: 2200,
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    workDays: [{
      id: "day-1", date: "2026-12-30", startTime: "08:00", endTime: "17:00",
      durationMinutes: 540, dayType: "workday", appliedRateCents: 1500,
      earningsCents: 13500, payRateId: "rate-1",
      createdAt: "2026-12-30T08:00:00.000Z", updatedAt: "2026-12-30T17:00:00.000Z",
    }],
    dayOverrides: [{
      date: "2026-12-26", dayType: "workday", note: "Работал",
      updatedAt: "2026-12-26T08:00:00.000Z",
    }],
  },
};

describe("validateBackup", () => {
  it("accepts a valid WorkPay backup", () => expect(validateBackup(validBackup)).toBe(true));
  it("rejects another application's backup", () => expect(validateBackup({ ...validBackup, app: "Other" })).toBe(false));
  it("rejects an unsupported schema version", () => expect(validateBackup({ ...validBackup, schemaVersion: 2 })).toBe(false));
  it("rejects non-array backup collections", () => {
    expect(validateBackup({ ...validBackup, data: { ...validBackup.data, rates: null } })).toBe(false);
  });
  it("rejects invalid calendar dates", () => {
    const invalid = { ...validBackup, data: { ...validBackup.data, workDays: [{ ...validBackup.data.workDays[0], date: "2026-02-31" }] } };
    expect(validateBackup(invalid)).toBe(false);
  });
  it("rejects invalid or overnight time ranges", () => {
    for (const [startTime, endTime] of [["25:00", "26:00"], ["17:00", "08:00"], ["08:00", "08:00"]]) {
      const invalid = { ...validBackup, data: { ...validBackup.data, workDays: [{ ...validBackup.data.workDays[0], startTime, endTime }] } };
      expect(validateBackup(invalid)).toBe(false);
    }
  });
  it("rejects earnings that do not match the stored duration and tariff", () => {
    const invalid = { ...validBackup, data: { ...validBackup.data, workDays: [{ ...validBackup.data.workDays[0], earningsCents: 1 }] } };
    expect(validateBackup(invalid)).toBe(false);
  });
  it("rejects duplicate work dates that would abort IndexedDB restore", () => {
    const duplicate = { ...validBackup.data.workDays[0], id: "day-2" };
    const invalid = { ...validBackup, data: { ...validBackup.data, workDays: [...validBackup.data.workDays, duplicate] } };
    expect(validateBackup(invalid)).toBe(false);
  });
  it("rejects duplicate tariff dates", () => {
    const duplicate = { ...validBackup.data.rates[0], id: "rate-2" };
    const invalid = { ...validBackup, data: { ...validBackup.data, rates: [...validBackup.data.rates, duplicate] } };
    expect(validateBackup(invalid)).toBe(false);
  });
  it("rejects malformed shift records", () => {
    const invalid = { ...validBackup, data: { ...validBackup.data, workDays: [{ ...validBackup.data.workDays[0], dayType: "holiday" }] } };
    expect(validateBackup(invalid)).toBe(false);
  });
});
