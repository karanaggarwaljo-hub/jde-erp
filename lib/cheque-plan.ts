/** Cash available for dating supplier cheques. All comparisons are in integer paise. */
import { dueDate, isChequeDate, type ChequeRow } from './cheques';
import { spacedDates, type DateGap } from './cheque-split';
import type { ChequeForecast } from './cheque-forecast';

export type PlanDay = {
  date: string;
  /** Cumulative amounts available or reserved before a new cheque is presented. */
  sales: number;
  spending: number;
  chequesOut: number;
  billsDue: number;
  balance: number;
};

export type PlanInput = {
  today: string;
  cheques: ChequeRow[];
  bills: ChequeForecast['bills'];
  startBalance: number;
  unregisteredOut?: number;
  salesPerDay: number;
  spendingPerDay: number;
  party: string;
  amounts: number[];
  horizon?: number;
};

export type PartyHabit = {
  /** Cheques given to them, as payments, with a date written on them. */
  count: number;
  /** Median days between the day a cheque was given and the date written on it. */
  postDatedDays: number | null;
  /** Median days between one cheque given to them and the next. */
  everyDays: number | null;
  last: { issuedOn: string; chequeDate: string | null; amount: number } | null;
};

const DAY_MS = 86_400_000;
const paise = (value: number) => Math.round(value * 100);
const num = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

const partyKey = (value: string) => value.trim().toLowerCase();

/** Replace only the portion being paid, oldest purchase first, as in the payment form.
 * The stored unpaid amounts already exclude other payments, including post-dated cheques. */
function reserveBills(input: PlanInput, proposed: number) {
  const byDate = new Map<string, number>();
  let remaining = proposed;
  let firstDue: string | null = null;
  const party = partyKey(input.party);
  const bills = [...input.bills].sort((a, b) => a.date.localeCompare(b.date));
  for (const bill of bills) {
    const due = isChequeDate(bill.due) ? bill.due : input.today;
    let open = paise(bill.amount);
    if (remaining > 0 && party && partyKey(bill.supplier) === party) {
      const covered = Math.min(remaining, open);
      if (covered > 0 && (!firstDue || due < firstDue)) firstDue = due;
      remaining -= covered;
      open -= covered;
    }
    const day = due < input.today ? input.today : due;
    byDate.set(day, (byDate.get(day) ?? 0) + open);
  }
  return { byDate, firstDue, applied: (proposed - remaining) / 100 };
}

/** Use the same register totals for the owner and for the projection. Reserve
 * overdue amounts immediately, regardless of when the cheque was issued. */
export function issuedPayments(cheques: ChequeRow[], today: string) {
  const byDate = new Map<string, number>();
  let count = 0;
  let total = 0;
  for (const cheque of cheques) {
    if (cheque.direction !== 'out' || cheque.status !== 'pending' || cheque.purpose === 'security' || cheque.reversed) continue;
    const due = dueDate(cheque);
    const day = !isChequeDate(due) || due < today ? today : due;
    const amount = paise(num(cheque.amount));
    count++;
    total += amount;
    byDate.set(day, (byDate.get(day) ?? 0) + amount);
  }
  return { count, total: total / 100, byDate };
}

/** Today's balance is supplied by the owner. Allow for tomorrow's spending before
 * any takings, and use a day's estimated receipts only from the following morning.
 * A pending receipt is never cash. An overdue outgoing cheque can clear today. */
export function projectDays(input: PlanInput) {
  const proposed = input.amounts.reduce((sum, amount) => sum + paise(amount), 0);
  const bills = reserveBills(input, proposed);
  const issued = issuedPayments(input.cheques, input.today);
  const days: PlanDay[] = [];
  let chequesOut = paise(input.unregisteredOut ?? 0);
  let billsDue = 0;
  // Allow six monthly instalments, but don't extrapolate indefinitely.
  const horizon = input.horizon ?? (input.amounts.length > 1 ? 180 : 90);
  // A cheque dated beyond the forecast must not disappear. Keep its funds
  // available at the cut-off without assuming additional income after it.
  const end = addDays(input.today, horizon);
  let later = 0;
  for (const [date, amount] of issued.byDate) if (date > end) later += amount;
  for (let i = 0; i <= horizon; i++) {
    const date = addDays(input.today, i);
    chequesOut += issued.byDate.get(date) ?? 0;
    if (i === horizon) chequesOut += later;
    billsDue += bills.byDate.get(date) ?? 0;
    const sales = Math.max(0, i - 1) * paise(input.salesPerDay);
    const spending = i * paise(input.spendingPerDay);
    const balance = paise(input.startBalance) + sales - spending - chequesOut - billsDue;
    days.push({ date, sales: sales / 100, spending: spending / 100, chequesOut: chequesOut / 100, billsDue: billsDue / 100, balance: balance / 100 });
  }
  return { days, firstDue: bills.firstDue, applied: bills.applied, issued, reservedLater: later / 100 };
}

