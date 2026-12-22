/**
 * One supplier's bills (lib/supplier-bills.ts), December 2026: the owner asked for a window, opened by
 * clicking a supplier, that lists every bill of that supplier.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { billTotals, supplierBills, type SupplierPurchase } from '../lib/supplier-bills';

const purchases: SupplierPurchase[] = [
  { id: 'PO-1009', supplier: 'KRISHNA HYDRAULICS', date: '2026-11-02', total: 12000, paid: 12000, status: 'received', supplier_invoice_no: ' KH/221 ' },
  { id: 'PO-1013', supplier: 'KRISHNA HYDRAULICS', date: '2026-12-10', total: '39170', paid: '10000', status: 'received', supplier_invoice_no: 'KH/305', gst_amount: '5975.08', items: 4 },
  { id: 'PO-1012', supplier: 'KRISHNA HYDRAULICS', date: '2026-12-10', total: 800, paid: 0, status: 'received' },
  { id: 'PO-1014', supplier: 'KRISHNA HYDRAULICS', date: '2026-12-20', total: 5000, paid: 0, status: 'ordered' },
  { id: 'PO-1011', supplier: 'RKCPL LTD', date: '2026-12-01', total: 9000, paid: 0, status: 'received' },
];

test('only that supplier’s bills, newest first, the higher purchase number first on the same day', () => {
  const bills = supplierBills(purchases, 'KRISHNA HYDRAULICS');
  assert.deepEqual(bills.map((bill) => bill.id), ['PO-1014', 'PO-1013', 'PO-1012', 'PO-1009']);
});

test('each bill says what is paid and what is still owed', () => {
  const byId = Object.fromEntries(supplierBills(purchases, 'KRISHNA HYDRAULICS').map((bill) => [bill.id, bill]));
  assert.equal(byId['PO-1013'].due, 29170);
  assert.equal(byId['PO-1013'].state, 'part');
  assert.equal(byId['PO-1013'].gst, 5975.08);
  assert.equal(byId['PO-1013'].items, 4);
  assert.equal(byId['PO-1013'].billNo, 'KH/305');
  assert.equal(byId['PO-1009'].state, 'paid');
  assert.equal(byId['PO-1009'].billNo, 'KH/221');
  assert.equal(byId['PO-1012'].state, 'unpaid');
  assert.equal(byId['PO-1012'].billNo, '');
});

test('a purchase not received yet owes nothing yet', () => {
  const bill = supplierBills(purchases, 'KRISHNA HYDRAULICS').find((b) => b.id === 'PO-1014');
  assert.equal(bill?.state, 'not_received');
  assert.equal(bill?.due, 0);
});

test('an overpaid bill owes nothing rather than a negative amount', () => {
  const [bill] = supplierBills([{ id: 'PO-1', supplier: 'A', date: '2026-01-01', total: 100, paid: 150, status: 'received' }], 'A');
  assert.equal(bill.due, 0);
  assert.equal(bill.state, 'paid');
});

test('the totals add up the bills', () => {
  const totals = billTotals(supplierBills(purchases, 'KRISHNA HYDRAULICS'));
  assert.deepEqual(totals, { count: 4, total: 56970, paid: 22000, due: 29970, unpaid: 2 });
});

test('a supplier with no purchases has no bills', () => {
  assert.deepEqual(supplierBills(purchases, 'NEW SUPPLIER'), []);
  assert.deepEqual(billTotals([]), { count: 0, total: 0, paid: 0, due: 0, unpaid: 0 });
});
