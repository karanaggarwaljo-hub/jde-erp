/**
 * Daily Sales: a sale written down in a few seconds, for a customer who is not given a bill (the
 * owner, January 2027: "there are some sales in which I don't give the invoice bill").
 *
 * It is a sale like any other, kept with the bills: it takes the parts out of Stock, and it counts in
 * the Day Book, the customer's balance, profit and the GST summary. Only its number is different. Bills
 * keep the shop's own bill numbers, and these take the next CS- number, so the two never mix. Giving it
 * a bill number later turns it into an ordinary bill (jde_rename_invoice).
 *
 * The price typed is what the customer hands over, so GST is read as already inside it. Pure: the
 * screen and the server check a sale with the same function.
 */

import { invoiceBalanceDue } from '@/lib/invoice-balance';
import { billTotals, lineNet } from '@/lib/invoice-totals';
import { round2 } from '@/lib/money';

/** Whether a sale was written in Daily Sales and no bill has been made for it. */
export function isCounterSale(id: string | null | undefined): boolean {
  return /^CS-\d+$/.test(String(id ?? ''));
}

/** The same rate a new bill starts with. */
export const COUNTER_GST_PERCENT = 18;

export type PaidBy = 'cash' | 'upi' | 'later';
export const PAID_BY: ReadonlyArray<{ value: PaidBy; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI / bank' },
  { value: 'later', label: 'Not paid yet' },
];

const MODE: Record<PaidBy, string> = { cash: 'Cash', upi: 'UPI', later: 'Credit' };

/** How a saved sale was paid, from the mode kept on it. */
export function paidByOf(mode: string | null | undefined): PaidBy {
  const text = String(mode ?? '').toLowerCase();
  return text === 'cash' ? 'cash' : text === 'upi' ? 'upi' : 'later';
}

export type CounterSaleLine = { product_id: string | null; part_number: string; name: string; qty: number; unit_price: number };
export type CounterSaleInput = { date: string; customerId: string | null; lines: CounterSaleLine[]; paidBy: PaidBy; receivedNow?: number };

export type CounterSale = {
  date: string;
  customerId: string | null;
  items: Array<CounterSaleLine & { line_total: number; discount_percent: number; discount_amount: number }>;
  total: number;
  paid: number;
  status: 'paid' | 'partial' | 'unpaid';
  mode: string;
  gstPercent: number;
  gstAmount: number;
};

/** What the lines come to, as typed: the amount the customer pays. */
export function counterSaleTotals(lines: ReadonlyArray<{ qty: number; unit_price: number }>) {
  return billTotals({ lines: lines.map((line) => ({ qty: line.qty, price: line.unit_price })), discountPercent: 0, gstPercent: COUNTER_GST_PERCENT, gstInclusive: true });
}

/** Checks a sale and works out its figures, or says in plain words what to fix. */
export function prepareCounterSale(input: CounterSaleInput, today: string): { ok: true; sale: CounterSale } | { ok: false; error: string } {
  const wrong = (error: string) => ({ ok: false as const, error });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return wrong('Choose the date of the sale.');
  if (input.date > today) return wrong('The date cannot be after today.');
  if (!Array.isArray(input.lines) || input.lines.length === 0) return wrong('Add at least one item.');

  const items: CounterSale['items'] = [];
  for (const line of input.lines) {
    const name = String(line?.name ?? '').trim();
    const qty = Number(line?.qty);
    const price = round2(Number(line?.unit_price));
    if (!name) return wrong('Every item needs a name.');
    if (!Number.isFinite(qty) || qty <= 0) return wrong(`Type how many of ${name}.`);
    if (!Number.isFinite(price) || price <= 0) return wrong(`Type the price of ${name}.`);
    items.push({
      product_id: line.product_id || null, part_number: String(line.part_number ?? '').trim(), name, qty, unit_price: price,
      line_total: lineNet({ qty, price }), discount_percent: 0, discount_amount: 0,
    });
  }

  if (!(input.paidBy in MODE)) return wrong('Choose how it was paid.');
  const { total, gstAmount } = counterSaleTotals(items);
  const received = input.paidBy === 'later' ? round2(Number(input.receivedNow) || 0) : total;
  if (received < 0 || received > total) return wrong('Received now cannot be more than the total.');
  // Money owed has to be on somebody's account, the same rule a bill follows.
  if (received < total && !input.customerId) return wrong('It is not fully paid, so choose the customer who owes it.');

  return {
    ok: true,
    sale: {
      date: input.date, customerId: input.customerId || null, items, total, paid: received,
      status: received >= total ? 'paid' : received > 0 ? 'partial' : 'unpaid',
      mode: MODE[input.paidBy], gstPercent: COUNTER_GST_PERCENT, gstAmount,
    },
  };
}

export type ListedSale = { id: string; total: number | string; paid: number | string; mode?: string | null; settlement_write_off?: number | string | null };

/** What the sales of a day (or a month) come to. Drafts and cancelled bills are left out before this. */
export function salesSummary(sales: readonly ListedSale[]) {
  const sum = (rows: readonly ListedSale[], of: (row: ListedSale) => number) => round2(rows.reduce((total, row) => total + of(row), 0));
  const total = (row: ListedSale) => Number(row.total) || 0;
  const noBill = sales.filter((row) => isCounterSale(row.id));
  const withBill = sales.filter((row) => !isCounterSale(row.id));
  const paidIn = (way: PaidBy) => sum(noBill.filter((row) => paidByOf(row.mode) === way), (row) => Number(row.paid) || 0);
  return {
    count: sales.length,
    total: sum(sales, total),
    due: sum(sales, (row) => invoiceBalanceDue(row as Parameters<typeof invoiceBalanceDue>[0])),
    noBill: { count: noBill.length, total: sum(noBill, total), cash: paidIn('cash'), upi: paidIn('upi') },
    withBill: { count: withBill.length, total: sum(withBill, total) },
  };
}