export function weekday(day: string): boolean {
  const dayOfWeek = weekdayOf(day);
  return dayOfWeek > 0 && dayOfWeek < 6;
}

export type Schedule = { dates: string[]; shortBy: number; lowest: number | null };

/** Each instalment needs enough headroom for all instalments so far on every subsequent day.
 * Taking the earliest eligible weekday leaves the most time for the remaining cheques.
 * Same-day cheques must clear as a single sum. Never offer a partial schedule. */
export function suggestSchedule(days: PlanDay[], amounts: number[], gap: DateGap, reserve = 0): Schedule {
  const unavailable = { dates: [], shortBy: 0, lowest: null };
  if (!days.length || !amounts.length || amounts.some(amount => !Number.isSafeInteger(paise(amount)) || paise(amount) <= 0)) return unavailable;

  const floors: number[] = [];
  let floor = Infinity;
  for (let i = days.length - 1; i >= 0; i--) {
    floor = Math.min(floor, paise(days[i].balance));
    floors[i] = floor;
  }

  const dates: string[] = [];
  let lowest = Infinity;
  let paid = 0;
  let from = days[0].date;
  const parts = gap === 'same' ? [amounts.reduce((sum, amount) => sum + paise(amount), 0)] : amounts.map(paise);
  for (const part of parts) {
    paid += part;
    const index = days.findIndex((day, i) => day.date >= from && weekday(day.date) && floors[i] >= paid + paise(reserve));
    if (index < 0) {
      const last = days.findLastIndex(day => day.date >= from && weekday(day.date));
      return { ...unavailable, shortBy: last < 0 ? 0 : (paid + paise(reserve) - floors[last]) / 100 };
    }
    lowest = Math.min(lowest, floors[index] - paid);
    const date = days[index].date;
    dates.push(date);
    // Keep the original month-end anchor after February, but restart the
    // interval after a delay due to funding or a non-working day.
    const nominal = spacedDates(dates[0], dates.length + 1, gap);
    from = date === nominal[dates.length - 1] ? nominal[dates.length] : spacedDates(date, 2, gap)[1];
  }
  return { dates: gap === 'same' ? amounts.map(() => dates[0]) : dates, shortBy: 0, lowest: lowest / 100 };
}

/** Check actual typed dates too, including out-of-order or same-day instalments. */
export function checkSchedule(days: PlanDay[], amounts: number[], dates: string[], reserve: number) {
  if (!days.length || dates.length !== amounts.length ||
      dates.some(date => !isChequeDate(date) || date < days[0].date || date > days[days.length - 1].date)) return null;
  let lowest = Infinity;
  let on = '';
  for (const day of days) {
    const paid = amounts.reduce((sum, amount, i) => sum + (dates[i] <= day.date ? paise(amount) : 0), 0);
    if (paid && paise(day.balance) - paid < lowest) {
      lowest = paise(day.balance) - paid;
      on = day.date;
    }
  }
  return { on, shortBy: Math.max(0, paise(reserve) - lowest) / 100 };
}

/** How you usually pay someone by cheque: how far ahead you date them, and how often. With no
 *  party, across every cheque you have given as a payment. */
export function partyHabit(cheques: ChequeRow[], party?: string | null): PartyHabit {
  const wanted = (party ?? '').trim().toLowerCase();
  const given = cheques
    .filter((cheque) => cheque.direction === 'out' && cheque.purpose === 'payment' && (cheque.status === 'cleared' || cheque.status === 'pending') && !cheque.reversed && isChequeDate(cheque.issued_on))
    .filter((cheque) => !wanted || cheque.party.trim().toLowerCase() === wanted)
    .sort((a, b) => a.issued_on.localeCompare(b.issued_on));
  const gaps = given.filter((cheque) => isChequeDate(cheque.cheque_date ?? '')).map((cheque) => Math.max(0, daysBetween(cheque.issued_on, cheque.cheque_date!)));
  const intervals: number[] = [];
  if (wanted) for (let index = 1; index < given.length; index += 1) intervals.push(daysBetween(given[index - 1].issued_on, given[index].issued_on));
  const last = given[given.length - 1];
  return {
    count: given.length,
    postDatedDays: median(gaps),
    everyDays: median(intervals.filter((days) => days > 0)),
    last: last ? { issuedOn: last.issued_on, chequeDate: last.cheque_date, amount: num(last.amount) } : null,
  };
}
