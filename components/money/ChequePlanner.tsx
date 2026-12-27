'use client';

import { useEffect, useId, useState } from 'react';
import { parseJsonOrThrow } from '@/lib/parseJsonOrThrow';
import { money } from '@/lib/money';
import type { ChequeForecast } from '@/lib/cheque-forecast';
import type { ChequeRow } from '@/lib/cheques';
import type { ChequeDraft, DateGap } from '@/lib/cheque-split';
import { checkSchedule, issuedPayments, projectDays, suggestSchedule, weekday } from '@/lib/cheque-plan';

type Snapshot = { forecast: ChequeForecast; cheques: ChequeRow[]; today: string };
const rupees = (amount: number) => `₹${money(amount)}`;
const pretty = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

// Optional planning inputs must never block the supplier payment form's native validation.
function amountOf(text: string) {
  const value = text.trim();
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(value) || !Number.isSafeInteger(Math.round(Number(value) * 100))) return NaN;
  return Number(value);
}

export function useChequePlan(companyId: string, party: string, amounts: number[], gap: DateGap) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [bank, setBank] = useState('');
  const [keep, setKeep] = useState('');
  const [sales, setSales] = useState<string | null>(null);
  const [spending, setSpending] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch(`/api/cheques?plan=1&companyId=${encodeURIComponent(companyId)}`, { signal: controller.signal, cache: 'no-store' });
        const data = await parseJsonOrThrow(res, 'Could not load the forecast.') as Snapshot;
        if (!data?.forecast?.history || !Array.isArray(data.cheques)) throw new Error('Incomplete forecast');
        if (!controller.signal.aborted) setSnapshot(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    })();
    // Pick up cheques issued in another tab before offering a date again.
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setSnapshot(null);
        setFailed(false);
        setRevision(value => value + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [companyId, revision]);

  const refresh = () => {
    setSnapshot(null);
    setFailed(false);
    setRevision(value => value + 1);
  };
  const forecast = snapshot?.forecast;
  const salesText = sales ?? String(forecast?.salesPerDay ?? 0);
  const spendingText = spending ?? String(forecast?.spendingPerDay ?? 0);
  const startBalance = amountOf(bank);
  const reserve = amountOf(keep || '0');
  const salesPerDay = amountOf(salesText);
  const spendingPerDay = amountOf(spendingText);
  const valid = Number.isFinite(startBalance) && reserve >= 0 && salesPerDay >= 0 && spendingPerDay >= 0;
  const ready = amounts.length > 0 && amounts.every(amount => amount > 0 && Number.isSafeInteger(Math.round(amount * 100)) && Math.round(amount * 100) / 100 === amount);
  const projection = snapshot && valid ? projectDays({
    today: snapshot.today, cheques: snapshot.cheques, bills: snapshot.forecast.bills, unregisteredOut: snapshot.forecast.unregisteredOut,
    startBalance, salesPerDay, spendingPerDay, party, amounts: ready ? amounts : [],
  }) : null;
  const schedule = projection && ready ? suggestSchedule(projection.days, amounts, gap, reserve) : null;

  return {
    snapshot, failed, refresh, bank, setBank, keep, setKeep, salesText, setSales, spendingText, setSpending,
    projection, schedule, reserve, amounts, ready, party, valid, automatic: sales === null && spending === null,
  };
}

type Plan = ReturnType<typeof useChequePlan>;

