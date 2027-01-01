export type DayType = "workday" | "special";
export type CalendarKind = "workday" | "weekend" | "holiday" | "transferred-workday" | "transferred-day-off" | "manual";

export interface PayRate {
  id: string;
  effectiveFrom: string;
  workdayRateCents: number;
  specialRateCents: number;
  createdAt: string;
}

export interface MonthlyWork {
  month: string;
  regularMinutes: number;
  specialMinutes: number;
  regularRateCents: number;
  specialRateCents: number;
  earningsCents: number;
  updatedAt: string;
}

export interface WorkDay {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  dayType: DayType;
  appliedRateCents: number;
  earningsCents: number;
  payRateId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarDay {
  date: string;
  dayType: DayType;
  kind: CalendarKind;
  label?: string;
  official: boolean;
}

export interface DayOverride {
  date: string;
  dayType: DayType;
  note?: string;
  updatedAt: string;
}

export interface MonthlyPayment {
  month: string;
  advanceCents: number;
  bankSalaryCents: number;
  vacationCardCents?: number;
  cashCents: number;
  /** Individual cash instalments; cashCents remains the backward-compatible total. */
  cashPaymentsCents?: number[];
  bonusCents: number;
  updatedAt: string;
}

export interface VacationDay {
  date: string;
  durationMinutes: 480;
  appliedRateCents: number;
  earningsCents: number;
  payRateId: string;
}

export interface Vacation {
  id: string;
  startDate: string;
  endDate: string;
  days: VacationDay[];
  createdAt: string;
}
