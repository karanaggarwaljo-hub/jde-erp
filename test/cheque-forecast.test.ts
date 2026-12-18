import assert from 'node:assert/strict';
import test from 'node:test';
import { buildChequeForecast, type ForecastRows } from '../lib/cheque-forecast';
import type { ChequeRow } from '../lib/cheques';

const today = '2026-11-01';
const date = '2026-10-30';
const invoice = { id: 'I1', date, paid: 100, status: 'paid' };
const order = { id: 'P1', date, paid: 0, total: 100, status: 'received', supplier: 'Parts', supplier_invoice_date: null };
const cheque: ChequeRow = {
  id: 'C1', direction: 'in', account_id: null, bank_name: null, cheque_no: '017', cheque_date: date,
  issued_on: '2026-09-30', party: 'Customer', party_type: 'customer', amount: 30, purpose: 'payment',
  status: 'cleared', status_on: date, source_table: 'money_entries', source_id: 'M1', reversed: false,
  note: null, created_at: '2026-09-30T00:00:00Z',
};

function forecast(rows: Partial<ForecastRows>, cheques: ChequeRow[] = []) {
  return buildChequeForecast(today, cheques, {
    receipts: [], payments: [], expenses: [], invoices: [], purchases: [], suppliers: [], returns: [],
    refunds: [], allocations: [], supplierAllocations: [], entries: [], ...rows,
  });
}

test('one receipt day, even with several sales, is not a daily income estimate', () => {
  const result = forecast({
    invoices: [invoice, { ...invoice, date: today }, { ...invoice, date: '2026-10-01' },
      { ...invoice, status: 'draft' }, { ...invoice, status: 'cancelled' }],
    receipts: [{ date, amount: 10000, method: null }],
  });
  assert.equal(result.salesTotal, 10100);
  assert.equal(result.receiptDays, 1);
  assert.equal(result.salesPerDay, 0);
});

test('allocations and counter cheques do not inflate receipts, and only actual clearance counts', () => {
  const result = forecast({
    invoices: [{ ...invoice, paid: '170.03' }],
    allocations: [{ invoice_id: 'I1', amount: 40 }, { invoice_id: 'I1', amount: 20 }],
    receipts: [{ date: '2026-10-02', amount: 40, method: null }, { date, amount: 20, method: 'cheque' }],
    entries: [{ source_id: 'I1', kind: 'sale_counter', amount: 30 }, { source_id: 'I1', kind: 'sale_counter', amount: 10 }],
  }, [
    cheque, { ...cheque, source_table: 'payments_received', source_id: 'R1', amount: 20, status_on: '2026-10-31' },
    { ...cheque, amount: 10, status: 'pending' }, { ...cheque, status: 'bounced' },
    { ...cheque, status_on: today }, { ...cheque, status_on: '2026-10-01' }, { ...cheque, direction: 'out' },
    { ...cheque, purpose: 'security' }, { ...cheque, reversed: true },
  ]);
  // 70.03 at the counter + 40 separately paid + 50 cleared, across three days.
  assert.equal(result.salesTotal, 160.03);
  assert.equal(result.receiptDays, 3);
  assert.equal(result.salesPerDay, 5.33);
});

test('cash refunds reduce receipts once, using the Indian shop day, with cheque refunds handled separately', () => {
  const refund = { id: 'R1', invoice_id: 'I1', created_at: '2026-10-31T18:29:00Z', refund_or_credit_amount: 10 };
  const result = forecast({
    invoices: [{ ...invoice, paid: 70 }],
    refunds: [refund, { ...refund, id: 'R2', created_at: '2026-10-31T18:30:00Z' }, { ...refund, id: 'R3' },
      { ...refund, id: 'R4', invoice_id: 'old' }],
    entries: [{ source_id: 'R3', kind: 'sale_refund', amount: -10 }],
  });
  assert.equal(result.salesTotal, 80); // Original 100, less two cash refunds yesterday.
});

test('spending rounds up after excluding cheques, duplicate allocations and out-of-window payments', () => {
  const result = forecast({
    purchases: [{ ...order, paid: 240.01, total: 240.01 }, { ...order, date: '2026-08-01', paid: 100 }],
    supplierAllocations: [{ po_id: 'P1', amount: 100 }],
    entries: [{ source_id: 'P1', kind: 'purchase_paid', amount: -30 }, { source_id: 'P1', kind: 'purchase_payment', amount: -20 }],
    payments: [{ date, amount: 40, method: null }, { date, amount: 60, method: 'cheque' }],
    expenses: [{ date, amount: 70, mode: 'UPI' }, { date, amount: 100, mode: 'Cheque #20' }, { date: today, amount: 25, mode: null }],
  });
  assert.equal(result.purchasesTotal, 130.01);
  assert.equal(result.expensesTotal, 70);
  assert.equal(result.spendingPerDay, 6.67);
  assert.deepEqual(result.bills, []);
});

test('open bills use invoice dates and supplier terms, preserve FIFO order and respect supplier credits', () => {
  const result = forecast({
    purchases: [order, { ...order, id: 'P0', supplier: ' PARTS ', date: '2026-09-01', supplier_invoice_date: '2026-08-30', paid: 25 },
      { ...order, id: 'P2', status: 'draft', supplier: 'Draft' }, { ...order, id: 'P3', supplier: 'Other' }],
    returns: [{ purchase_order_id: 'P0', total: 15 }],
    suppliers: [{ name: 'Parts', terms: '15', balance: 80 }, { name: 'Opening', terms: 20, balance: 45 },
      { name: 'Credit', terms: 30, balance: -100 }],
  });
  assert.deepEqual(result.bills, [
    { supplier: 'Parts', date: '2026-09-01', due: '2026-09-14', amount: 60 },
    { supplier: 'Parts', date, due: '2026-11-14', amount: 20 },
    { supplier: 'Other', date, due: today, amount: 100 },
    { supplier: 'Opening', date: today, due: today, amount: 45 },
  ]);
});

test('zero credit days are valid, missing terms are due today', () => {
  const rows = { purchases: [{ ...order, supplier_invoice_date: '2026-02-30' }] };
  assert.equal(forecast({ ...rows, suppliers: [{ name: 'Parts', terms: 0, balance: 100 }] }).bills[0].due, date);
  assert.equal(forecast({ ...rows, suppliers: [{ name: 'Parts', terms: null, balance: 100 }] }).bills[0].due, today);
});

test('each forecast query stays in one company, pages through allocations, and propagates missing data', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://supabase.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
  const urls: URL[] = [];
  let fail = false;
  const original = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    urls.push(url);
    const offset = Number(url.searchParams.get('offset'));
    if (url.pathname.endsWith('/jde_invoices') && !offset) return Response.json([invoice]);
    if (url.pathname.endsWith('/jde_payment_allocations') && offset < 2) return Response.json([{ invoice_id: 'I1', amount: 25 }]);
    if (fail && url.pathname.endsWith('/jde_expenses')) return Response.json({ message: 'missing expenses' }, { status: 400 });
    return Response.json([]);
  };
  try {
    const { getChequeForecast } = await import('../lib/db');
    const result = await getChequeForecast('shop', today, []);
    assert.equal(result.salesTotal, 50);
    for (const url of urls) {
      assert.equal(url.searchParams.get('company_id'), 'eq.shop');
      assert.equal(url.searchParams.get('order'), 'id.asc');
    }
    fail = true;
    await assert.rejects(getChequeForecast('shop', today, []), { message: 'missing expenses' });
  } finally {
    globalThis.fetch = original;
  }
});
