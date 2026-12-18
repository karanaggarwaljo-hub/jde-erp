'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lightbulb } from 'lucide-react';
import { dueDate, STATUS_LABEL, type ChequeRow, type ChequeStatus } from '@/lib/cheques';
import { addDays, partyHabit, weekdayOf } from '@/lib/cheque-plan';
import { PlanFields, useChequePlan } from './ChequePlanner';

const rupees = (value: number | string) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
/** Short enough for a calendar square on a phone. */
const compact = (value: number) => (value >= 100000 ? `₹${(value / 100000).toFixed(1)}L` : value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${Math.round(value)}`);
const pretty = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthTitle = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shiftMonth = (month: string, by: number) => {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
};
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STATUS_BADGE: Record<ChequeStatus, string> = { pending: 'badge-warning', cleared: 'badge-success', bounced: 'badge-danger', cancelled: 'badge-muted', returned: 'badge-info' };

type DayTotals = { given: number; givenCount: number; received: number; receivedCount: number; bounced: number; cheques: ChequeRow[] };

export default function ChequeCalendar({ companyId, cheques: register, today: registerDay, parties }: {
  companyId: string;
  cheques: ChequeRow[];
  today: string;
  /** Supplier names, for choosing who the cheque is for. */
  parties: string[];
}) {
  const [amount, setAmount] = useState('');
  const [party, setParty] = useState('');
  const wanted = Number(amount);
  const plan = useChequePlan(companyId, party, /^\d+(?:\.\d{1,2})?$/.test(amount) && wanted > 0 ? [wanted] : [], 'same');
  const cheques = plan.snapshot?.cheques ?? register;
  const today = plan.snapshot?.today ?? registerDay;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const habit = useMemo(() => partyHabit(cheques, party.trim() || null), [cheques, party]);

  // Every cheque on the date written on it. A spoiled leaf (cancelled, no amount) is not a cheque.
  const byDate = useMemo(() => {
    const map = new Map<string, DayTotals>();
    for (const cheque of cheques) {
      if (cheque.status === 'cancelled' && !Number(cheque.amount)) continue;
      const day = dueDate(cheque);
      const entry = map.get(day) ?? { given: 0, givenCount: 0, received: 0, receivedCount: 0, bounced: 0, cheques: [] };
      entry.cheques.push(cheque);
      if (cheque.status === 'bounced') entry.bounced += 1;
      else if (cheque.purpose !== 'security' && !cheque.reversed && (cheque.status === 'pending' || cheque.status === 'cleared')) {
        if (cheque.direction === 'out') { entry.given += Number(cheque.amount) || 0; entry.givenCount += 1; }
        else { entry.received += Number(cheque.amount) || 0; entry.receivedCount += 1; }
      }
      map.set(day, entry);
    }
    return map;
  }, [cheques]);

  const first = `${month}-01`;
  const offset = (weekdayOf(first) + 6) % 7;
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const cells: Array<string | null> = [...Array.from({ length: offset }, () => null), ...Array.from({ length: daysInMonth }, (_, index) => addDays(first, index))];
  while (cells.length % 7) cells.push(null);

  const show = (day: string) => {
    setMonth(day.slice(0, 7));
    setSelected(day);
  };
  const picked = byDate.get(selected);
  const pickedDay = plan.projection?.days.find(day => day.date === selected);
  const who = party.trim();

  return (
    <>
      <div className="card mb-4">
        <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}><Lightbulb size={16} /> When can I date a cheque?</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <div className="form-group"><label className="form-label" htmlFor="plan-amount">Cheque amount (₹)</label>
            <input id="plan-amount" type="number" min="0.01" step="0.01" inputMode="decimal" className="form-input" placeholder="e.g. 40000" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
          <div className="form-group"><label className="form-label" htmlFor="plan-party">Supplier (optional)</label>
            <input id="plan-party" className="form-input" list="plan-parties" placeholder="Supplier" value={party} onChange={(event) => setParty(event.target.value)} />
            <datalist id="plan-parties">{parties.map((name) => <option key={name} value={name} />)}</datalist></div>
        </div>

        {amount && !plan.ready && <p className="form-error">Enter a positive cheque amount with up to two decimals.</p>}
        <PlanFields plan={plan} onUse={dates => show(dates[0])} />

        {who && habit.count > 0 && habit.last && (
          <p className="text-sm text-muted" style={{ marginTop: 8 }}>
            Last cheque to {who} · {rupees(habit.last.amount)}, given {pretty(habit.last.issuedOn)}
            {habit.postDatedDays ? <>. You usually date their cheques {habit.postDatedDays} day{habit.postDatedDays === 1 ? '' : 's'} ahead</> : null}.
          </p>
        )}
      </div>

      <div className="card">
        <div className="card-header" style={{ gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
          <h3 className="card-title" style={{ flex: 1, textAlign: 'center' }}>{monthTitle(month)}</h3>
          {month !== today.slice(0, 7) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => show(today)}>Today</button>}
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
          {WEEKDAYS.map((name) => <div key={name} className="text-muted" style={{ fontSize: 11, textAlign: 'center', fontWeight: 600 }}>{name}</div>)}
          {cells.map((day, index) => {
            if (!day) return <div key={`blank-${index}`} />;
            const totals = byDate.get(day);
            const isSuggested = plan.schedule?.dates[0] === day;
            return (
              <button key={day} type="button" onClick={() => setSelected(day)} aria-pressed={selected === day}
                aria-label={`${pretty(day)}${totals ? `: ${totals.givenCount} given, ${totals.receivedCount} received` : ''}${isSuggested ? ', suggested date' : ''}`}
                style={{
                  minHeight: 64, padding: 4, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2, borderRadius: 8, cursor: 'pointer', minWidth: 0, overflow: 'hidden',
                  border: isSuggested ? '2px solid var(--color-success)' : day === today ? '2px solid var(--brand-primary)' : '1px solid var(--line)',
                  background: selected === day ? 'var(--panel-2)' : 'var(--bg-card)', color: 'var(--ink)', font: 'inherit',
                }}>
                <span style={{ fontSize: 12, fontWeight: day === today ? 700 : 500, color: day < today ? 'var(--ink-3)' : 'var(--ink)' }}>{Number(day.slice(8))}</span>
                {totals && totals.givenCount > 0 && <span style={{ fontSize: 11, color: 'var(--color-danger)', fontWeight: 600, whiteSpace: 'nowrap' }}>−{compact(totals.given)}{totals.givenCount > 1 ? ` ·${totals.givenCount}` : ''}</span>}
                {totals && totals.receivedCount > 0 && <span style={{ fontSize: 11, color: 'var(--color-success)', fontWeight: 600, whiteSpace: 'nowrap' }}>+{compact(totals.received)}{totals.receivedCount > 1 ? ` ·${totals.receivedCount}` : ''}</span>}
                {totals && totals.bounced > 0 && <span style={{ fontSize: 10, color: 'var(--color-danger)' }}>{totals.bounced} bounced</span>}
                {isSuggested && <span style={{ fontSize: 10, color: 'var(--color-success)', fontWeight: 700 }}>Suggested</span>}
              </button>
            );
          })}
        </div>
        <p className="text-muted" style={{ fontSize: 12, marginTop: 8 }}>
          <span style={{ color: 'var(--color-danger)', fontWeight: 600 }}>−</span> cheques you gave, <span style={{ color: 'var(--color-success)', fontWeight: 600 }}>+</span> cheques received, by written date. Security and stopped cheques are excluded from the totals.
        </p>

        <div style={{ borderTop: '1px solid var(--line)', marginTop: 12, paddingTop: 12 }}>
          <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{pretty(selected)}</h4>
          {(!picked || picked.cheques.length === 0) && <p className="text-muted text-sm">No cheque is dated this day.</p>}
          {picked && picked.cheques.length > 0 && (
            <div className="table-wrap">
              <table className="erp-table">
                <tbody>
                  {picked.cheques.map((cheque) => (
                    <tr key={cheque.id}>
                      <td style={{ color: cheque.direction === 'out' ? 'var(--color-danger)' : 'var(--color-success)', fontWeight: 600, whiteSpace: 'nowrap' }}>{cheque.direction === 'out' ? 'Given' : 'Received'}</td>
                      <td>{cheque.party || <span className="text-muted">—</span>}{cheque.purpose === 'security' && <div className="text-muted text-sm">Security cheque</div>}</td>
                      <td>{cheque.cheque_no ? <span className="pn-chip">{cheque.cheque_no}</span> : <span className="text-muted">No number</span>}</td>
                      <td className="text-right font-semibold">{Number(cheque.amount) ? rupees(cheque.amount) : <span className="text-muted">—</span>}</td>
                      <td><span className={`badge ${STATUS_BADGE[cheque.status]}`}>{STATUS_LABEL[cheque.status]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pickedDay && (
            <p className="text-muted text-sm" style={{ marginTop: 8 }}>
              Estimated available before this new cheque · <strong style={{ color: pickedDay.balance < 0 ? 'var(--color-danger)' : undefined }}>{rupees(pickedDay.balance)}</strong>
              {pickedDay.balance < 0 && <> · existing commitments exceed the estimate</>}.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
