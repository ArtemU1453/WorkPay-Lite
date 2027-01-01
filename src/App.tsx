import { useEffect, useState } from "react";
import { Banknote, ChartNoAxesCombined, ChevronLeft, ChevronRight, Clock3, House, Settings2, Wallet } from "lucide-react";
import type { MonthlyPayment, MonthlyWork, PayRate } from "./types";
import { calculateMonthlyEarningsCents, formatDuration, formatMoney, monthLabel, parseHoursToMinutes, parseMoneyToCents, rateForDate } from "./calculations";
import { loadMonthlyWork, loadPayments, loadRates, requestPersistentStorage, saveMonthlyWork, savePayment, saveRate } from "./storage";

type Tab = "home" | "payment" | "stats" | "settings";
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const dateForMonth = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1);
const formatHoursInput = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

function App() {
  const [tab, setTab] = useState<Tab>("home");
  const [rates, setRates] = useState<PayRate[]>([]);
  const [monthlyWork, setMonthlyWork] = useState<MonthlyWork[]>([]);
  const [payments, setPayments] = useState<MonthlyPayment[]>([]);
  const [paymentMonth, setPaymentMonth] = useState(monthKey(new Date()));
  const [advanceInput, setAdvanceInput] = useState("");
  const [bankSalaryInput, setBankSalaryInput] = useState("");
  const [vacationCardInput, setVacationCardInput] = useState("");
  const [cashInput, setCashInput] = useState("");
  const [cashSecondInput, setCashSecondInput] = useState("");
  const [bonusInput, setBonusInput] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(monthKey(new Date()));
  const [regularHours, setRegularHours] = useState("");
  const [specialHours, setSpecialHours] = useState("");
  const [workRate, setWorkRate] = useState("0.00");
  const [specialRate, setSpecialRate] = useState("0.00");
  const [effectiveFrom, setEffectiveFrom] = useState(today());
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);
  const [persistentStorage, setPersistentStorage] = useState<boolean | null>(null);
  const [expandedYear, setExpandedYear] = useState<number | null>(new Date().getFullYear());

  useEffect(() => {
    Promise.all([loadRates(), loadMonthlyWork(), loadPayments(), requestPersistentStorage()]).then(([loadedRates, loadedWork, loadedPayments, persistent]) => {
      setRates(loadedRates);
      setMonthlyWork(loadedWork);
      setPayments(loadedPayments);
      setPersistentStorage(persistent);
      const latest = [...loadedRates].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
      if (latest) {
        setWorkRate((latest.workdayRateCents / 100).toFixed(2));
        setSpecialRate((latest.specialRateCents / 100).toFixed(2));
      }
      setReady(true);
    }).catch(() => setError("Не удалось открыть локальную базу данных."));
  }, []);

  useEffect(() => {
    const record = monthlyWork.find((item) => item.month === selectedMonth);
    setRegularHours(record ? formatHoursInput(record.regularMinutes) : "");
    setSpecialHours(record ? formatHoursInput(record.specialMinutes) : "");
    setError("");
    setSaved(false);
  }, [selectedMonth, monthlyWork]);

  const record = monthlyWork.find((item) => item.month === selectedMonth);
  const paymentRecord = payments.find((item) => item.month === paymentMonth);
  const workEarned = monthlyWork.find((item) => item.month === paymentMonth)?.earningsCents ?? 0;
  const vacationPaid = paymentRecord?.vacationCardCents ?? 0;
  const paymentEarned = workEarned + vacationPaid;
  const advancePaid = paymentRecord?.advanceCents ?? 0;
  const bankPaid = paymentRecord?.bankSalaryCents ?? 0;
  const cashPayments = paymentRecord?.cashPaymentsCents ?? [paymentRecord?.cashCents ?? 0];
  const cashPaid = cashPayments.reduce((sum, amount) => sum + amount, 0);
  const paymentBonus = paymentRecord?.bonusCents ?? 0;
  const paidTotal = advancePaid + bankPaid + vacationPaid + cashPaid;
  const cashDue = Math.max(0, paymentEarned - paidTotal);
  const monthDate = dateForMonth(selectedMonth);
  const monthRate = rateForDate(rates, `${selectedMonth}-01`) ?? rates[0];
  const earned = record?.earningsCents ?? 0;
  const totalMinutes = record?.regularMinutes ?? 0;
  const years = [...new Set([...monthlyWork.map((item) => Number(item.month.slice(0, 4))), ...payments.map((item) => Number(item.month.slice(0, 4)))])].sort((a, b) => b - a);
  const currentMonth = monthKey(new Date());
  const currentYear = String(new Date().getFullYear());
  const yearTotal = (year: number) => monthlyWork.filter((item) => item.month.startsWith(String(year))).reduce((sum, item) => sum + item.earningsCents, 0) + payments.filter((item) => item.month.startsWith(String(year))).reduce((sum, item) => sum + (item.vacationCardCents ?? 0) + item.bonusCents, 0);
  const yearMinutes = (year: number) => monthlyWork.filter((item) => item.month.startsWith(String(year))).reduce((sum, item) => sum + item.regularMinutes, 0);

  function clearHoursFields() {
    setRegularHours("");
    setSpecialHours("");
    setError("");
    setSaved(false);
  }

  async function saveHours() {
    const regular = parseHoursToMinutes(regularHours);
    const special = parseHoursToMinutes(specialHours || "0");
    if (regular === null || special === null) {
      setError("Вводи часы и минуты через двоеточие, точку или запятую: 168:14, 168.14 или 168,14.");
      return;
    }
    if (special > regular) {
      setError("Выходные и праздничные часы не могут превышать общее количество рабочих часов.");
      return;
    }
    const applicable = rateForDate(rates, `${selectedMonth}-01`) ?? rates[0];
    if (!applicable) {
      setError("Сначала укажи почасовые тарифы в настройках.");
      return;
    }
    const earningsCents = calculateMonthlyEarningsCents(regular, special, applicable.workdayRateCents, applicable.specialRateCents);
    const next: MonthlyWork = {
      month: selectedMonth,
      regularMinutes: regular,
      specialMinutes: special,
      regularRateCents: applicable.workdayRateCents,
      specialRateCents: applicable.specialRateCents,
      earningsCents,
      updatedAt: new Date().toISOString(),
    };
    try {
      await saveMonthlyWork(next);
      setMonthlyWork((old) => [...old.filter((item) => item.month !== selectedMonth), next].sort((a, b) => b.month.localeCompare(a.month)));
      setRegularHours(formatHoursInput(regular));
      setSpecialHours(formatHoursInput(special));
      setError("");
      setSaved(true);
    } catch {
      setError("Не удалось сохранить часы. Повтори попытку.");
    }
  }

  async function saveTariff() {
    const regular = parseMoneyToCents(workRate);
    const special = parseMoneyToCents(specialRate);
    if (!effectiveFrom || regular === null || special === null) {
      setError("Проверь тарифы. Используй формат 16,00.");
      return;
    }
    if (rates.some((item) => item.effectiveFrom === effectiveFrom)) {
      setError("На эту дату уже сохранён тариф. Выбери другую дату.");
      return;
    }
    const next: PayRate = {
      id: crypto.randomUUID(),
      effectiveFrom,
      workdayRateCents: regular,
      specialRateCents: special,
      createdAt: new Date().toISOString(),
    };
    try {
      await saveRate(next);
      setRates((old) => [...old, next].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)));
      setError("");
      setSaved(true);
    } catch {
      setError("Не удалось сохранить тарифы.");
    }
  }

  const nav = [
    { id: "home" as const, label: "Главная", icon: House },
    { id: "payment" as const, label: "Оплата", icon: Banknote },
    { id: "stats" as const, label: "Статистика", icon: ChartNoAxesCombined },
    { id: "settings" as const, label: "Настройки", icon: Settings2 },
  ];

  useEffect(() => {
    setAdvanceInput(paymentRecord ? (paymentRecord.advanceCents / 100).toFixed(2) : "");
    setBankSalaryInput(paymentRecord ? (paymentRecord.bankSalaryCents / 100).toFixed(2) : "");
    setVacationCardInput(((paymentRecord?.vacationCardCents ?? 0) / 100).toFixed(2));
    const cashPayments = paymentRecord?.cashPaymentsCents ?? [paymentRecord?.cashCents ?? 0];
    setCashInput(((cashPayments[0] ?? 0) / 100).toFixed(2));
    setCashSecondInput(((cashPayments[1] ?? 0) / 100).toFixed(2));
    setBonusInput(paymentRecord ? (paymentRecord.bonusCents / 100).toFixed(2) : "");
    setPaymentError("");
  }, [paymentMonth, payments]);

  async function submitPayments() {
    const advance = parseMoneyToCents(advanceInput || "0");
    const bank = parseMoneyToCents(bankSalaryInput || "0");
    const vacation = parseMoneyToCents(vacationCardInput || "0");
    const cashFirst = parseMoneyToCents(cashInput || "0");
    const cashSecond = parseMoneyToCents(cashSecondInput || "0");
    const bonus = parseMoneyToCents(bonusInput || "0");
    if (advance === null || bank === null || vacation === null || cashFirst === null || cashSecond === null || bonus === null) {
      setPaymentError("Проверь суммы. Используй формат 150,00.");
      return;
    }
    const next: MonthlyPayment = {
      month: paymentMonth, advanceCents: advance, bankSalaryCents: bank,
      vacationCardCents: vacation,
      cashCents: cashFirst + cashSecond,
      cashPaymentsCents: [cashFirst, cashSecond],
      bonusCents: bonus, updatedAt: new Date().toISOString(),
    };
    try {
      await savePayment(next);
      setPayments((old) => [...old.filter((item) => item.month !== paymentMonth), next]);
      setPaymentError("");
      setSaved(true);
    } catch {
      setPaymentError("Не удалось сохранить выплаты.");
    }
  }

  if (!ready) return <main className="loading"><div className="brand-mark">W</div><span>Открываем WorkPay Lite…</span>{error && <p className="error">{error}</p>}</main>;

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-mark">W</div><span>WorkPay Lite</span></div><span className="topbar-context">{nav.find((item) => item.id === tab)?.label}</span></header>
    <main className="content">
      {tab === "home" && <>
        <div className="month-switch">
          <button className="icon-button" aria-label="Предыдущий месяц" onClick={() => setSelectedMonth(monthKey(new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1)))}><ChevronLeft /></button>
          <h1>{monthLabel(monthDate)}</h1>
          <button className="icon-button" aria-label="Следующий месяц" onClick={() => setSelectedMonth(monthKey(new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1)))}><ChevronRight /></button>
        </div>
        <section className="hero-card">
          <div className="hero-top"><span>Начислено за месяц</span><Wallet size={19} /></div>
          <div className="hero-amount">{formatMoney(earned)}</div>
          <div className="hero-foot"><span>{formatDuration(totalMinutes)} отработано</span><span>{record ? "Расчёт сохранён" : "Внеси часы за месяц"}</span></div>
        </section>
        <div className="metric-grid">
          <div className="metric-card"><Clock3 /><span>Общее количество рабочих часов</span><strong>{formatDuration(record?.regularMinutes ?? 0)}</strong></div>
          <div className="metric-card"><Clock3 /><span>Выходные и праздничные часы</span><strong>{formatDuration(record?.specialMinutes ?? 0)}</strong></div>
        </div>
        <section className="settings-card monthly-hours-card">
          <div className="settings-title"><Clock3 /><div><strong>Расчёт за месяц</strong><span>Введи часы, чтобы получить сумму начисления</span></div></div>
          <div className="form-grid">
            <label>Общее количество рабочих часов<input inputMode="decimal" placeholder="Например, 168:14 / 168.14 / 168,14" value={regularHours} onFocus={() => setRegularHours("")} onChange={(event) => setRegularHours(event.target.value)} /></label>
            <label>Выходные и праздничные часы<input inputMode="decimal" placeholder="Например, 23:25 / 23.25 / 23,25" value={specialHours} onFocus={() => setSpecialHours("")} onChange={(event) => setSpecialHours(event.target.value)} /></label>
          </div>
          <p className="muted">Выходные и праздничные часы входят в общее количество. Они вычитаются из него и оплачиваются по отдельному тарифу.</p>
          <button className="primary-button" onClick={saveHours}>Рассчитать и сохранить</button>
          <button className="secondary-button" onClick={clearHoursFields}>Очистить поля</button>
          <p className="muted">Очистка убирает только введённые значения. Уже сохранённый расчёт останется в истории, пока ты не сохранишь новый.</p>
          {saved && <p className="backup-status">Расчёт сохранён. История обновлена.</p>}
          {error && <p className="error">{error}</p>}
        </section>
        {monthRate && <p className="privacy-note">Тарифы: {formatMoney(monthRate.workdayRateCents)} / ч · {formatMoney(monthRate.specialRateCents)} / ч</p>}
      </>}
      {tab === "payment" && <>
        <div className="month-switch">
          <button className="icon-button" aria-label="Предыдущий месяц" onClick={() => setPaymentMonth((key) => monthKey(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 2, 1)))}><ChevronLeft /></button>
          <h1>{monthLabel(dateForMonth(paymentMonth))}</h1>
          <button className="icon-button" aria-label="Следующий месяц" onClick={() => setPaymentMonth((key) => monthKey(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 1)))}><ChevronRight /></button>
        </div>
        <section className="hero-card compact">
          <span>Начислено за месяц</span><div className="hero-amount">{formatMoney(paymentEarned)}</div>
          <span>{formatMoney(paidTotal)} выплачено из начисленного</span>
        </section>
        <section className="settings-card payment-card">
          <div className="payment-line"><div><strong>Аванс на карту</strong><span>Первая выплата</span></div><b>{formatMoney(advancePaid)}</b></div>
          <div className="payment-line"><div><strong>Основная часть на карту</strong><span>Окончательная выплата</span></div><b>{formatMoney(bankPaid)}</b></div>
          <div className="payment-line"><div><strong>Отпускные</strong><span>Включены в общий заработок</span></div><b>{formatMoney(vacationPaid)}</b></div>
          <div className="payment-line"><div><strong>Наличными</strong><span>Фактически получено</span></div><b>{formatMoney(cashPaid)}</b></div>
          <div className="payment-due"><span>Долг работодателя</span><strong>{formatMoney(cashDue)}</strong></div>
          <div className="payment-status"><span>Статус зарплаты</span><b className={cashDue === 0 && paymentEarned > 0 ? "paid" : "pending"}>{cashDue === 0 && paymentEarned > 0 ? "Оплачено" : paymentEarned > 0 ? `Не оплачено · долг ${formatMoney(cashDue)}` : "Ожидает начисления"}</b></div>
        </section>
        <section className="settings-card">
          <div className="settings-title"><Banknote /><div><strong>Внести выплаты</strong><span>Укажи фактически полученные суммы</span></div></div>
          <label>Аванс на карту, Br<input inputMode="decimal" placeholder="0,00" value={advanceInput} onFocus={() => setAdvanceInput("")} onChange={(event) => setAdvanceInput(event.target.value)} /></label>
          <label>Основная часть на карту, Br<input inputMode="decimal" placeholder="0,00" value={bankSalaryInput} onFocus={() => setBankSalaryInput("")} onChange={(event) => setBankSalaryInput(event.target.value)} /></label>
          <label>Отпускные, Br<input inputMode="decimal" placeholder="0,00" value={vacationCardInput} onFocus={() => setVacationCardInput("")} onChange={(event) => setVacationCardInput(event.target.value)} /><small className="muted">Отпускные добавляются к заработку за месяц и одновременно учитываются как выплата на карту.</small></label>
          <label>Наличными, первая выплата, Br<input inputMode="decimal" placeholder="0,00" value={cashInput} onFocus={() => setCashInput("")} onChange={(event) => setCashInput(event.target.value)} /></label>
          <label>Наличными, вторая выплата, Br<input inputMode="decimal" placeholder="0,00" value={cashSecondInput} onFocus={() => setCashSecondInput("")} onChange={(event) => setCashSecondInput(event.target.value)} /><small className="muted">Укажи обе фактически полученные суммы. Если второй выплаты ещё не было, оставь 0,00. Долг пересчитывается по их общей сумме.</small></label>
          <button className="primary-button" onClick={submitPayments}>Сохранить выплаты</button>
          {paymentError && <p className="error">{paymentError}</p>}
        </section>
        <section className="settings-card bonus-card">
          <div className="settings-title"><Banknote /><div><strong>Премия</strong><span>Отдельно от зарплаты</span></div></div>
          <label>Премия за месяц, Br<input inputMode="decimal" placeholder="0,00" value={bonusInput} onFocus={() => setBonusInput("")} onChange={(event) => setBonusInput(event.target.value)} /></label>
          <button className="secondary-button" onClick={submitPayments}>Сохранить премию</button>
          <p className="muted">Премия не влияет на остаток зарплаты к получению.</p>
          {paymentBonus > 0 && <p className="backup-status">Сохранённая премия: {formatMoney(paymentBonus)}</p>}
        </section>
      </>}
      {tab === "stats" && <>
        <div className="eyebrow">История начислений</div><h1 className="page-title">Статистика</h1>
        <section className="stats-overview" aria-label="Начисления за разные периоды">
          <div className="stats-period stats-period-month"><span>Этот месяц</span><strong>{formatMoney((monthlyWork.find((item) => item.month === currentMonth)?.earningsCents ?? 0) + (payments.find((item) => item.month === currentMonth)?.vacationCardCents ?? 0) + (payments.find((item) => item.month === currentMonth)?.bonusCents ?? 0))}</strong></div>
          <div className="stats-period stats-period-year"><span>Этот год</span><strong>{formatMoney(yearTotal(Number(currentYear)))}</strong></div>
          <div className="stats-period stats-period-all"><span>Всё время</span><strong>{formatMoney(monthlyWork.reduce((sum, item) => sum + item.earningsCents, 0) + payments.reduce((sum, item) => sum + (item.vacationCardCents ?? 0) + item.bonusCents, 0))}</strong></div>
        </section>
        <div className="section-heading"><h2>По годам</h2><span>{years.length} лет</span></div>
        <div className="stats-list">
          {years.map((year) => {
            const rows = monthlyWork.filter((item) => item.month.startsWith(String(year))).sort((a, b) => b.month.localeCompare(a.month));
            const expanded = expandedYear === year;
            return <section className="stats-year" key={year}>
              <button className="stats-row stats-year-row" aria-expanded={expanded} onClick={() => setExpandedYear(expanded ? null : year)}>
                <div><strong>{year}</strong><span>{formatDuration(yearMinutes(year))} · {rows.length} месяцев</span></div><b>{formatMoney(yearTotal(year))}</b><ChevronRight className={expanded ? "stats-chevron expanded" : "stats-chevron"} />
              </button>
              {expanded && <div className="stats-month-list">{rows.map((item) => {
                const bonus = payments.find((payment) => payment.month === item.month)?.bonusCents ?? 0;
                return <button className="stats-row stats-month-row" key={item.month} onClick={() => { setSelectedMonth(item.month); setTab("home"); }}>
                  <div><strong>{monthLabel(dateForMonth(item.month))}</strong><span>{formatDuration(item.regularMinutes)} всего · {formatDuration(Math.max(0, item.regularMinutes - item.specialMinutes))} обычных + {formatDuration(item.specialMinutes)} выходных</span></div><div className="stats-month-amount"><b>{formatMoney(item.earningsCents)}</b>{(payments.find((payment) => payment.month === item.month)?.vacationCardCents ?? 0) > 0 && <span className="vacation-stats-row">Отпускные: {formatMoney(payments.find((payment) => payment.month === item.month)?.vacationCardCents ?? 0)}</span>}{bonus > 0 && <span className="bonus-stats-row">Премия: {formatMoney(bonus)}</span>}</div><ChevronRight className="stats-chevron" />
                </button>;
              })}</div>}
            </section>;
          })}
          {!monthlyWork.length && <div className="empty-state">Статистика появится после первого сохранённого расчёта.</div>}
        </div>
      </>}
      {tab === "settings" && <>
        <div className="eyebrow">WorkPay Lite</div><h1 className="page-title">Настройки</h1>
        <section className="settings-card">
          <div className="settings-title"><Wallet /><div><strong>Почасовые тарифы</strong><span>BYN · Br за час</span></div></div>
          <label>Обычные рабочие часы, Br/ч<input inputMode="decimal" value={workRate} onFocus={() => setWorkRate("")} onChange={(event) => setWorkRate(event.target.value)} /></label>
          <label>Выходные и праздники, Br/ч<input inputMode="decimal" value={specialRate} onFocus={() => setSpecialRate("")} onChange={(event) => setSpecialRate(event.target.value)} /></label>
          <label>Дата вступления в силу<input type="date" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} /></label>
          <button className="primary-button" onClick={saveTariff}>Сохранить тарифы</button>
          {saved && <p className="backup-status">Тарифы сохранены.</p>}
          {error && <p className="error">{error}</p>}
        </section>
        <section className="settings-card"><div className="settings-title"><Clock3 /><div><strong>История тарифов</strong><span>Для корректного расчёта прошлых месяцев</span></div></div>
          {[...rates].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)).map((item) => <div className="stats-row" key={item.id}><div><strong>{new Date(item.effectiveFrom + "T12:00:00").toLocaleDateString("ru-RU")}</strong><span>{formatMoney(item.workdayRateCents)} / ч · {formatMoney(item.specialRateCents)} / ч</span></div></div>)}
        </section>
        <p className="privacy-note">Данные расчётов хранятся локально на этом устройстве.{persistentStorage === false ? " Браузер не подтвердил постоянное хранение." : ""}</p>
      </>}
    </main>
    <nav className="bottom-nav" aria-label="Основная навигация">{nav.map((item) => {
      const Icon = item.icon;
      return <button key={item.id} className={tab === item.id ? "nav-item active" : "nav-item"} onClick={() => setTab(item.id)}><Icon size={20} /><span>{item.label}</span></button>;
    })}</nav>
  </div>;
}

export default App;
