import { addDays, daysBetween } from './cheque-plan';
import { addMonths } from './cheque-split';
import { isChequeDate, type ChequeRow } from './cheques';
import { shopDay } from './logbook';
import { methodFromText } from './money-book';

/** Three rolling calendar months through yesterday in the shop's time zone.
 * Use exactly the same range for the queries, averages and explanation. */
export function forecastHistory(today: string) {
  const from = addMonths(today, -3);
  return { from, through: addDays(today, -1), days: daysBetween(from, today) };
}

export type ChequeForecast = {
  history: ReturnType<typeof forecastHistory>;
  unregisteredOut?: number;
  salesPerDay: number;
  spendingPerDay: number;
  salesTotal: number;
  purchasesTotal: number;
  expensesTotal: number;
  receiptDays: number;
  bills: { supplier: string; date: string; due: string; amount: number }[];
};

type Money = number | string | null;
export type PendingSource = { id: string; amount: Money };

/** A payment and its register row are saved separately. If the latter is missing,
 *  reserve the full amount today. A registered cheque's status takes precedence. */
export function unregisteredOut(cheques: ChequeRow[], sources: Record<string, PendingSource[]>): number {
  const recorded = new Set(cheques.filter(row => row.direction === 'out').map(row => `${row.source_table}:${row.source_id}`));
  let total = 0;
  for (const [table, rows] of Object.entries(sources)) {
    for (const row of rows) {
      if (!recorded.has(`${table}:${row.id}`)) total += Math.abs(paise(row.amount));
    }
  }
  return total / 100;
}

type Payment = { date: string; amount: Money; method: string | null };
type Document = { id: string; date: string; paid: Money; status: string };
export type ForecastRows = {
  receipts: Payment[];
  payments: Payment[];
  expenses: { date: string; amount: Money; mode: string | null }[];
  invoices: Document[];
  purchases: (Document & { supplier: string; supplier_invoice_date: string | null; total: Money })[];
  suppliers: { name: string; terms: number | string | null; balance: Money }[];
  allocations: { invoice_id: string; amount: Money }[];
  supplierAllocations: { po_id: string; amount: Money }[];
  entries: { kind: string; source_id: string; amount: Money }[];
  refunds: { id: string; invoice_id: string; created_at: string; refund_or_credit_amount: Money }[];
  returns: { purchase_order_id: string; total: Money }[];
};

function paise(value: Money) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function add(map: Map<string, number>, id: string, amount: number) {
  map.set(id, (map.get(id) ?? 0) + amount);
}

/** The order's paid figure already includes issued cheques. Returns reduce the supplier
 *  balance, but the purchase order keeps its original total. Reserve only the unpaid remainder. */
function openBills(rows: ForecastRows, today: string): ChequeForecast['bills'] {
  const credits = new Map<string, number>();
  for (const row of rows.returns) add(credits, row.purchase_order_id, paise(row.total));
  const key = (name: string) => (name ?? '').trim().toLowerCase();
  const suppliers = new Map(rows.suppliers.map(row => [key(row.name), {
    name: row.name,
    terms: row.terms == null || row.terms === '' ? NaN : Number(row.terms),
    remaining: row.balance == null ? null : Math.max(0, paise(row.balance)),
  }]));

  const bills: ChequeForecast['bills'] = [];
  // Reserve the oldest bills first, mirroring the payment screen's allocation order.
  const orders = rows.purchases.filter(po => po.status === 'received')
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.id.localeCompare(b.id));
  for (const po of orders) {
    const supplier = suppliers.get(key(po.supplier));
    const owed = paise(po.total) - paise(po.paid) - (credits.get(po.id) ?? 0);
    const amount = Math.min(owed, supplier?.remaining ?? owed);
    if (amount <= 0) continue;
    if (supplier && supplier.remaining !== null) supplier.remaining -= amount;
    const base = po.supplier_invoice_date && isChequeDate(po.supplier_invoice_date) ? po.supplier_invoice_date : po.date;
    const terms = supplier?.terms ?? NaN;
    const due = isChequeDate(base) && Number.isInteger(terms) && terms >= 0 && terms <= daysBetween(base, '9999-12-31')
      ? addDays(base, terms) : today;
    bills.push({ supplier: supplier?.name ?? po.supplier ?? '', date: isChequeDate(po.date) ? po.date : today, due, amount: amount / 100 });
  }
  // An opening balance or an unmatched payable has no known credit period.
  for (const supplier of suppliers.values()) {
    if (supplier.remaining) bills.push({ supplier: supplier.name, date: today, due: today, amount: supplier.remaining / 100 });
  }
  return bills;
}

