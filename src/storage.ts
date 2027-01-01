import type { DayOverride, MonthlyPayment, MonthlyWork, PayRate, Vacation, WorkDay } from "./types";
import { calculateMonthlyEarningsCents } from "./calculations";

const DB_NAME = "workpay-lite-local-v1";
const DB_VERSION = 8;
const STORE_NAMES = ["rates", "workDays", "dayOverrides", "backups", "payments", "vacations", "monthlyWork"] as const;

export interface WorkPayBackup {
  app: "WorkPay";
  schemaVersion: 1;
  exportedAt: string;
  data: { rates: PayRate[]; workDays: WorkDay[]; dayOverrides: DayOverride[]; payments?: MonthlyPayment[]; vacations?: Vacation[]; monthlyWork?: MonthlyWork[] };
}
interface SafetySnapshot {
  id: string;
  createdAt: string;
  reason: "before-restore";
  backup: WorkPayBackup;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (!db.objectStoreNames.contains("rates")) db.createObjectStore("rates", { keyPath: "id" });
      if (!db.objectStoreNames.contains("workDays")) {
        const store = db.createObjectStore("workDays", { keyPath: "id" });
        store.createIndex("date", "date", { unique: true });
      }
      if (!db.objectStoreNames.contains("dayOverrides")) db.createObjectStore("dayOverrides", { keyPath: "date" });
      if (!db.objectStoreNames.contains("backups")) db.createObjectStore("backups", { keyPath: "id" });
      if (!db.objectStoreNames.contains("payments")) db.createObjectStore("payments", { keyPath: "month" });
      if (!db.objectStoreNames.contains("vacations")) db.createObjectStore("vacations", { keyPath: "id" });
      if (!db.objectStoreNames.contains("monthlyWork")) db.createObjectStore("monthlyWork", { keyPath: "month" });
      // Lite keeps only tariffs and monthly totals. Remove legacy full-version data once.
      if (event.oldVersion < 7) {
        for (const name of ["workDays", "dayOverrides", "backups", "vacations"]) {
          if (db.objectStoreNames.contains(name)) request.transaction?.objectStore(name).clear();
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function all<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => { resolve(request.result as T[]); db.close(); };
    request.onerror = () => { reject(request.error); db.close(); };
  });
}

async function put<T>(storeName: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
    tx.onabort = () => { reject(tx.error ?? new Error("Операция с базой данных отменена.")); db.close(); };
  });
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function loadRates(): Promise<PayRate[]> {
  const rates = await all<PayRate>("rates");
  if (rates.length) return rates.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const initial: PayRate = {
    id: crypto.randomUUID(), effectiveFrom: "1970-01-01",
    workdayRateCents: 0, specialRateCents: 0, createdAt: new Date().toISOString(),
  };
  await put("rates", initial);
  return [initial];
}
export async function saveRate(rate: PayRate): Promise<void> { await put("rates", rate); }
export async function loadWorkDays(): Promise<WorkDay[]> {
  return (await all<WorkDay>("workDays")).sort((a, b) => b.date.localeCompare(a.date));
}
export async function saveWorkDay(day: WorkDay): Promise<void> { await put("workDays", day); }
export async function loadMonthlyWork(): Promise<MonthlyWork[]> {
  const records = await all<MonthlyWork>("monthlyWork");
  // Older Lite records stored the total hours in regularMinutes but calculated all of them at the ordinary rate.
  // Recalculate on read so historical months and payment balances immediately use the corrected split.
  return records.map((item) => ({
    ...item,
    earningsCents: calculateMonthlyEarningsCents(item.regularMinutes, item.specialMinutes, item.regularRateCents, item.specialRateCents),
  }));
}
export async function saveMonthlyWork(value: MonthlyWork): Promise<void> { await put("monthlyWork", value); }
export async function loadDayOverrides(): Promise<DayOverride[]> { return all<DayOverride>("dayOverrides"); }
export async function saveDayOverride(value: DayOverride): Promise<void> { await put("dayOverrides", value); }
export async function loadPayments(): Promise<MonthlyPayment[]> { return all<MonthlyPayment>("payments"); }
export async function savePayment(value: MonthlyPayment): Promise<void> { await put("payments", value); }
export async function loadVacations(): Promise<Vacation[]> { return (await all<Vacation>("vacations")).sort((a,b)=>a.startDate.localeCompare(b.startDate)); }
export async function saveVacation(value: Vacation): Promise<void> { await put("vacations", value); }
export async function deleteVacation(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("vacations", "readwrite");
    tx.objectStore("vacations").delete(id);
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
    tx.onabort = () => { reject(tx.error ?? new Error("Удаление отпуска отменено.")); db.close(); };
  });
}

