import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, checkSchedule, partyHabit, projectDays, suggestSchedule, type PlanInput } from '../lib/cheque-plan';
import type { ChequeRow } from '../lib/cheques';
import { unregisteredOut } from '../lib/cheque-forecast';

// 2026-10-19 is a Monday.
const today = '2026-10-19';
const cheque = (overrides: Partial<ChequeRow>): ChequeRow => ({
  id: '1', direction: 'out', account_id: 'hdfc', bank_name: null, cheque_no: '000101', cheque_date: '2026-10-21', issued_on: '2026-10-19',
  party: 'Ramesh Traders', party_type: 'supplier', amount: 10000, purpose: 'payment', status: 'pending', status_on: null,
  source_table: null, source_id: null, reversed: false, note: null, created_at: '2026-10-19T10:00:00Z',
  ...overrides,
});

const base: PlanInput = {
  today, bills: [], cheques: [], startBalance: 0, salesPerDay: 0, spendingPerDay: 0,
  party: '', amounts: [3000],
};

test('a missing register entry still reserves money once, even if other sources share its ID', () => {
  const cheques = [cheque({ source_table: 'supplier_payments', source_id: 'p1', amount: 100 })];
  const missing = unregisteredOut(cheques, {
    supplier_payments: [{ id: 'p1', amount: 100 }, { id: 'p2', amount: '50.12' }],
    money_entries: [{ id: 'p1', amount: -30 }],
  });
  assert.equal(missing, 80.12);
  const { days } = projectDays({ ...base, cheques, unregisteredOut: missing, startBalance: 180.12 });
  assert.equal(days[0].balance, 100);
  assert.equal(days[2].balance, 0);
});

test('only pending outgoing payments reserve money, including overdue and undated cheques', () => {
  const { days } = projectDays({
    ...base, startBalance: 1000, salesPerDay: 1000, horizon: 3,
    cheques: [
      cheque({ cheque_date: '2026-10-21', amount: 4000 }),
      cheque({ direction: 'in', cheque_date: '2026-10-20', amount: 2500 }),
      cheque({ direction: 'in', cheque_date: '2026-10-10', amount: 5000 }),
      cheque({ cheque_date: '2026-10-10', amount: 500 }),
      cheque({ cheque_date: null, amount: 100 }),
      cheque({ purpose: 'security' }), cheque({ status: 'cleared' }), cheque({ status: 'bounced' }),
      cheque({ status: 'cancelled' }), cheque({ status: 'returned' }), cheque({ reversed: true }),
    ],
  });
  assert.deepEqual(days.map(day => day.balance), [400, 400, -2600, -1600]);
  assert.deepEqual(days.map(day => day.sales), [0, 0, 1000, 2000], 'no reliance on same-day receipts');
});

test('issued cheques at and beyond the cut-off are covered once for single and split plans', () => {
  for (const amounts of [[3000], [1500, 1500]]) {
    const horizon = amounts.length === 1 ? 90 : 180;
    const atEnd = addDays(today, horizon);
    const later = addDays(atEnd, 10);
    const plan = projectDays({ ...base, amounts, startBalance: 6000, cheques: [
      cheque({ cheque_date: atEnd, amount: 1000 }), cheque({ cheque_date: later, amount: 2000.01 }),
    ] });
    assert.equal(plan.issued.total, 3000.01);
    assert.equal(plan.reservedLater, 2000.01);
    assert.equal(plan.days[horizon - 1].chequesOut, 0);
    assert.equal(plan.days[horizon].balance, 2999.99);
    assert.deepEqual(suggestSchedule(plan.days, amounts, 'week').dates, []);
    assert.equal(checkSchedule(plan.days, amounts, amounts.map(() => today), 0)?.shortBy, 0.01);
  }
});

test('the earliest date must survive a later dip, and the entered date is checked independently', () => {
  const { days } = projectDays({
    ...base, startBalance: 1000, salesPerDay: 1000,
    cheques: [cheque({ cheque_date: '2026-10-24', amount: 5000 })],
  });
  assert.deepEqual(suggestSchedule(days, [3000], 'same'), { dates: ['2026-10-27'], shortBy: 0, lowest: 0 });
  assert.deepEqual(checkSchedule(days, [3000], ['2026-10-22'], 0), { on: '2026-10-24', shortBy: 3000 });
  assert.equal(checkSchedule(days, [3000], ['2026-10-27'], 0)?.shortBy, 0);
  assert.equal(checkSchedule(days, [3000], ['2026-10-18'], 0), null);
  assert.equal(checkSchedule(days, [3000], ['2027-05-01'], 0), null);
});

test('new spending and a cash reserve delay the date, and suggestions skip weekends', () => {
  const { days } = projectDays({ ...base, startBalance: 500, salesPerDay: 1500, spendingPerDay: 500 });
  assert.deepEqual(days.slice(0, 4).map(day => day.balance), [500, 0, 1000, 2000]);
  assert.deepEqual(suggestSchedule(days, [3000], 'same').dates, ['2026-10-23']);
  assert.deepEqual(suggestSchedule(days, [3000], 'same', 0.01).dates, ['2026-10-26']);
  assert.deepEqual(suggestSchedule(days, [500], 'same').dates, ['2026-10-21'], 'tomorrow’s expenses are reserved');
  assert.deepEqual(suggestSchedule(days, [0], 'same').dates, []);
});

