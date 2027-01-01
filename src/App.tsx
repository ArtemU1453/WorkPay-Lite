import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent, type TransitionEvent as ReactTransitionEvent, type MouseEvent as ReactMouseEvent } from "react";
import {
  CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight,
  Clock3, House, Settings2, Wallet, X, Pencil, Trash2, Download, ShieldCheck,
  CalendarCheck, RotateCcw, Banknote, Plane,
} from "lucide-react";
import type { DayOverride, DayType, MonthlyPayment, MonthlyWork, PayRate, Vacation, WorkDay } from "./types";
import {
  calculateEarningsCents, durationMinutes, formatDuration, formatMoney,
  hourlyRateCents, monthLabel, parseMoneyToCents, parseHoursToMinutes, rateForDate,
} from "./calculations";
import {
  deleteDayOverride, deleteWorkDay, loadDayOverrides, loadRates, loadWorkDays,
  exportBackup, restoreBackup, saveDayOverride, saveRate, saveWorkDay,
  requestPersistentStorage, hasSafetySnapshot, restoreLatestSafetySnapshot, loadPayments, savePayment, loadVacations, saveVacation, deleteVacation, loadMonthlyWork, saveMonthlyWork,
} from "./storage";
import { createDayOverride, getEffectiveDay, getProductionDay, CALENDAR_SOURCES } from "./productionCalendar";