export async function deleteDayOverride(date: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("dayOverrides", "readwrite");
    tx.objectStore("dayOverrides").delete(date);
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
    tx.onabort = () => { reject(tx.error ?? new Error("Удаление отменено.")); db.close(); };
  });
}
export async function deleteWorkDay(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workDays", "readwrite");
    tx.objectStore("workDays").delete(id);
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
    tx.onabort = () => { reject(tx.error ?? new Error("Удаление отменено.")); db.close(); };
  });
}

export async function exportBackup(): Promise<WorkPayBackup> {
  const [rates, workDays, dayOverrides, payments, vacations, monthlyWork] = await Promise.all([
    all<PayRate>("rates"), all<WorkDay>("workDays"), all<DayOverride>("dayOverrides"),
    all<MonthlyPayment>("payments"), all<Vacation>("vacations"), all<MonthlyWork>("monthlyWork"),
  ]);
  return { app: "WorkPay", schemaVersion: 1, exportedAt: new Date().toISOString(), data: { rates, workDays, dayOverrides, payments, vacations, monthlyWork } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function isIsoTimestamp(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}
function isTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
function unique(values: string[]): boolean { return new Set(values).size === values.length; }
function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function validateBackup(value: unknown): value is WorkPayBackup {
  if (!isRecord(value) || value.app !== "WorkPay" || value.schemaVersion !== 1 ||
      !isIsoTimestamp(value.exportedAt) || !isRecord(value.data)) return false;
  const { rates, workDays, dayOverrides, payments = [], vacations = [], monthlyWork = [] } = value.data;
  if (!Array.isArray(rates) || !Array.isArray(workDays) || !Array.isArray(dayOverrides) || !Array.isArray(payments) || !Array.isArray(vacations) || !Array.isArray(monthlyWork)) return false;

  const validRates = rates.every((r) => isRecord(r) && typeof r.id === "string" && r.id.length > 0 &&
    isIsoDate(r.effectiveFrom) && isNonNegativeSafeInteger(r.workdayRateCents) &&
    isNonNegativeSafeInteger(r.specialRateCents) && isIsoTimestamp(r.createdAt));
  const validDays = workDays.every((d) => {
    if (!isRecord(d) || typeof d.id !== "string" || !d.id || !isIsoDate(d.date) ||
        !isTime(d.startTime) || !isTime(d.endTime) ||
        (d.dayType !== "workday" && d.dayType !== "special") ||
        !isNonNegativeSafeInteger(d.durationMinutes) || !isNonNegativeSafeInteger(d.appliedRateCents) ||
        !isNonNegativeSafeInteger(d.earningsCents) ||
        !(d.payRateId === null || (typeof d.payRateId === "string" && d.payRateId.length > 0)) ||
        !isIsoTimestamp(d.createdAt) || !isIsoTimestamp(d.updatedAt)) return false;
    const [sh, sm] = d.startTime.split(":").map(Number);
    const [eh, em] = d.endTime.split(":").map(Number);
    const minutes = eh * 60 + em - sh * 60 - sm;
    return minutes > 0 && d.durationMinutes === minutes &&
      d.earningsCents === Math.round((minutes * d.appliedRateCents) / 60);
  });
  const validOverrides = dayOverrides.every((o) => isRecord(o) && isIsoDate(o.date) &&
    (o.dayType === "workday" || o.dayType === "special") &&
    (o.note === undefined || typeof o.note === "string") && isIsoTimestamp(o.updatedAt));

  const validVacations = vacations.every((value) => {
    if (!isRecord(value) || typeof value.id !== "string" || value.id.length === 0 ||
        !isIsoDate(value.startDate) || !isIsoDate(value.endDate) ||
        !isIsoTimestamp(value.createdAt) || !Array.isArray(value.days)) return false;
    const startDate = value.startDate;
    const endDate = value.endDate;
    if (startDate > endDate) return false;
    return value.days.every((day) => {
      if (!isRecord(day) || !isIsoDate(day.date) || !isNonNegativeSafeInteger(day.appliedRateCents) ||
          !isNonNegativeSafeInteger(day.earningsCents) || day.durationMinutes !== 480 ||
          typeof day.payRateId !== "string" || day.payRateId.length === 0) return false;
      return day.date >= startDate && day.date <= endDate &&
        day.earningsCents === Math.round(480 * day.appliedRateCents / 60);
    });
  });
  const validPayments = payments.every((p) => isRecord(p) && /^\d{4}-\d{2}$/.test(String(p.month)) && isNonNegativeSafeInteger(p.advanceCents) && isNonNegativeSafeInteger(p.bankSalaryCents) && (p.vacationCardCents === undefined || isNonNegativeSafeInteger(p.vacationCardCents)) && isNonNegativeSafeInteger(p.cashCents) && (p.cashPaymentsCents === undefined || (Array.isArray(p.cashPaymentsCents) && p.cashPaymentsCents.every(isNonNegativeSafeInteger) && p.cashPaymentsCents.reduce((sum, amount) => sum + amount, 0) === p.cashCents)) && isNonNegativeSafeInteger(p.bonusCents) && isIsoTimestamp(p.updatedAt));
  const validMonthlyWork = monthlyWork.every((item) => isRecord(item) && /^\d{4}-\d{2}$/.test(String(item.month)) && isNonNegativeSafeInteger(item.regularMinutes) && isNonNegativeSafeInteger(item.specialMinutes) && isNonNegativeSafeInteger(item.regularRateCents) && isNonNegativeSafeInteger(item.specialRateCents) && isNonNegativeSafeInteger(item.earningsCents) && isIsoTimestamp(item.updatedAt) && item.specialMinutes <= item.regularMinutes && (item.earningsCents === calculateMonthlyEarningsCents(item.regularMinutes, item.specialMinutes, item.regularRateCents, item.specialRateCents) || item.earningsCents === Math.round(item.regularMinutes * item.regularRateCents / 60) + Math.round(item.specialMinutes * item.specialRateCents / 60)));
  if (!validRates || !validDays || !validOverrides || !validPayments || !validVacations || !validMonthlyWork) return false;
  const rateIds = rates.map((r) => (r as PayRate).id);
  const rateDates = rates.map((r) => (r as PayRate).effectiveFrom);
  const dayIds = workDays.map((d) => (d as WorkDay).id);
  const dayDates = workDays.map((d) => (d as WorkDay).date);
  const overrideDates = dayOverrides.map((o) => (o as DayOverride).date);
  return unique(rateIds) && unique(rateDates) && unique(dayIds) && unique(dayDates) && unique(overrideDates) && unique(monthlyWork.map((item) => String((item as MonthlyWork).month)));
}

export async function restoreBackup(input: unknown): Promise<void> {
  if (!validateBackup(input)) throw new Error("Резервная копия повреждена или содержит некорректные данные. Текущие записи не изменены.");
  const current = await exportBackup();
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([...STORE_NAMES], "readwrite");
    const safety: SafetySnapshot = {
      id: crypto.randomUUID(), createdAt: new Date().toISOString(),
      reason: "before-restore", backup: current,
    };
    tx.objectStore("backups").put(safety);
    const ratesStore = tx.objectStore("rates");
    const daysStore = tx.objectStore("workDays");
    const overridesStore = tx.objectStore("dayOverrides");
    const paymentsStore = tx.objectStore("payments");
    const vacationsStore = tx.objectStore("vacations");
    const monthlyWorkStore = tx.objectStore("monthlyWork");
    ratesStore.clear();
    daysStore.clear();
    overridesStore.clear();
    paymentsStore.clear();
    vacationsStore.clear();
    monthlyWorkStore.clear();
    input.data.rates.forEach((item) => ratesStore.put(item));
    input.data.workDays.forEach((item) => daysStore.put(item));
    input.data.dayOverrides.forEach((item) => overridesStore.put(item));
    (input.data.payments ?? []).forEach((item) => paymentsStore.put(item));
    (input.data.vacations ?? []).forEach((item) => vacationsStore.put(item));
    (input.data.monthlyWork ?? []).forEach((item) => monthlyWorkStore.put(item));
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
    tx.onabort = () => { reject(tx.error ?? new Error("Восстановление отменено.")); db.close(); };
  });
}

export async function hasSafetySnapshot(): Promise<boolean> {
  const snapshots = await all<SafetySnapshot>("backups");
  return snapshots.length > 0;
}

export async function restoreLatestSafetySnapshot(): Promise<void> {
  const snapshots = await all<SafetySnapshot>("backups");
  const latest = snapshots.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!latest || !validateBackup(latest.backup)) {
    throw new Error("Внутренняя резервная точка не найдена или повреждена.");
  }
  await restoreBackup(latest.backup);
}
