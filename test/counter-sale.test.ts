/** Daily Sales: a sale recorded with no bill given (lib/counter-sale.ts, the owner, January 2027). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isCounterSale, paidByOf, prepareCounterSale, salesSummary, type CounterSaleInput } from '../lib/counter-sale';
import { entryLink, parseEntryIntent } from '../lib/entry-intent';

const TODAY = '2027-01-03';
const input = (extra: Partial<CounterSaleInput> = {}): CounterSaleInput => ({
  date: TODAY, customerId: null, paidBy: 'cash',
  lines: [{ product_id: 'p1', part_number: 'T-1', name: 'Test pin', qty: 2, unit_price: 295 }], ...extra,
});
const refused = (extra: Partial<CounterSaleInput>) => { const r = prepareCounterSale(input(extra), TODAY); assert.equal(r.ok, false); return r.ok ? '' : r.error; };

test('the price typed is what the customer pays, with GST inside it', () => {
  const checked = prepareCounterSale(input(), TODAY);
  assert.ok(checked.ok);
  assert.equal(checked.sale.total, 590);
  assert.equal(checked.sale.gstAmount, 90, 'GST is counted, never left out');
  assert.equal(checked.sale.paid, 590);
  assert.equal(checked.sale.status, 'paid');
  assert.equal(checked.sale.mode, 'Cash');
  assert.equal(checked.sale.items[0].line_total, 590);
});

test('money owed needs a named customer', () => {
  assert.match(refused({ paidBy: 'later' }), /choose the customer/);
  const part = prepareCounterSale(input({ paidBy: 'later', receivedNow: 200, customerId: 'cu1' }), TODAY);
  assert.ok(part.ok);
  assert.deepEqual([part.sale.paid, part.sale.status, part.sale.mode], [200, 'partial', 'Credit']);
  assert.match(refused({ paidBy: 'later', receivedNow: 600, customerId: 'cu1' }), /more than the total/);
});

test('what is missing is said in plain words', () => {
  assert.match(refused({ lines: [] }), /at least one item/);
  assert.match(refused({ lines: [{ product_id: null, part_number: '', name: 'Seal', qty: 1, unit_price: 0 }] }), /price of Seal/);
  assert.match(refused({ lines: [{ product_id: null, part_number: '', name: 'Seal', qty: 0, unit_price: 5 }] }), /how many of Seal/);
  assert.match(refused({ lines: [{ product_id: null, part_number: '', name: ' ', qty: 1, unit_price: 5 }] }), /needs a name/);
  assert.match(refused({ date: '2027-01-04' }), /after today/);
  assert.match(refused({ paidBy: 'barter' as never }), /how it was paid/);
});

test('the day adds up, with and without a bill', () => {
  const day = salesSummary([
    { id: 'CS-1001', total: 590, paid: 590, mode: 'Cash' },
    { id: 'CS-1002', total: 400, paid: 400, mode: 'UPI' },
    { id: 'CS-1003', total: 300, paid: 100, mode: 'Credit' },
    { id: '841', total: '1180', paid: '1000', mode: 'Credit' },
  ]);
  assert.deepEqual(day, { count: 4, total: 2470, due: 380, noBill: { count: 3, total: 1290, cash: 590, upi: 400 }, withBill: { count: 1, total: 1180 } });
});

test('only a CS- number is a sale without a bill', () => {
  assert.ok(isCounterSale('CS-1001'));
  for (const id of ['841', 'INV-1001', 'CS-', 'CS-12A', '', null]) assert.equal(isCounterSale(id), false);
  assert.deepEqual([paidByOf('Cash'), paidByOf('UPI'), paidByOf('Credit'), paidByOf(null)], ['cash', 'upi', 'later', 'later']);
});

test('the database numbers it apart from bills and never lets go of the rules', () => {
  const sql = readFileSync('scripts/counter-sales.sql', 'utf8');
  assert.match(sql, /'jde-invoice-number'/, 'the lock every bill takes');
  assert.match(sql, /jde_save_sales_invoice\(/, 'saved as a bill is, so stock and balances move');
  assert.match(sql, /from public, anon, authenticated/);
  const route = readFileSync('app/api/sales/counter-sale/route.ts', 'utf8');
  assert.match(route, /checkCompanyAccess\(companyId\)/);
});

test('making a bill from Daily Sales comes back to it', () => {
  const link = entryLink('sale', 'dailysales');
  assert.equal(parseEntryIntent(link.split('?')[1], ['sale']).returnTo, '/daily-sales');
});
