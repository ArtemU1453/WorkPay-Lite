import type { CalendarDay, DayOverride, DayType } from "./types";

export const CALENDAR_SOURCES: Record<number, string> = {
  2026: "https://fin.kartoteka.by/work-calendar-2026",
  2027: "https://fin.kartoteka.by/work-calendar-2027",
};

const HOLIDAYS: Record<number, Record<string, string>> = {
  2026: {
    "2026-01-01": "Новый год",
    "2026-01-02": "Новый год",
    "2026-01-07": "Рождество Христово (православное)",
    "2026-03-08": "День женщин",
    "2026-04-21": "Радуница",
    "2026-05-01": "Праздник труда",
    "2026-05-09": "День Победы",
    "2026-07-03": "День Независимости Республики Беларусь",
    "2026-11-07": "День Октябрьской революции",
    "2026-12-25": "Рождество Христово (католическое)",
  },
  2027: {
    "2027-01-01": "Новый год",
    "2027-01-02": "Новый год",
    "2027-01-07": "Рождество Христово (православное)",
    "2027-03-08": "День женщин",
    "2027-05-01": "Праздник труда",
    "2027-05-09": "День Победы",
    "2027-05-11": "Радуница",
    "2027-07-03": "День Независимости Республики Беларусь",
    "2027-11-07": "День Октябрьской революции",
    "2027-12-25": "Рождество Христово (католическое)",
  },
};

const TRANSFERS: Record<number, Record<string, { dayType: DayType; label: string; kind: "transferred-workday" | "transferred-day-off" }>> = {
  2026: {
    "2026-04-20": { dayType: "special", label: "Выходной: рабочий день перенесён на 25 апреля", kind: "transferred-day-off" },
    "2026-04-25": { dayType: "workday", label: "Рабочий день перенесён с 20 апреля", kind: "transferred-workday" },
  },
  2027: {
    "2027-05-08": { dayType: "workday", label: "Рабочий день перенесён с 10 мая", kind: "transferred-workday" },
    "2027-05-10": { dayType: "special", label: "Выходной: рабочий день перенесён на 8 мая", kind: "transferred-day-off" },
  },
};

function weekdayType(date: string): DayType {
  const weekday = new Date(date + "T12:00:00").getDay();
  return weekday === 0 || weekday === 6 ? "special" : "workday";
}

export function getProductionDay(date: string): CalendarDay {
  const year = Number(date.slice(0, 4));
  const official = Boolean(CALENDAR_SOURCES[year]);
  const transfer = TRANSFERS[year]?.[date];
  if (transfer) return { date, dayType: transfer.dayType, kind: transfer.kind, label: transfer.label, official };
  const holiday = HOLIDAYS[year]?.[date];
  if (holiday) return { date, dayType: "special", kind: "holiday", label: holiday, official };
  const dayType = weekdayType(date);
  return {
    date,
    dayType,
    kind: dayType === "special" ? "weekend" : "workday",
    label: official ? undefined : "Календарь этого года ещё не загружен: используется только правило субботы и воскресенья",
    official,
  };
}

export function getEffectiveDay(date: string, overrides: DayOverride[]): CalendarDay {
  const override = overrides.find((item) => item.date === date);
  if (override) {
    return {
      date,
      dayType: override.dayType,
      kind: "manual",
      label: override.note || "Личная корректировка",
      official: true,
    };
  }
  return getProductionDay(date);
}

export function createDayOverride(date: string, dayType: DayType, note = ""): DayOverride {
  return { date, dayType, note: note.trim(), updatedAt: new Date().toISOString() };
}

export function isOfficialCalendarYear(year: number): boolean {
  return Boolean(CALENDAR_SOURCES[year]);
}