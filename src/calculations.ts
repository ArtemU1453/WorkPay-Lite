import type { DayType, PayRate } from "./types";

export function parseMoneyToCents(input: string): number | null {
  const normalized = input.trim().replace(/[\s\u00a0\u202f]/g, "");
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(/[.,]/);
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(value) ? value : null;
}

export function durationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) throw new Error("Укажи корректное время.");
  const from = sh * 60 + sm;
  const to = eh * 60 + em;
  if (to <= from) throw new Error("Окончание смены должно быть позже начала. Ночные смены не поддерживаются.");
  return to - from;
}
export function rateForDate(rates: PayRate[], date: string): PayRate | undefined {
  return [...rates].filter((rate) => rate.effectiveFrom <= date)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
}
export function hourlyRateCents(rate: PayRate, dayType: DayType): number {
  return dayType === "workday" ? rate.workdayRateCents : rate.specialRateCents;
}
export function calculateEarningsCents(minutes: number, hourlyCents: number): number {
  return Math.round((minutes * hourlyCents) / 60);
}
export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100) + " Br";
}
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}
export function monthLabel(date: Date): string {
  const parts = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" }).formatToParts(date);
  return parts.filter((part) => part.type === "month" || part.type === "year")
    .map((part) => part.value).join(" ");
}
export function parseHoursToMinutes(input: string): number | null {
  const normalized = input.trim().replace(/\\s/g, "");
  if (/^\\d{1,3}:\\d{1,2}$/.test(normalized)) {
    const [hours, minutes] = normalized.split(":").map(Number);
    if (hours > 744 || minutes > 59) return null;
    return hours * 60 + minutes;
  }
  const decimal = normalized.replace(",", ".");
  if (!/^\\d+(?:\\.\\d{1,2})?$/.test(decimal)) return null;
  const hours = Number(decimal);
  if (!Number.isFinite(hours) || hours < 0 || hours > 744) return null;
  return Math.round(hours * 60);
}