/** Work in integer paise over completed shop days. Cheque entries in rows.entries only
 *  identify money already included in a document. The register supplies actual clearance dates. */
export function buildChequeForecast(today: string, cheques: ChequeRow[], rows: ForecastRows): ChequeForecast {
  const history = forecastHistory(today);
  const recent = (day: string) => day >= history.from && day < today && isChequeDate(day);
  const salesByDay = new Map<string, number>();
  const invoiceDeductions = new Map<string, number>();
  const purchaseDeductions = new Map<string, number>();
  const refundCheques = new Set<string>();
  for (const row of rows.allocations) add(invoiceDeductions, row.invoice_id, paise(row.amount));
  for (const row of rows.supplierAllocations) add(purchaseDeductions, row.po_id, paise(row.amount));
  for (const row of rows.entries) {
    if (row.kind === 'sale_counter') add(invoiceDeductions, row.source_id, Math.max(0, paise(row.amount)));
    if (row.kind === 'purchase_paid' || row.kind === 'purchase_payment') add(purchaseDeductions, row.source_id, Math.max(0, -paise(row.amount)));
    if (row.kind === 'sale_refund') refundCheques.add(row.source_id);
  }

  // Returns cap invoice.paid. Reconstruct the original counter receipt, then take the
  // refund off on its own day. A credit against an unpaid balance moves no cash.
  for (const row of rows.refunds) {
    const refund = paise(row.refund_or_credit_amount);
    if (refund <= 0) continue;
    add(invoiceDeductions, row.invoice_id, -refund);
    const date = shopDay(row.created_at);
    if (recent(date) && !refundCheques.has(row.id)) add(salesByDay, date, -refund);
  }
  for (const row of rows.invoices) {
    if (!recent(row.date) || row.status === 'draft' || row.status === 'cancelled') continue;
    add(salesByDay, row.date, Math.max(0, paise(row.paid) - (invoiceDeductions.get(row.id) ?? 0)));
  }
  for (const row of rows.receipts) {
    if (recent(row.date) && methodFromText(row.method) !== 'cheque') add(salesByDay, row.date, paise(row.amount));
  }
  for (const cheque of cheques) {
    if (cheque.direction !== 'in' || cheque.purpose !== 'payment' || cheque.party_type !== 'customer'
      || cheque.status !== 'cleared' || cheque.reversed || !cheque.status_on || !recent(cheque.status_on)) continue;
    add(salesByDay, cheque.status_on, paise(cheque.amount));
  }

  // Direct non-cheque payments only update the order's paid amount. As in the Day Book,
  // attribute them to the purchase date. Separately allocated payments have their own dates.
  let purchases = 0;
  let expenses = 0;
  for (const row of rows.purchases) {
    if (!recent(row.date) || row.status === 'draft' || row.status === 'cancelled') continue;
    purchases += Math.max(0, paise(row.paid) - (purchaseDeductions.get(row.id) ?? 0));
  }
  for (const row of rows.payments) {
    if (recent(row.date) && methodFromText(row.method) !== 'cheque') purchases += paise(row.amount);
  }
  for (const row of rows.expenses) {
    if (recent(row.date) && methodFromText(row.mode) !== 'cheque') expenses += paise(row.amount);
  }
  const days = [...salesByDay.values()];
  const receiptDays = days.filter(value => value > 0).length;
  const sales = Math.max(0, days.reduce((sum, value) => sum + value, 0));
  return {
    history,
    // Include zero-activity days so a single collection isn't repeated every day.
    salesPerDay: Math.floor(sales / history.days) / 100,
    spendingPerDay: Math.ceil((purchases + expenses) / history.days) / 100,
    salesTotal: sales / 100, purchasesTotal: purchases / 100, expensesTotal: expenses / 100,
    receiptDays, bills: openBills(rows, today),
  };
}