export function PlanFields({ plan, entered, onUse, disabled }: {
  plan: Plan;
  entered?: string[];
  onUse: (dates: string[]) => void;
  disabled?: boolean;
}) {
  const prefix = useId();
  const { snapshot, projection, schedule, reserve, amounts } = plan;
  if (plan.failed) return (
    <div className="alert alert-warning" role="alert">
      Could not check sales, purchases and cheques. No dates suggested.
      <button type="button" className="btn btn-secondary btn-sm" onClick={plan.refresh}>Retry</button>
    </div>
  );
  if (!snapshot) return <p className="text-sm text-muted" role="status">Checking sales, purchases and outstanding cheques…</p>;

  const { forecast } = snapshot;
  const issued = projection?.issued ?? issuedPayments(snapshot.cheques, snapshot.today);
  const { history } = forecast;
  const days = projection?.days ?? [];
  const dates = schedule?.dates ?? [];
  const first = days.find(day => day.date === dates[0]);
  const end = days[days.length - 1];
  const shortfall = days.find(day => day.balance < 0);
  const check = entered && schedule ? checkSchedule(days, amounts, entered, reserve) : null;
  const applied = entered && dates.length > 0 && dates.every((date, i) => date === entered[i]);
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const sameDay = dates.length > 1 && dates.every(date => date === dates[0]);
  const field = (key: string, label: string, value: string, change: (value: string) => void, placeholder?: string) => (
    <div className="form-group">
      <label className="form-label" htmlFor={prefix + key}>{label}</label>
      <input id={prefix + key} className="form-input" inputMode="decimal" disabled={disabled} placeholder={placeholder}
        value={value} onChange={event => change(event.target.value)} />
    </div>
  );

  return (
    <div className="flex flex-col gap-2">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
        {field('bank', 'Available bank balance (₹)', plan.bank, plan.setBank, 'Enter today’s balance')}
        {field('reserve', 'Keep aside (₹)', plan.keep, plan.setKeep, '0')}
      </div>
      <div className="text-sm text-muted">Enter cleared funds across all banks before deducting outstanding cheques.</div>
      {!!forecast.unregisteredOut && <p className="text-sm text-danger" role="alert">
        Reserved {rupees(forecast.unregisteredOut)} today for pending payments missing from the cheque register. Check the Log Book.
      </p>}
      <details className="text-sm">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
          {plan.automatic ? 'Last 3 months · Automatic' : 'Custom estimate'} · Daily collections {rupees(Number(plan.salesText))} · Daily spending {rupees(Number(plan.spendingText))}
        </summary>
        <p className="text-muted" style={{ margin: '8px 0' }}>
          {pretty(history.from)} to {pretty(history.through)} · {rupees(forecast.salesTotal)} collected on {forecast.receiptDays} days,
          {' '}{rupees(forecast.purchasesTotal)} for purchases and {rupees(forecast.expensesTotal)} for expenses.
          {' '}Averages include all {history.days} days. Issued cheques and open bills are deducted separately.
        </p>
        <p className="text-sm">Optional adjustments for this plan</p>
        <div className="form-grid-2">
          {field('sales', 'Daily receipts (₹)', plan.salesText, plan.setSales)}
          {field('spending', 'Daily spending (₹)', plan.spendingText, plan.setSpending)}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || plan.automatic} onClick={() => { plan.setSales(null); plan.setSpending(null); }}>Use automatic estimates</button>
      </details>
      {plan.automatic && forecast.receiptDays < 2 && <p className="text-sm text-warning">{forecast.receiptDays === 0 ? 'No collections recorded in this period. Expected collections are ₹0.' : 'Only one day of collections was recorded. The daily average may be unreliable.'}</p>}
      {issued.count > 0 ? (
        <details className="text-sm">
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
            {issued.count} issued {issued.count === 1 ? 'cheque' : 'cheques'} awaiting clearance · {rupees(issued.total)}
          </summary>
          {Array.from(issued.byDate).sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => (
            <div key={date} className="flex justify-between gap-2">
              <span>{date === snapshot.today ? 'Today or overdue' : pretty(date)}</span><span>{rupees(value / 100)}</span>
            </div>
          ))}
          <p className="text-muted">Each amount is deducted on its due date. Overdue cheques count today.</p>
        </details>
      ) : <p className="text-sm text-muted">No issued cheques pending in the register.</p>}
      {!!projection?.reservedLater && <p className="text-sm text-muted">{rupees(projection.reservedLater)} due after {pretty(end.date)} is reserved by the end of this forecast.</p>}
      {entered && !plan.ready && <p className="text-sm text-warning">Check the payment and cheque amounts to see suggested dates.</p>}
      {plan.bank && !plan.valid && <p className="form-error">Use amounts with up to two decimals. Only your bank balance can be negative.</p>}
      {shortfall && (plan.ready || !entered) && <p className="text-sm text-danger" role="alert">
        Existing commitments already leave a gap of {rupees(-shortfall.balance)} on {pretty(shortfall.date)}. Cover this first.
      </p>}
      {schedule && (
        <div className={`alert ${first && !shortfall ? 'alert-info' : 'alert-warning'}`} role="status" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
          {first ? (
            <>
              <strong>{shortfall ? 'After covering the gap' : sameDay ? 'Suggested date for all cheques' : dates.length === 1 ? 'Suggested cheque date' : 'Suggested dates'} · {sameDay ? pretty(first.date) : dates.map(pretty).join(' · ')}</strong>
              <span className="text-sm">
                {rupees(Number(plan.bank))} in bank + {rupees(first.sales)} estimated receipts − {rupees(first.spending)} spending
                {' '}− {rupees(first.chequesOut)} issued cheques − {rupees(first.billsDue)} other bills
                {' '}= {rupees(first.balance)} before {dates.length > 1 ? 'the first cheque' : 'this cheque'}.
              </span>
              <span className="text-sm">Lowest estimated balance after payment through {pretty(end.date)} is <strong>{rupees(schedule.lowest!)}</strong>.</span>
              <button type="button" className="btn btn-secondary btn-sm" disabled={disabled || applied} onClick={() => onUse(dates)}>
                {!entered ? 'Show on calendar' : applied ? 'Dates match' : dates.length === 1 ? 'Use suggested date' : 'Use suggested dates'}
              </button>
            </>
          ) : (
            <span>No weekday schedule fits through {pretty(end.date)}.
              {schedule.shortBy > 0 ? <> The shortfall is {rupees(schedule.shortBy)}{amounts.length > 1 && ' for the first payment that falls short'}.</> : ' Try a shorter gap or fewer cheques.'}
            </span>
          )}
          {projection?.firstDue && (
            <span className="text-sm">
              {rupees(projection.applied)} applied to {plan.party.trim()}’s oldest purchases. First estimated due date is {pretty(projection.firstDue)}.
              {dates.some(date => date > projection.firstDue!) && <strong> Confirm later dates with the supplier.</strong>}
            </span>
          )}
          {projection && projection.applied < total - 0.005 && <span className="text-sm">{rupees(total - projection.applied)} treated as extra spending. Choose the matching supplier to offset open bills.</span>}
        </div>
      )}
      {schedule && entered && !check && <p className="text-sm text-warning">The entered dates are outside this forecast or incomplete.</p>}
      {check && check.shortBy > 0 && <p className="text-sm text-danger" role="alert">The entered dates leave you {rupees(check.shortBy)} short on {pretty(check.on)} including your reserve.</p>}
      {check && entered?.some(date => !weekday(date)) && <p className="text-sm text-warning">One or more entered dates fall on a weekend.</p>}
      <div className="text-muted text-sm">
        Estimates use receipts from prior days only. Pending receipts are excluded. Check bank holidays and the issuing account before signing.
        {' '}<button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={plan.refresh}>Refresh figures</button>
      </div>
    </div>
  );
}

export function SupplierChequePlanner({ companyId, party, cheques, gap, onUse, disabled }: {
  companyId: string; party: string; cheques: ChequeDraft[]; gap: DateGap; onUse: (dates: string[]) => void; disabled: boolean;
}) {
  const plan = useChequePlan(companyId, party, cheques.map(row => Number(row.amount)), gap);
  return (
    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
      <h4 style={{ marginBottom: 8 }}>Check dates against sales and purchases</h4>
      <PlanFields plan={plan} entered={cheques.map(row => row.date)} onUse={onUse} disabled={disabled} />
    </div>
  );
}