test('oldest unpaid purchases are offset only for the supplier being paid', () => {
  const input: PlanInput = {
    ...base, startBalance: 10000, party: '  SUN  ', amounts: [1500, 1000],
    bills: [
      { supplier: 'Sun', date: '2026-10-15', due: '2026-10-21', amount: 3000 },
      { supplier: 'Sun', date: '2026-09-01', due: '2026-10-01', amount: 2000 },
      { supplier: 'Moon', date: '2026-08-15', due: '2026-10-10', amount: 500 },
    ],
  };
  const { days, firstDue, applied } = projectDays(input);
  assert.equal(firstDue, '2026-10-01');
  assert.equal(applied, 2500);
  assert.deepEqual(days.slice(0, 3).map(day => day.billsDue), [500, 500, 3000]);
  assert.equal(suggestSchedule(days, input.amounts, 'same').lowest, 4500);
  assert.equal(projectDays({ ...input, party: '' }).days[2].billsDue, 5500);
  assert.equal(projectDays({ ...input, amounts: [6000] }).applied, 5000);
});

test('no history requires funds already in the bank, with exact paise, even when the horizon ends on Sunday', () => {
  const { days } = projectDays({ ...base, startBalance: 2000.03, horizon: 6 });
  assert.deepEqual(suggestSchedule(days, [2000.02], 'same', 0.01), { dates: [today], shortBy: 0, lowest: 0.01 });
  assert.deepEqual(suggestSchedule(days, [5000], 'same'), { dates: [], shortBy: 2999.97, lowest: null });
  assert.deepEqual(suggestSchedule(days, [1000, 1000], 'week').dates, []);
  assert.deepEqual(suggestSchedule(days, [1000, 1001], 'same').dates, []);
});

test('split dates preserve the chosen interval, reserve each earlier part and never return half a plan', () => {
  const { days } = projectDays({ ...base, startBalance: 1000, salesPerDay: 100, amounts: [1000, 900] });
  assert.deepEqual(suggestSchedule(days, [1000, 900], 'week').dates, [today, '2026-10-29']);
  assert.deepEqual(suggestSchedule(days, [1000, 900], 'month').dates, [today, '2026-11-19']);
  assert.deepEqual(suggestSchedule(days, [1000, 900], 'same').dates, ['2026-10-29', '2026-10-29']);
  assert.deepEqual(suggestSchedule(days, [1000, 20000], 'week').dates, []);
  assert.equal(checkSchedule(days, [900, 1000], ['2026-10-26', today], 0)?.shortBy, 300);
  assert.equal(checkSchedule(days, [900, 1000], [today, today], 0)?.shortBy, 900);
});

test('monthly recommendations keep their original month-end anchor after February', () => {
  const { days } = projectDays({ ...base, today: '2025-01-31', startBalance: 3000 });
  assert.deepEqual(suggestSchedule(days, [1000, 1000, 1000], 'month').dates, ['2025-01-31', '2025-02-28', '2025-03-31']);
});

test('a single proposed cheque can be covered today even without any future receipts', () => {
  const { days } = projectDays({ ...base, startBalance: 8000, cheques: [cheque({ amount: 5000 })] });
  assert.deepEqual(suggestSchedule(days, [3000], 'same').dates, [today]);
  assert.equal(suggestSchedule(days, [3000.01], 'same').shortBy, 0.01);
});

test('how you usually pay someone: how far ahead the cheques are dated, and how often', () => {
  const cheques = [
    cheque({ id: '1', issued_on: '2026-08-01', cheque_date: '2026-08-16', amount: 20000 }),
    cheque({ id: '2', issued_on: '2026-09-01', cheque_date: '2026-09-11', amount: 25000 }),
    cheque({ id: '3', issued_on: '2026-10-01', cheque_date: '2026-10-16', amount: 30000 }),
    cheque({ id: '4', party: 'Someone else', issued_on: '2026-10-05', cheque_date: '2026-10-05' }),
    cheque({ id: '6', status: 'bounced' }),
    cheque({ id: '5', status: 'cancelled', issued_on: '2026-10-10', cheque_date: '2026-12-31' }),
  ];
  const habit = partyHabit(cheques, ' ramesh traders ');
  assert.equal(habit.count, 3);
  assert.equal(habit.postDatedDays, 15);
  assert.equal(habit.everyDays, 31, 'a month apart: 31 and 30 days');
  assert.deepEqual(habit.last, { issuedOn: '2026-10-01', chequeDate: '2026-10-16', amount: 30000 });
  assert.equal(partyHabit(cheques).count, 4, 'everyone, when no one is chosen');
  assert.equal(addDays(today, 15), '2026-11-03');
});