type Tab = "home" | "timesheet" | "payment" | "stats" | "settings";
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
};
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`;
const dateObject = (date: string) => new Date(date + "T12:00:00");
const dateLong = (date: string) => new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(dateObject(date));
const normalizeTimeInput = (value: string): string | null => {
  const raw = value.trim();
  let hours: number;
  let minutes: number;
  if (/^\d{3,4}$/.test(raw)) {
    const digits = raw.padStart(4, "0");
    hours = Number(digits.slice(0, 2));
    minutes = Number(digits.slice(2));
  } else {
    const match = raw.match(/^(\d{1,2}):([0-5]\d)$/);
    if (!match) return null;
    hours = Number(match[1]);
    minutes = Number(match[2]);
  }
  if (hours > 23 || minutes > 59) return null;
  return String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0");
};

function App() {
  const [tab, setTab] = useState<Tab>("home");
  const [rates, setRates] = useState<PayRate[]>([]);
  const [days, setDays] = useState<WorkDay[]>([]);
  const [monthlyWork, setMonthlyWork] = useState<MonthlyWork[]>([]);
  const [regularHoursInput, setRegularHoursInput] = useState("");
  const [specialHoursInput, setSpecialHoursInput] = useState("");
  const [monthlyWorkError, setMonthlyWorkError] = useState("");
  const [monthlyWorkSaved, setMonthlyWorkSaved] = useState(false);
  const [overrides, setOverrides] = useState<DayOverride[]>([]);
  const [payments, setPayments] = useState<MonthlyPayment[]>([]);
  const [vacations, setVacations] = useState<Vacation[]>([]);
  const [vacationStart, setVacationStart] = useState(today());
  const [vacationEnd, setVacationEnd] = useState(today());
  const [vacationError, setVacationError] = useState("");
  const [vacationPanelOpen, setVacationPanelOpen] = useState(false);
  const [paymentMonth, setPaymentMonth] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [advanceInput, setAdvanceInput] = useState("");
  const [bankSalaryInput, setBankSalaryInput] = useState("");
  const [vacationCardInput, setVacationCardInput] = useState("");
  const [cashInput, setCashInput] = useState("");
  const [bonusInput, setBonusInput] = useState("");
  useEffect(() => { const p = payments.find((item) => item.month === monthKey(paymentMonth)); setAdvanceInput(p ? (p.advanceCents/100).toFixed(2) : ""); setBankSalaryInput(p ? (p.bankSalaryCents/100).toFixed(2) : ""); setVacationCardInput(p ? ((p.vacationCardCents ?? 0)/100).toFixed(2) : ""); setCashInput(p ? (p.cashCents/100).toFixed(2) : ""); setBonusInput(p ? (p.bonusCents/100).toFixed(2) : ""); setPaymentError(""); }, [paymentMonth, payments]);
  const [paymentError, setPaymentError] = useState("");
  const [ready, setReady] = useState(false);
  const [month, setMonth] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [homeMonthOffset, setHomeMonthOffset] = useState<0 | -1>(0);
  const [expandedStatsYear, setExpandedStatsYear] = useState<number | null>(new Date().getFullYear());
  const [selectedStatsMonth, setSelectedStatsMonth] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [editing, setEditing] = useState<WorkDay | null>(null);
  const [error, setError] = useState("");
  const [date, setDate] = useState(today());
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("17:00");
  const [dayType, setDayType] = useState<DayType>("workday");
  const [workRate, setWorkRate] = useState("0.00");
  const [specialRate, setSpecialRate] = useState("0.00");
  const [effectiveFrom, setEffectiveFrom] = useState(today());
  const [overrideType, setOverrideType] = useState<DayType>("workday");
  const [overrideNote, setOverrideNote] = useState("");
  const [backupStatus, setBackupStatus] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [persistentStorage, setPersistentStorage] = useState<boolean | null>(null);
  const [hasSafetyBackup, setHasSafetyBackup] = useState(false);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const activeDialogRef = useRef<HTMLElement>(null);
  const sheetGestureRef = useRef<{ pointerId: number; startY: number; lastY: number; lastAt: number; velocity: number } | null>(null);
  const [sheetDrag, setSheetDrag] = useState({ offset: 0, active: false });

  useEffect(() => {
    Promise.all([loadRates(), loadWorkDays(), loadDayOverrides(), loadPayments(), loadVacations(), loadMonthlyWork()]).then(async ([r, d, o, p, v, mw]) => {
      setRates(r); setDays(d); setOverrides(o); setPayments(p); setVacations(v); setMonthlyWork(mw);
      const latest = [...r].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
      if (latest) {
        setWorkRate((latest.workdayRateCents / 100).toFixed(2));
        setSpecialRate((latest.specialRateCents / 100).toFixed(2));
      }
      const [persistent, safetyAvailable] = await Promise.all([requestPersistentStorage(), hasSafetySnapshot()]);
      setPersistentStorage(persistent);
      setHasSafetyBackup(safetyAvailable);
      setReady(true);
    }).catch(() => setError("Не удалось открыть локальную базу данных."));
  }, []);

  const homeMonth = new Date(new Date().getFullYear(), new Date().getMonth() + homeMonthOffset, 1);
  const homeMonthDays = days.filter((d) => d.date.startsWith(monthKey(homeMonth)));
  const homeVacationDays = vacations.flatMap((v) => v.days).filter((d) => d.date.startsWith(monthKey(homeMonth)));
  const homeMonthRecord = monthlyWork.find((item) => item.month === monthKey(homeMonth));
  const homeMonthMonthlyMinutes = (homeMonthRecord?.regularMinutes ?? 0) + (homeMonthRecord?.specialMinutes ?? 0);
  const homeMonthMonthlyCents = homeMonthRecord?.earningsCents ?? 0;
  const homeMonthCents = homeMonthDays.reduce((sum, d) => sum + d.earningsCents, 0) + homeVacationDays.reduce((sum,d)=>sum+d.earningsCents,0) + homeMonthMonthlyCents;
  const homeMonthMinutes = homeMonthDays.reduce((sum, d) => sum + d.durationMinutes, 0) + homeVacationDays.reduce((sum,d)=>sum+d.durationMinutes,0) + homeMonthMonthlyMinutes;
  const homeMonthLabel = monthLabel(homeMonth);
  const currentMonthDays = days.filter((d) => d.date.startsWith(monthKey(month)));
  const currentVacationDays = vacations.flatMap((v)=>v.days).filter((d)=>d.date.startsWith(monthKey(month)));
  const totalMonthCents = currentMonthDays.reduce((sum, d) => sum + d.earningsCents, 0) + (monthlyWork.find((item)=>item.month===monthKey(month))?.earningsCents ?? 0) + currentVacationDays.reduce((sum,d)=>sum+d.earningsCents,0);
  const totalMonthMinutes = currentMonthDays.reduce((sum, d) => sum + d.durationMinutes, 0) + (monthlyWork.find((item)=>item.month===monthKey(month))?.regularMinutes ?? 0) + (monthlyWork.find((item)=>item.month===monthKey(month))?.specialMinutes ?? 0) + currentVacationDays.reduce((sum,d)=>sum+d.durationMinutes,0);
  const totalAllCents = days.reduce((sum, d) => sum + d.earningsCents, 0) + monthlyWork.reduce((sum, item) => sum + item.earningsCents, 0) + vacations.reduce((sum,v)=>sum+v.days.reduce((n,d)=>n+d.earningsCents,0),0) + payments.reduce((sum,p)=>sum+(p.bonusCents??0),0);
  const selectedProductionDay = selectedDate ? getProductionDay(selectedDate) : null;
  const selectedEffectiveDay = selectedDate ? getEffectiveDay(selectedDate, overrides) : null;
  const selectedOverride = selectedDate ? overrides.find((item) => item.date === selectedDate) : undefined;
  const selectedWorkDay = selectedDate ? days.find((item) => item.date === selectedDate) : undefined;
  const dialogOpen = editorOpen || Boolean(selectedDate && selectedEffectiveDay && selectedProductionDay);

  useEffect(() => {
    const record = monthlyWork.find((item) => item.month === monthKey(homeMonth));
    setRegularHoursInput(record ? (record.regularMinutes / 60).toString() : "");
    setSpecialHoursInput(record ? (record.specialMinutes / 60).toString() : "");
    setMonthlyWorkError(""); setMonthlyWorkSaved(false);
  }, [homeMonthOffset, monthlyWork]);

  useEffect(() => {
    if (!dialogOpen) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const dialog = activeDialogRef.current;
    const focusFrame = window.requestAnimationFrame(() => {
      const initial = dialog?.querySelector<HTMLElement>("[data-dialog-initial-focus]");
      const first = dialog?.querySelector<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]):not(.time-wheel), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      (initial ?? first ?? dialog)?.focus({ preventScroll: true });
    });

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeActiveDialog();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;

      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]):not(.time-wheel), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((element) => element.getAttribute("aria-hidden") !== "true");
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleDialogKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus({ preventScroll: true });
    };
  }, [dialogOpen, editorOpen, selectedDate]);

  function closeActiveDialog() {
    if (selectedDate) setSelectedDate(null);
    else setEditorOpen(false);
    sheetGestureRef.current = null;
    setSheetDrag({ offset: 0, active: false });
  }

  function handleSheetPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    sheetGestureRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastAt: performance.now(),
      velocity: 0,
    };
    setSheetDrag({ offset: 0, active: true });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleSheetPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = sheetGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const now = performance.now();
    const dt = Math.max(1, now - gesture.lastAt);
    const instant = (event.clientY - gesture.lastY) / dt;
    gesture.velocity = gesture.velocity * 0.65 + instant * 0.35;
    gesture.lastY = event.clientY;
    gesture.lastAt = now;
    setSheetDrag({ offset: Math.max(0, Math.min(260, event.clientY - gesture.startY)), active: true });
  }

  function finishSheetGesture(event: ReactPointerEvent<HTMLDivElement>, cancelled = false) {
    const gesture = sheetGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    sheetGestureRef.current = null;
    const distance = Math.max(0, event.clientY - gesture.startY);
    const projected = distance + Math.max(0, gesture.velocity) * 150;
    if (!cancelled && (projected > 120 || (gesture.velocity > 0.8 && distance > 30))) {
      closeActiveDialog();
      return;
    }
    setSheetDrag({ offset: 0, active: false });
  }

  function openEdit(day: WorkDay) {
    setEditing(day); setDate(day.date); setStart(day.startTime); setEnd(day.endTime);
    setDayType(day.dayType); setError(""); setSelectedDate(null); setEditorOpen(true);
  }
  function openCalendarDay(selected: string) {
    setSelectedDate(selected);
    const current = overrides.find((item) => item.date === selected);
    const effective = getEffectiveDay(selected, overrides);
    setOverrideType(effective.dayType);
    setOverrideNote(current?.note ?? "");
    setError("");
  }

  async function submitDay() {
    try {
      const normalizedStart = normalizeTimeInput(start);
      const normalizedEnd = normalizeTimeInput(end);
      if (!normalizedStart || !normalizedEnd) {
        setError("Введи время в формате ЧЧММ или ЧЧ:ММ. Например: 0830 или 08:30.");
        return;
      }
      setStart(normalizedStart);
      setEnd(normalizedEnd);
      const minutes = durationMinutes(normalizedStart, normalizedEnd);
      if (vacations.some((v)=>v.days.some((item)=>item.date===date))) { setError("На эту дату оформлен отпуск. Удали отпуск перед добавлением смены."); return; }
      if (days.some((d) => d.date === date && d.id !== editing?.id)) {
        setError("На эту дату уже есть смена. Открой её из табеля для редактирования."); return;
      }
      const keepOriginalRate = Boolean(editing && editing.date === date && editing.dayType === dayType);
      const rate = keepOriginalRate ? undefined : rateForDate(rates, date);
      if (!keepOriginalRate && !rate) { setError("Для этой даты нет настроенного тарифа."); return; }
      const rateCents = keepOriginalRate ? editing!.appliedRateCents : hourlyRateCents(rate!, dayType);
      const record: WorkDay = {
        id: editing?.id ?? crypto.randomUUID(), date, startTime: normalizedStart, endTime: normalizedEnd,
        durationMinutes: minutes, dayType, appliedRateCents: rateCents,
        earningsCents: calculateEarningsCents(minutes, rateCents),
        payRateId: keepOriginalRate ? editing!.payRateId : rate!.id,
        createdAt: editing?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(),
      };
      await saveWorkDay(record);
      setDays((old) => [record, ...old.filter((d) => d.id !== record.id)].sort((a, b) => b.date.localeCompare(a.date)));
      setEditorOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить смену.");
    }
  }

  async function submitMonthlyWork() {
    const regularMinutes = parseHoursToMinutes(regularHoursInput || "0");
    const specialMinutes = parseHoursToMinutes(specialHoursInput || "0");
    if (regularMinutes === null || specialMinutes === null) { setMonthlyWorkError("Введи количество часов числом, например 168 или 12,5."); return; }
    const key = monthKey(homeMonth);
    const lastDay = new Date(homeMonth.getFullYear(), homeMonth.getMonth() + 1, 0);
    const lastDate = `${lastDay.getFullYear()}-${String(lastDay.getMonth()+1).padStart(2,"0")}-${String(lastDay.getDate()).padStart(2,"0")}`;
    const rate = rateForDate(rates, lastDate);
    if (!rate) { setMonthlyWorkError("Для выбранного месяца не настроен тариф."); return; }
    const record: MonthlyWork = { month:key, regularMinutes, specialMinutes, regularRateCents:rate.workdayRateCents, specialRateCents:rate.specialRateCents, earningsCents:calculateEarningsCents(regularMinutes,rate.workdayRateCents)+calculateEarningsCents(specialMinutes,rate.specialRateCents), updatedAt:new Date().toISOString() };
    try { await saveMonthlyWork(record); setMonthlyWork((old)=>[...old.filter((item)=>item.month!==key),record].sort((x,y)=>x.month.localeCompare(y.month))); setMonthlyWorkError(""); setMonthlyWorkSaved(true); }
    catch { setMonthlyWorkError("Не удалось сохранить месячные часы."); }
  }

  async function submitVacation() {
    setVacationError("");
    if (!vacationStart || !vacationEnd || vacationEnd < vacationStart) { setVacationError("Дата окончания должна быть не раньше даты начала."); return; }
    if (vacations.some((v)=>vacationStart<=v.endDate && vacationEnd>=v.startDate)) { setVacationError("Этот период пересекается с уже оформленным отпуском."); return; }
    try {
      const entries: Vacation["days"] = [];
      const cursor = dateObject(vacationStart);
      const last = dateObject(vacationEnd);
      while (cursor <= last) {
        const key = `${cursor.getFullYear()}-${String(cursor.getMonth()+1).padStart(2,"0")}-${String(cursor.getDate()).padStart(2,"0")}`;
        if (getEffectiveDay(key, overrides).dayType === "workday") {
          const rate = rateForDate(rates, key);
          if (!rate) throw new Error(`На ${dateLong(key)} не настроен тариф.`);
          if (days.some((d)=>d.date===key)) throw new Error(`На ${dateLong(key)} уже записана рабочая смена. Удали или перенеси её перед оформлением отпуска.`);
          entries.push({ date:key, durationMinutes:480, appliedRateCents:rate.workdayRateCents, earningsCents:calculateEarningsCents(480,rate.workdayRateCents), payRateId:rate.id });
        }
        cursor.setDate(cursor.getDate()+1);
      }
      if (!entries.length) throw new Error("В выбранном периоде нет оплачиваемых рабочих дней.");
      const record: Vacation = { id:crypto.randomUUID(), startDate:vacationStart, endDate:vacationEnd, days:entries, createdAt:new Date().toISOString() };
      await saveVacation(record);
      setVacations((old)=>[...old,record].sort((a,b)=>a.startDate.localeCompare(b.startDate)));
      setVacationError("");
    } catch(e) { setVacationError(e instanceof Error?e.message:"Не удалось сохранить отпуск."); }
  }

  async function removeVacation(id:string) {
    if (!window.confirm("Удалить этот период отпуска и его начисления?")) return;
    await deleteVacation(id);
    setVacations((old)=>old.filter((v)=>v.id!==id));
  }

  async function submitRate() {
    const work = parseMoneyToCents(workRate);
    const special = parseMoneyToCents(specialRate);
    if (!effectiveFrom || work === null || special === null) {
      setError("Введи оба тарифа числом: например 16,00 или 16.00. Допускается не более двух знаков после разделителя.");
      return;
    }
    if (rates.some((r) => r.effectiveFrom === effectiveFrom)) {
      setError("На эту дату уже существует версия тарифов."); return;
    }
    const version: PayRate = {
      id: crypto.randomUUID(), effectiveFrom, workdayRateCents: work,
      specialRateCents: special, createdAt: new Date().toISOString(),
    };
    try {
      await saveRate(version);
      setRates((old) => [...old, version].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)));
      setError("");
    } catch {
      setError("Не удалось сохранить тарифы в локальную базу. Проверь доступное место и повтори попытку.");
    }
  }


  async function handleExportBackup() {
    try {
      setBackupBusy(true);
      const backup = await exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `workpay-lite-backup-${today()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupStatus("Резервная копия подготовлена. Сохрани файл в iCloud Drive или другом надёжном месте.");
    } catch {
      setBackupStatus("Не удалось создать резервную копию.");
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleImportBackup(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      setBackupBusy(true);
      const parsed: unknown = JSON.parse(await file.text());
      if (!window.confirm("Восстановить данные из этой копии? Текущие данные будут заменены. Перед заменой WorkPay сохранит внутреннюю резервную точку.")) return;
      await restoreBackup(parsed);
      const [nextRates, nextDays, nextOverrides, nextVacations, nextPayments, nextMonthlyWork] = await Promise.all([loadRates(), loadWorkDays(), loadDayOverrides(), loadVacations(), loadPayments(), loadMonthlyWork()]);
      setRates(nextRates);
      setDays(nextDays);
      setOverrides(nextOverrides);
      setVacations(nextVacations);
      setPayments(nextPayments);
      setMonthlyWork(nextMonthlyWork);
      const latest = [...nextRates].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
      if (latest) {
        setWorkRate((latest.workdayRateCents / 100).toFixed(2));
        setSpecialRate((latest.specialRateCents / 100).toFixed(2));
      }
      setHasSafetyBackup(await hasSafetySnapshot());
      setBackupStatus("Данные успешно восстановлены.");
    } catch (e) {
      setBackupStatus(e instanceof Error ? e.message : "Не удалось восстановить резервную копию.");
    } finally {
      setBackupBusy(false);
      input.value = "";
    }
  }

  async function handleRestoreSafetyBackup() {
    if (!window.confirm("Вернуть данные, которые были на устройстве непосредственно перед последним восстановлением? Текущие данные будут заменены.")) return;
    try {
      setBackupBusy(true);
      await restoreLatestSafetySnapshot();
      const [nextRates, nextDays, nextOverrides] = await Promise.all([loadRates(), loadWorkDays(), loadDayOverrides()]);
      setRates(nextRates); setDays(nextDays); setOverrides(nextOverrides);
      const latest = [...nextRates].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
      if (latest) {
        setWorkRate((latest.workdayRateCents / 100).toFixed(2));
        setSpecialRate((latest.specialRateCents / 100).toFixed(2));
      }
      setHasSafetyBackup(await hasSafetySnapshot());
      setBackupStatus("Предыдущие данные восстановлены.");
    } catch (e) {
      setBackupStatus(e instanceof Error ? e.message : "Не удалось вернуть предыдущие данные.");
    } finally {
      setBackupBusy(false);
    }
  }

  async function saveOverride() {
    if (!selectedDate) return;
    const value = createDayOverride(selectedDate, overrideType, overrideNote);
    await saveDayOverride(value);
    setOverrides((old) => [...old.filter((item) => item.date !== selectedDate), value]);
    setSelectedDate(null);
  }
  async function resetOverride() {
    if (!selectedDate) return;
    await deleteDayOverride(selectedDate);
    setOverrides((old) => old.filter((item) => item.date !== selectedDate));
    setOverrideType(getProductionDay(selectedDate).dayType);
    setOverrideNote("");
  }

  const nav = [
    { id: "home" as const, label: "Главная", icon: House },
    { id: "timesheet" as const, label: "Табель", icon: CalendarDays },
    { id: "payment" as const, label: "Оплата", icon: Banknote },
    { id: "stats" as const, label: "Статистика", icon: ChartNoAxesCombined },
    { id: "settings" as const, label: "Настройки", icon: Settings2 },
  ];
  const activeTitle = nav.find((n) => n.id === tab)?.label ?? "WorkPay Lite";

  if (!ready) return <main className="loading"><div className="brand-mark">W</div><span>Открываем WorkPay Lite…</span>{error && <p className="error">{error}</p>}</main>;

  return (
    <div className="app-shell">
      <header className="topbar"><div className="brand"><div className="brand-mark">W</div><span>WorkPay Lite</span></div><span className="topbar-context">{activeTitle}</span></header>
      <main className="content">
        {tab === "home" && <>
          <div className="home-month-switch" aria-label="Период начислений">
            <button className={homeMonthOffset === 0 ? "selected" : ""} onClick={() => setHomeMonthOffset(0)}>Текущий</button>
            <button className={homeMonthOffset === -1 ? "selected" : ""} onClick={() => setHomeMonthOffset(-1)}>Прошлый</button>
          </div>
          <div className="eyebrow home-month-label">{homeMonthLabel}</div>
          <section className="hero-card"><div className="hero-top"><span>Начислено за {homeMonthOffset === 0 ? "текущий" : "прошлый"} месяц</span><Wallet size={19}/></div><div className="hero-amount">{formatMoney(homeMonthCents)}</div><div className="hero-foot"><span>{formatDuration(homeMonthMinutes)} · рабочее время и отпуск</span><span>{homeMonthRecord ? "Месячный учёт внесён" : "Часы ещё не внесены"}</span></div></section>
          <div className="section-heading"><h2>Быстрый обзор</h2><span>{homeMonthOffset === 0 ? "Текущий месяц" : "Прошлый месяц"}</span></div>
          <div className="metric-grid"><div className="metric-card"><Clock3/><span>Обычные часы</span><strong>{formatDuration(homeMonthRecord?.regularMinutes ?? 0)}</strong></div><div className="metric-card"><CalendarDays/><span>Выходные и праздники</span><strong>{formatDuration(homeMonthRecord?.specialMinutes ?? 0)}</strong></div></div>
          <section className="settings-card monthly-hours-card"><div className="settings-title"><Clock3/><div><strong>Рабочее время за месяц</strong><span>Внеси итоговые часы в конце месяца</span></div></div><div className="form-grid"><label>Общее количество рабочих часов<input inputMode="decimal" placeholder="Например, 168" value={regularHoursInput} onChange={(e)=>setRegularHoursInput(e.target.value)}/></label><label>Выходные и праздничные часы<input inputMode="decimal" placeholder="Например, 12" value={specialHoursInput} onChange={(e)=>setSpecialHoursInput(e.target.value)}/></label></div><p className="muted">Для выходных и праздничных часов применяется единый специальный тариф. Начисление пересчитывается после сохранения.</p><button className="primary-button" onClick={submitMonthlyWork}>Сохранить часы за месяц</button>{monthlyWorkSaved&&<p className="backup-status">Часы за месяц сохранены. Начисление обновлено.</p>}{monthlyWorkError&&<p className="error">{monthlyWorkError}</p>}</section>
          <section className={`settings-card vacation-card${vacationPanelOpen ? " is-open" : ""}`}>
            <button className="vacation-panel-trigger" aria-expanded={vacationPanelOpen} aria-controls="home-vacation-panel" onClick={()=>setVacationPanelOpen((open)=>!open)}>
              <span className="settings-title"><Plane/><span><strong>Отпуск</strong><small>8 часов за каждый рабочий день</small></span></span>
              <ChevronRight className={vacationPanelOpen ? "vacation-panel-chevron expanded" : "vacation-panel-chevron"}/>
            </button>
            {vacationPanelOpen && <div className="vacation-panel-content" id="home-vacation-panel">
              <div className="form-grid"><label>Начало отпуска<div className="rate-date-shell"><span className="rate-date-display">{vacationStart ? new Date(`${vacationStart}T00:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" }) : "Выбрать дату"}</span><input className="rate-effective-date" type="date" aria-label="Начало отпуска" value={vacationStart} onChange={(e)=>setVacationStart(e.target.value)}/></div></label><label>Окончание отпуска<div className="rate-date-shell"><span className="rate-date-display">{vacationEnd ? new Date(`${vacationEnd}T00:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" }) : "Выбрать дату"}</span><input className="rate-effective-date" type="date" min={vacationStart} aria-label="Окончание отпуска" value={vacationEnd} onChange={(e)=>setVacationEnd(e.target.value)}/></div></label></div>
              <p className="muted">Выходные и праздничные дни не оплачиваются. Перенесённые рабочие дни учитываются по календарю Беларуси.</p>
              <button className="primary-button" onClick={submitVacation}>Оформить отпуск</button>
              {vacationError&&<p className="error">{vacationError}</p>}
              {vacations.map((v)=><VacationRow key={v.id} vacation={v} onDelete={()=>removeVacation(v.id)}/>)}
            </div>}
          </section>
          <div className="section-heading"><h2>Учёт времени</h2><span>По итогам месяца</span></div>
          <div className="privacy-note"><ShieldCheck size={16}/> Данные хранятся на этом устройстве</div>
        </>}
        {tab === "timesheet" && <>
          <div className="month-switch"><button className="icon-button" aria-label="Предыдущий месяц" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth()-1, 1))}><ChevronLeft/></button><h1>{monthLabel(month)}</h1><button className="icon-button" aria-label="Следующий месяц" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth()+1, 1))}><ChevronRight/></button></div>
          <Calendar month={month} days={days} overrides={overrides} vacations={vacations} onSelect={openCalendarDay} onMonthChange={(delta) => setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1))}/>
          <div className="calendar-legend"><span><i className="legend-worked"/>Отработано</span><span><i className="legend-weekend"/>Выходной</span><span><i className="legend-holiday"/>Праздник</span><span><i className="legend-transfer"/>Перенос</span><span><i className="legend-vacation"/>Отпуск</span></div>
          <div className="month-summary"><div><span>Начислено</span><strong>{formatMoney(totalMonthCents)}</strong></div><div><span>Время</span><strong>{formatDuration(totalMonthMinutes)}</strong></div><div><span>Дней</span><strong>{currentMonthDays.length+currentVacationDays.length}</strong></div></div>
          <div className="section-heading"><h2>Учёт месяца и отпуск</h2><span>{monthlyWork.find((item)=>item.month===monthKey(month)) ? "Часы внесены" : "Нет записи"}</span></div>
          <div className="shift-list">{monthlyWork.find((item)=>item.month===monthKey(month))&&<div className="stats-row"><div><strong>Обычные часы</strong><span>{formatDuration(monthlyWork.find((item)=>item.month===monthKey(month))!.regularMinutes)}</span></div><b>{formatMoney(calculateEarningsCents(monthlyWork.find((item)=>item.month===monthKey(month))!.regularMinutes,monthlyWork.find((item)=>item.month===monthKey(month))!.regularRateCents))}</b></div>}{monthlyWork.find((item)=>item.month===monthKey(month))&&<div className="stats-row"><div><strong>Выходные и праздники</strong><span>{formatDuration(monthlyWork.find((item)=>item.month===monthKey(month))!.specialMinutes)}</span></div><b>{formatMoney(calculateEarningsCents(monthlyWork.find((item)=>item.month===monthKey(month))!.specialMinutes,monthlyWork.find((item)=>item.month===monthKey(month))!.specialRateCents))}</b></div>}{vacations.filter((v)=>v.days.some((d)=>d.date.startsWith(monthKey(month)))).map((v)=><VacationRow key={v.id} vacation={v} onDelete={()=>removeVacation(v.id)}/>)}{!monthlyWork.some((item)=>item.month===monthKey(month))&&currentMonthDays.length===0&&currentVacationDays.length===0&&<EmptyState text="За этот месяц часы ещё не внесены."/>}</div>
        </>}
        
        {tab === "payment" && (() => {
          const key = monthKey(paymentMonth);
          const salaryEarned = days.filter((d) => d.date.startsWith(key)).reduce((sum, d) => sum + d.earningsCents, 0) + (monthlyWork.find((item)=>item.month===key)?.earningsCents ?? 0);
          const vacationEarned = vacations.flatMap((v)=>v.days).filter((d)=>d.date.startsWith(key)).reduce((sum,d)=>sum+d.earningsCents,0);
          const earned = salaryEarned + vacationEarned;
          const current = payments.find((p) => p.month === key);
          const advance = current?.advanceCents ?? 0;
          const bankSalary = current?.bankSalaryCents ?? 0;
          const vacationCard = current?.vacationCardCents ?? 0;
          const cash = current?.cashCents ?? 0;
          const cashDue = Math.max(0, earned - advance - bankSalary - vacationCard - cash);
          const paid = advance + bankSalary + vacationCard + cash;
          const moneyField = (label: string, value: string, setter: (value: string) => void, hint?: string) => <label>{label}<input inputMode="decimal" placeholder="0,00" value={value} onChange={(e) => setter(e.target.value)}/>{hint && <small className="muted">{hint}</small>}</label>;
          async function submitPayments() {
            const a = parseMoneyToCents(advanceInput || "0");
            const b = parseMoneyToCents(bankSalaryInput || "0");
            const v = parseMoneyToCents(vacationCardInput || "0");
            const c = parseMoneyToCents(cashInput || "0");
            const pr = parseMoneyToCents(bonusInput || "0");
            if (a === null || b === null || v === null || c === null || pr === null) { setPaymentError("Проверь суммы. Используй формат 150,00."); return; }
            const record: MonthlyPayment = { month: key, advanceCents: a, bankSalaryCents: b, vacationCardCents: v, cashCents: c, bonusCents: pr, updatedAt: new Date().toISOString() };
            try { await savePayment(record); setPayments((old) => [...old.filter((p) => p.month !== key), record]); setPaymentError(""); }
            catch { setPaymentError("Не удалось сохранить выплаты в локальную базу."); }
          }
          return <>
            <div className="month-switch"><button className="icon-button" aria-label="Предыдущий месяц" onClick={() => setPaymentMonth(new Date(paymentMonth.getFullYear(), paymentMonth.getMonth()-1, 1))}><ChevronLeft/></button><h1>{monthLabel(paymentMonth)}</h1><button className="icon-button" aria-label="Следующий месяц" onClick={() => setPaymentMonth(new Date(paymentMonth.getFullYear(), paymentMonth.getMonth()+1, 1))}><ChevronRight/></button></div>
            <section className="hero-card compact"><span>Начислено за месяц</span><div className="hero-amount">{formatMoney(earned)}</div><span>{formatMoney(paid)} выплачено из начисленного</span></section>
            <section className="settings-card payment-card">
              <div className="payment-line"><div><strong>Аванс на карту</strong><span>Первая выплата</span></div><b>{formatMoney(advance)}</b></div>
              <div className="payment-line"><div><strong>Основная часть на карту</strong><span>Выплата в следующем месяце</span></div><b>{formatMoney(bankSalary)}</b></div>
              <div className="payment-line"><div><strong>Отпускные на карту</strong><span>Начислено за отпуск: {formatMoney(vacationEarned)}</span></div><b>{formatMoney(vacationCard)}</b></div>
              <div className="payment-line"><div><strong>Наличными</strong><span>Внесено наличными</span></div><b>{formatMoney(cash)}</b></div>
              <div className="payment-due"><span>Осталось получить наличными</span><strong>{formatMoney(cashDue)}</strong></div>
              <div className="payment-status"><span>Статус зарплаты</span><b className={cashDue===0?"paid":"pending"}>{cashDue===0?"Оплачено":"Ожидает выплату"}</b></div>
            </section>
            <section className="settings-card">
              <div className="settings-title"><Banknote/><div><strong>Внести выплаты</strong><span>Укажи фактически полученные суммы</span></div></div>
              {moneyField("Аванс на карту, Br", advanceInput, setAdvanceInput)}
              {moneyField("Основная часть на карту, Br", bankSalaryInput, setBankSalaryInput)}
              {moneyField("Отпускные на карту, Br", vacationCardInput, setVacationCardInput, "Укажи фактически полученную на карту сумму отпускных.")}
              {moneyField("Наличными, Br", cashInput, setCashInput, "Можно вносить частями. Остаток пересчитается автоматически.")}
              <button className="primary-button" onClick={submitPayments}>Сохранить выплаты</button>
              {paymentError && <p className="error">{paymentError}</p>}
            </section>
            <section className="settings-card bonus-card">
              <div className="settings-title"><Banknote/><div><strong>Премия</strong><span>Отдельно от зарплаты и графика работы</span></div></div>
              {moneyField("Премия за месяц, Br", bonusInput, setBonusInput, "Не влияет на остаток наличными и статус оплаты зарплаты.")}
              <button className="secondary-button" onClick={submitPayments}>Сохранить премию</button>
            </section>
          </>;
        })()}
        {tab === "stats" && <>
          <div className="eyebrow">Вся история WorkPay Lite</div><h1 className="page-title">Статистика</h1>
          {selectedStatsMonth ? (() => {
            const rows = days.filter((d) => d.date.startsWith(selectedStatsMonth)).sort((a,b)=>b.date.localeCompare(a.date));
            const monthVacationDays = vacations.flatMap((v)=>v.days).filter((d)=>d.date.startsWith(selectedStatsMonth));
            const monthBonus = payments.find((p) => p.month === selectedStatsMonth)?.bonusCents ?? 0;
            const monthlyRecord = monthlyWork.find((item)=>item.month===selectedStatsMonth);
            const cents = rows.reduce((sum,d)=>sum+d.earningsCents,0) + (monthlyRecord?.earningsCents ?? 0) + monthVacationDays.reduce((sum,d)=>sum+d.earningsCents,0) + monthBonus;
            const minutes = rows.reduce((sum,d)=>sum+d.durationMinutes,0) + (monthlyRecord?.regularMinutes ?? 0) + (monthlyRecord?.specialMinutes ?? 0) + monthVacationDays.reduce((sum,d)=>sum+d.durationMinutes,0);
            const label = monthLabel(dateObject(selectedStatsMonth + "-15"));
            return <>
              <button className="stats-back" onClick={()=>setSelectedStatsMonth(null)}><ChevronLeft size={17}/> Все годы</button>
              <div className="eyebrow">{selectedStatsMonth.slice(0,4)} год</div>
              <h2 className="stats-detail-title">{label}</h2>
              <section className="hero-card compact"><span>Начислено за месяц</span><div className="hero-amount">{formatMoney(cents)}</div><span>{formatDuration(minutes)} · {monthlyRecord ? "месячный учёт" : `${rows.length} смен`} · {monthVacationDays.length} отпускных дней</span></section>
              <div className="stats-row bonus-stats-row"><div><strong>Премия</strong><span>Отдельно от начислений за смены</span></div><b>{formatMoney(monthBonus)}</b></div>
              <div className="section-heading"><h2>Учёт месяца и отпуск</h2><span>{monthlyRecord ? "Внесён" : "Нет записи"}</span></div>
              <div className="shift-list">{monthlyRecord&&<div className="stats-row"><div><strong>Обычные часы</strong><span>{formatDuration(monthlyRecord.regularMinutes)}</span></div><b>{formatMoney(calculateEarningsCents(monthlyRecord.regularMinutes,monthlyRecord.regularRateCents))}</b></div>}{monthlyRecord&&<div className="stats-row"><div><strong>Выходные и праздники</strong><span>{formatDuration(monthlyRecord.specialMinutes)}</span></div><b>{formatMoney(calculateEarningsCents(monthlyRecord.specialMinutes,monthlyRecord.specialRateCents))}</b></div>}{rows.map((d)=><ShiftRow key={d.id} day={d} onClick={()=>openEdit(d)}/>)}{vacations.filter((v)=>v.days.some((d)=>d.date.startsWith(selectedStatsMonth))).map((v)=><VacationRow key={v.id} vacation={v} onDelete={()=>removeVacation(v.id)}/>)}{!monthlyRecord&&rows.length===0&&monthVacationDays.length===0&&<EmptyState text="В этом месяце нет записей."/>}</div>
            </>;
          })() : <>
            <section className="stats-overview" aria-label="Начисления за разные периоды">
              <div className="stats-period stats-period-month">
                <span>Этот месяц</span>
                <strong>{formatMoney(days.filter((d)=>d.date.startsWith(monthKey(new Date()))).reduce((sum,d)=>sum+d.earningsCents,0)+(monthlyWork.find((item)=>item.month===monthKey(new Date()))?.earningsCents??0)+vacations.flatMap((v)=>v.days).filter((d)=>d.date.startsWith(monthKey(new Date()))).reduce((sum,d)=>sum+d.earningsCents,0)+payments.filter((p)=>p.month===monthKey(new Date())).reduce((sum,p)=>sum+(p.bonusCents??0),0))}</strong>
              </div>
              <div className="stats-period stats-period-year">
                <span>Этот год</span>
                <strong>{formatMoney(days.filter((d)=>d.date.startsWith(String(new Date().getFullYear()))).reduce((sum,d)=>sum+d.earningsCents,0)+monthlyWork.filter((item)=>item.month.startsWith(String(new Date().getFullYear()))).reduce((sum,item)=>sum+item.earningsCents,0)+vacations.flatMap((v)=>v.days).filter((d)=>d.date.startsWith(String(new Date().getFullYear()))).reduce((sum,d)=>sum+d.earningsCents,0)+payments.filter((p)=>p.month.startsWith(String(new Date().getFullYear()))).reduce((sum,p)=>sum+(p.bonusCents??0),0))}</strong>
              </div>
              <div className="stats-period stats-period-all">
                <span>Всё время</span>
                <strong>{formatMoney(totalAllCents)}</strong>
              </div>
            </section>
            <div className="section-heading"><h2>По годам</h2><span>{new Set([...days.map(d=>d.date.slice(0,4)),...monthlyWork.map(item=>item.month.slice(0,4)),...vacations.flatMap(v=>v.days.map(d=>d.date.slice(0,4))),...payments.map(p=>p.month.slice(0,4))]).size} лет</span></div>
            <div className="stats-list">{Array.from(new Set([...days.map((d)=>Number(d.date.slice(0,4))),...monthlyWork.map((item)=>Number(item.month.slice(0,4))),...vacations.flatMap(v=>v.days.map(d=>Number(d.date.slice(0,4)))),...payments.map((p)=>Number(p.month.slice(0,4)))])).sort((a,b)=>b-a).map((year)=>{
              const yearRows=days.filter((d)=>d.date.startsWith(String(year)));
              const yearVacationDays=vacations.flatMap(v=>v.days).filter(d=>d.date.startsWith(String(year)));
              const yearMonthly=monthlyWork.filter((item)=>item.month.startsWith(String(year)));
              const yearCents=yearRows.reduce((sum,d)=>sum+d.earningsCents,0)+yearMonthly.reduce((sum,item)=>sum+item.earningsCents,0)+yearVacationDays.reduce((sum,d)=>sum+d.earningsCents,0)+payments.filter((p)=>p.month.startsWith(String(year))).reduce((sum,p)=>sum+(p.bonusCents??0),0);
              const yearMinutes=yearRows.reduce((sum,d)=>sum+d.durationMinutes,0)+yearMonthly.reduce((sum,item)=>sum+item.regularMinutes+item.specialMinutes,0)+yearVacationDays.reduce((sum,d)=>sum+d.durationMinutes,0);
              const isExpanded=expandedStatsYear===year;
              const yearPayments=payments.filter((p)=>p.month.startsWith(String(year)));
              const monthKeys=Array.from(new Set([...yearRows.map((d)=>d.date.slice(0,7)),...yearMonthly.map((item)=>item.month),...yearVacationDays.map((d)=>d.date.slice(0,7)),...yearPayments.map((p)=>p.month)])).sort().reverse();
              return <section className="stats-year" key={year}>
                <button className="stats-row stats-year-row" aria-expanded={isExpanded} onClick={()=>setExpandedStatsYear(isExpanded?null:year)}>
                  <div><strong>{year}</strong><span>{formatDuration(yearMinutes)} · {yearMonthly.length ? "месячный учёт" : `${yearRows.length} смен`} · {yearVacationDays.length} отпускных дней</span></div>
                  <b>{formatMoney(yearCents)}</b><ChevronRight className={isExpanded?"stats-chevron expanded":"stats-chevron"}/>
                </button>
                {isExpanded&&<div className="stats-month-list">{monthKeys.map((key)=>{
                  const rows=yearRows.filter((d)=>d.date.startsWith(key));
                  const vacationRows=yearVacationDays.filter((d)=>d.date.startsWith(key));
                  const cents=rows.reduce((sum,d)=>sum+d.earningsCents,0)+(yearMonthly.find((item)=>item.month===key)?.earningsCents??0)+vacationRows.reduce((sum,d)=>sum+d.earningsCents,0)+(payments.find((p)=>p.month===key)?.bonusCents??0);
                  const monthlyItem=yearMonthly.find((item)=>item.month===key);
                   const minutes=rows.reduce((sum,d)=>sum+d.durationMinutes,0)+(monthlyItem?.regularMinutes??0)+(monthlyItem?.specialMinutes??0)+vacationRows.reduce((sum,d)=>sum+d.durationMinutes,0);
                  return <button className="stats-row stats-month-row" key={key} onClick={()=>setSelectedStatsMonth(key)}>
                    <div><strong>{monthLabel(dateObject(key+"-15"))}</strong><span>{formatDuration(minutes)} · {monthlyItem ? "месячный учёт" : `${rows.length} смен`} · {vacationRows.length} отпускных дней</span></div>
                    <b>{formatMoney(cents)}</b><ChevronRight className="stats-chevron"/>
                  </button>;
                })}</div>}
              </section>;
            })}{days.length===0&&monthlyWork.length===0&&vacations.length===0&&payments.every((p)=>(p.bonusCents??0)===0)&&<EmptyState text="Статистика появится после внесения часов, отпуска или премии."/>}</div>
          </>}
        </>}
        {tab === "settings" && <>
          <div className="eyebrow">WorkPay Lite</div><h1 className="page-title">Настройки</h1>
          <section className="settings-card"><div className="settings-title"><Wallet/><div><strong>Почасовые тарифы</strong><span>BYN · Br за час</span></div></div>
            <label>Рабочие дни, Br/ч<input inputMode="decimal" value={workRate} onChange={(e) => setWorkRate(e.target.value)}/></label>
            <label>Выходные и праздники, Br/ч<input inputMode="decimal" value={specialRate} onChange={(e) => setSpecialRate(e.target.value)}/></label>
            <label>Дата вступления в силу<div className="rate-date-shell"><span className="rate-date-display">{effectiveFrom ? new Date(`${effectiveFrom}T00:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" }) : "Выбрать дату"}</span><input className="rate-effective-date" type="date" aria-label="Дата вступления тарифа в силу" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)}/></div></label>
            <button className="primary-button" onClick={submitRate}>Сохранить новую версию тарифов</button>{error && <p className="error">{error}</p>}
          </section>
          <section className="settings-card"><div className="settings-title"><CalendarDays/><div><strong>Производственный календарь</strong><span>Беларусь · 2026–2027</span></div></div>
            <p className="muted">Календарь Беларуси используется как ориентир. Тип каждой даты можно изменить отдельно в табеле. Для других лет показываются только стандартные субботы и воскресенья, пока не добавлены официальные данные.</p>
            <div className="calendar-source-row"><span>2026</span><a href={CALENDAR_SOURCES[2026]} target="_blank" rel="noreferrer">Источник календаря <Download size={13}/></a></div>
            <div className="calendar-source-row"><span>2027</span><a href={CALENDAR_SOURCES[2027]} target="_blank" rel="noreferrer">Источник календаря <Download size={13}/></a></div>
          </section>
          <section className="settings-card"><div className="settings-title"><Download/><div><strong>Резервная копия</strong><span>Экспорт и восстановление данных</span></div></div>
            <p className="muted">Сохраняется история тарифов, месячные часы, отпуск и личные корректировки календаря. Перед восстановлением текущая база автоматически сохраняется во внутреннюю резервную точку.</p>
            <p className="backup-status">{persistentStorage === true ? "Защита хранилища включена: браузер запросил сохранение данных от автоматической очистки." : persistentStorage === false ? "Браузер не предоставил постоянное хранилище. Регулярно экспортируй копию за пределы устройства." : "Постоянное хранилище этим браузером не поддерживается."}</p>
            <button className="primary-button" disabled={backupBusy} onClick={handleExportBackup}><Download size={16}/>{backupBusy?"Подготовка…":"Экспортировать резервную копию"}</button>
            <input ref={backupInputRef} className="file-input-hidden" type="file" accept="application/json,.json" onChange={handleImportBackup}/>
            <button className="secondary-button" disabled={backupBusy} onClick={()=>backupInputRef.current?.click()}>Выбрать файл для восстановления</button>
            {hasSafetyBackup && <button className="secondary-button" disabled={backupBusy} onClick={handleRestoreSafetyBackup}>Вернуть данные до последнего восстановления</button>}
            {backupStatus && <p className="backup-status">{backupStatus}</p>}
          </section>
          <section className="settings-card"><div className="settings-title"><ShieldCheck/><div><strong>История тарифов</strong><span>Старые версии не удаляются</span></div></div>
            {[...rates].sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)).map((r)=><div className="rate-history" key={r.id}><span>С {dateLong(r.effectiveFrom)}</span><b>{formatMoney(r.workdayRateCents)} / {formatMoney(r.specialRateCents)}</b></div>)}
          </section>
        </>}
      </main>
      <nav className="bottom-nav" aria-label="Основная навигация">{nav.map((item) => {const Icon = item.icon;return <button key={item.id} type="button" aria-current={tab===item.id?"page":undefined} className={tab===item.id?"nav-item active":"nav-item"} onClick={() => setTab(item.id)}><Icon size={20} aria-hidden="true"/><span>{item.label}</span></button>;})}</nav>

      {selectedDate && selectedEffectiveDay && selectedProductionDay && <div className="modal-backdrop" onMouseDown={(e) => {if(e.target===e.currentTarget)closeActiveDialog();}}>
        <section ref={activeDialogRef} className={`editor-sheet day-sheet${sheetDrag.active ? " sheet-dragging" : ""}`} style={{ transform: `translate3d(0, ${sheetDrag.offset}px, 0)` }} role="dialog" aria-modal="true" aria-labelledby="day-sheet-title" tabIndex={-1}><div className="sheet-handle" role="presentation" onPointerDown={handleSheetPointerDown} onPointerMove={handleSheetPointerMove} onPointerUp={(event) => finishSheetGesture(event)} onPointerCancel={(event) => finishSheetGesture(event, true)}/><div className="sheet-heading"><div><span className="eyebrow">Календарь Беларуси</span><h2 id="day-sheet-title">{dateLong(selectedDate)}</h2></div><button className="icon-button" data-dialog-initial-focus aria-label="Закрыть сведения о дне" onClick={closeActiveDialog}><X/></button></div>
          <div className="calendar-day-info"><strong>{selectedEffectiveDay.dayType==="workday"?"Рабочий день":"Выходной / праздник"}</strong><span>{selectedEffectiveDay.label || (selectedEffectiveDay.kind==="weekend"?"Обычный выходной":"По производственному календарю")}</span>
            {selectedProductionDay.official && <small>Производственный календарь {selectedDate.slice(0,4)}</small>}
            {!selectedProductionDay.official && <small className="warning-text">Для этого года нет загруженного официального календаря.</small>}
          </div>
          {selectedWorkDay && <button className="shift-existing" onClick={() => openEdit(selectedWorkDay)}><Clock3 size={16}/> Смена: {selectedWorkDay.startTime}–{selectedWorkDay.endTime} · {formatMoney(selectedWorkDay.earningsCents)}</button>}
          <div className="override-heading"><strong>Личная корректировка</strong><span>Меняет только эту дату</span></div>
          <label>Тип дня<select value={overrideType} onChange={(e)=>setOverrideType(e.target.value as DayType)}><option value="workday">Рабочий день</option><option value="special">Выходной / праздник</option></select></label>
          <label>Комментарий<input value={overrideNote} onChange={(e)=>setOverrideNote(e.target.value)} placeholder="Например, работал вместо выходного"/></label>
          <button className="primary-button" onClick={saveOverride}><CalendarCheck size={17}/> Сохранить корректировку</button>
          {selectedOverride && <button className="secondary-button" onClick={resetOverride}><RotateCcw size={16}/> Вернуть производственный календарь</button>}
          
        </section>
      </div>}

      {editorOpen && <div className="modal-backdrop" onMouseDown={(e) => {if(e.target===e.currentTarget)closeActiveDialog();}}>
        <section ref={activeDialogRef} className={`editor-sheet${sheetDrag.active ? " sheet-dragging" : ""}`} style={{ transform: `translate3d(0, ${sheetDrag.offset}px, 0)` }} role="dialog" aria-modal="true" aria-labelledby="shift-sheet-title" tabIndex={-1}><div className="sheet-handle" role="presentation" onPointerDown={handleSheetPointerDown} onPointerMove={handleSheetPointerMove} onPointerUp={(event) => finishSheetGesture(event)} onPointerCancel={(event) => finishSheetGesture(event, true)}/><div className="sheet-heading"><div><span className="eyebrow">{editing?"Редактирование":"Новая запись"}</span><h2 id="shift-sheet-title">Рабочий день</h2></div><button className="icon-button" data-dialog-initial-focus aria-label="Закрыть редактор рабочего дня" onClick={closeActiveDialog}><X/></button></div>
          <label>Дата<input type="date" value={date} onChange={(e) => {setDate(e.target.value);setDayType(getEffectiveDay(e.target.value, overrides).dayType);}}/></label>
          <div className="form-grid"><label>Начало<div className="time-input-wrap"><input type="text" inputMode="numeric" autoComplete="off" maxLength={5} placeholder="08:00" value={start} onChange={(e)=>setStart(e.target.value.replace(/[^0-9:]/g,"").slice(0,5))} onBlur={()=>{const value=normalizeTimeInput(start);if(value)setStart(value);}}/><input className="time-wheel" type="time" step="60" value={normalizeTimeInput(start) ?? "08:00"} onChange={(e)=>setStart(e.target.value)} aria-label="Выбрать время начала"/></div></label><label>Окончание<div className="time-input-wrap"><input type="text" inputMode="numeric" autoComplete="off" maxLength={5} placeholder="17:00" value={end} onChange={(e)=>setEnd(e.target.value.replace(/[^0-9:]/g,"").slice(0,5))} onBlur={()=>{const value=normalizeTimeInput(end);if(value)setEnd(value);}}/><input className="time-wheel" type="time" step="60" value={normalizeTimeInput(end) ?? "17:00"} onChange={(e)=>setEnd(e.target.value)} aria-label="Выбрать время окончания"/></div></label></div>
          <label>Тип дня<select value={dayType} onChange={(e)=>setDayType(e.target.value as DayType)}><option value="workday">Рабочий день</option><option value="special">Выходной / праздник</option></select></label>
          <div className="preview-box" aria-live="polite" aria-atomic="true"><span>Предварительное начисление</span><strong>{(() => {try {const normalizedStart=normalizeTimeInput(start);const normalizedEnd=normalizeTimeInput(end);if(!normalizedStart||!normalizedEnd)return "—";const mins=durationMinutes(normalizedStart,normalizedEnd);const keep=Boolean(editing&&editing.date===date&&editing.dayType===dayType);const rate=keep?undefined:rateForDate(rates,date);const cents=keep?editing!.appliedRateCents:rate?hourlyRateCents(rate,dayType):null;return cents===null?"Нет тарифа":formatMoney(calculateEarningsCents(mins,cents));}catch{return "—";}})()}</strong></div>
          {error && <p className="error">{error}</p>}
          <button className="primary-button" onClick={submitDay}>{editing?"Сохранить изменения":"Сохранить рабочий день"}</button>
          {editing && <button className="danger-button" onClick={async()=>{if(confirm("Удалить эту рабочую смену?")){await deleteWorkDay(editing.id);setDays((old)=>old.filter((d)=>d.id!==editing.id));setEditorOpen(false);}}}><Trash2 size={16}/> Удалить смену</button>}
        </section>
      </div>}
    </div>
  );
}

function VacationRow({vacation,onDelete}:{vacation:Vacation;onDelete:()=>void}) {
  const amount=vacation.days.reduce((sum,d)=>sum+d.earningsCents,0);
  return <div className="vacation-row"><div className="vacation-row-icon"><Plane size={16}/></div><div className="vacation-row-info"><strong>Отпуск · {new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"short",year:"numeric"}).format(dateObject(vacation.startDate))} – {new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"short",year:"numeric"}).format(dateObject(vacation.endDate))}</strong><span>{vacation.days.length} оплачиваемых дн. · {formatDuration(vacation.days.length*480)}</span></div><b>{formatMoney(amount)}</b><button className="icon-button" aria-label="Удалить отпуск" onClick={onDelete}><Trash2 size={15}/></button></div>;
}

function ShiftRow({day,onClick}:{day:WorkDay;onClick:()=>void}) {
  return <button className="shift-row" onClick={onClick}><div className="shift-date"><strong>{dateObject(day.date).getDate()}</strong><span>{new Intl.DateTimeFormat("ru-RU",{month:"short"}).format(dateObject(day.date))}</span></div><div className="shift-info"><strong>{day.startTime}–{day.endTime}</strong><span>{day.dayType==="workday"?"Рабочий день":"Выходной / праздник"} · {formatDuration(day.durationMinutes)}</span></div><b>{formatMoney(day.earningsCents)}</b><Pencil size={15} className="edit-icon"/></button>;
}

function Calendar({month,days,overrides,vacations,onSelect,onMonthChange}:{month:Date;days:WorkDay[];overrides:DayOverride[];vacations:Vacation[];onSelect:(date:string)=>void;onMonthChange:(delta:number)=>void}) {
  const gesture = useRef<{pointerId:number;startX:number;startY:number;lastX:number;lastAt:number;velocity:number}|null>(null);
  const [offset,setOffset] = useState(0);
  const [phase,setPhase] = useState<"idle"|"dragging"|"settling">("idle");
  const pendingDelta = useRef<number|null>(null);
  const suppressClick = useRef(false);
  const first = new Date(month.getFullYear(),month.getMonth(),1);
  const offsetDays = (first.getDay()+6)%7;
  const count = new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const cells: Array<number|null> = [...Array(offsetDays).fill(null),...Array.from({length:count},(_,i)=>i+1)];
  while(cells.length%7)cells.push(null);
  const worked = new Map(days.map((d)=>[d.date,d]));

  function handlePointerDown(event:ReactPointerEvent<HTMLElement>) {
    if (!event.isPrimary || (event.pointerType==="mouse" && event.button!==0)) return;
    gesture.current={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,lastX:event.clientX,lastAt:performance.now(),velocity:0};
    suppressClick.current=false;
    pendingDelta.current=null;
    setPhase("dragging");
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function handlePointerMove(event:ReactPointerEvent<HTMLElement>) {
    const current=gesture.current;
    if(!current || current.pointerId!==event.pointerId) return;
    const dx=event.clientX-current.startX;
    const dy=event.clientY-current.startY;
    if(Math.abs(dy)>14 && Math.abs(dy)>Math.abs(dx)*1.15) {
      gesture.current=null;
      setPhase("idle");
      setOffset(0);
      return;
    }
    const now=performance.now();
    const dt=Math.max(1,now-current.lastAt);
    const instant=(event.clientX-current.lastX)/dt;
    current.velocity=current.velocity*.65+instant*.35;
    current.lastX=event.clientX;
    current.lastAt=now;
    const width=event.currentTarget.clientWidth||320;
    const resistance=dx>0?Math.min(1,Math.max(.35,1-dx/(width*1.6))):Math.min(1,Math.max(.35,1+dx/(width*1.6)));
    setOffset(dx*resistance);
  }
  function finishGesture(event:ReactPointerEvent<HTMLElement>,cancelled=false) {
    const current=gesture.current;
    if(!current || current.pointerId!==event.pointerId) return;
    gesture.current=null;
    if(cancelled) {
      pendingDelta.current=null;
      setPhase("settling");
      setOffset(0);
      return;
    }
    const dx=event.clientX-current.startX;
    const projected=dx+current.velocity*180;
    const width=event.currentTarget.clientWidth||320;
    const shouldChange=Math.abs(projected)>width*.22 || (Math.abs(current.velocity)>.58 && Math.abs(dx)>28);
    if(shouldChange) {
      suppressClick.current=true;
      const delta=projected<0?1:-1;
      pendingDelta.current=delta;
      setPhase("settling");
      setOffset(delta===1?-width:width);
    } else {
      pendingDelta.current=null;
      setPhase("settling");
      setOffset(0);
    }
  }
  function handleClickCapture(event:ReactMouseEvent<HTMLElement>) {
    if(suppressClick.current) {
      suppressClick.current=false;
      event.preventDefault();
      event.stopPropagation();
    }
  }
  function handleTransitionEnd(event:ReactTransitionEvent<HTMLElement>) {
    if(event.target!==event.currentTarget || event.propertyName!=="transform") return;
    const delta=pendingDelta.current;
    if(delta!==null) {
      pendingDelta.current=null;
      onMonthChange(delta);
      setOffset(delta===1?(event.currentTarget.clientWidth||320):-(event.currentTarget.clientWidth||320));
      window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>setOffset(0)));
      return;
    }
    setPhase("idle");
  }
  const workedDays = <><div className="calendar-grid weekdays">{["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map((d)=><span key={d}>{d}</span>)}</div><div className="calendar-grid">{cells.map((day,i)=>{if(!day)return <span key={"blank"+i}/>;const dateKey=`${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;const entry=worked.get(dateKey);const cal=getEffectiveDay(dateKey,overrides);const isVacation=vacations.some((v)=>dateKey>=v.startDate&&dateKey<=v.endDate);const classes=["calendar-day",entry?"has-entry":"",isVacation?"is-vacation":"",cal.kind==="weekend"?"is-weekend":"",cal.kind==="holiday"?"is-holiday":"",cal.kind==="transferred-workday"||cal.kind==="transferred-day-off"?"is-transfer":"",cal.kind==="manual"?"is-manual":""].filter(Boolean).join(" ");return <button key={dateKey} className={classes} onClick={()=>onSelect(dateKey)} title={isVacation?"Отпуск":cal.label || cal.kind}><span>{day}</span>{entry&&<i/>}{cal.kind==="transferred-workday"&&<b>Р</b>}{cal.kind==="manual"&&<b>М</b>}</button>;})}</div></>;
  return <section className="calendar-card" onClickCapture={handleClickCapture} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={(event)=>finishGesture(event)} onPointerCancel={(event)=>finishGesture(event,true)}><div className="calendar-track" style={{transform:`translate3d(${offset}px,0,0)`,transition:phase==="dragging"?"none":"transform 260ms cubic-bezier(.2,.8,.25,1)"}} onTransitionEnd={handleTransitionEnd}>{workedDays}</div></section>;
}
function EmptyState({text}:{text:string}) {return <div className="empty-state">{text}</div>;}
export default App;