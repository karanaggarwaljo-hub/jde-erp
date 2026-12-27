/**
 * One supplier's or customer's bills (lib/party-bills.ts), December 2026: the owner asked for a window,
 * opened by clicking a supplier, that lists every bill of that supplier, then the same for customers.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { billTotals, customerBills, supplierBills, type CustomerInvoice, type SupplierPurchase } from '../lib/party-bills';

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

const invoices: CustomerInvoice[] = [
  { id: 'INV-1001', customer: 'Garg Construction', date: '2026-12-01', total: 2832, paid: 2832, status: 'paid' },
  { id: 'INV-1002', customer: 'Garg Construction', date: '2026-12-05', total: '1180', paid: '500', status: 'partial', gst_amount: '180' },
  { id: 'INV-1003', customer: 'Garg Construction', date: '2026-12-05', total: 4720, paid: 0, status: 'unpaid' },
  { id: 'INV-1004', customer: 'Garg Construction', date: '2026-12-08', total: 1000, paid: 950, status: 'paid', settlement_write_off: 50 },
  { id: 'INV-1005', customer: 'Garg Construction', date: '2026-12-20', total: 9000, paid: 0, status: 'draft' },
  { id: 'INV-1006', customer: 'Garg Construction', date: '2026-12-21', total: 3000, paid: 0, status: 'cancelled' },
  { id: 'INV-1007', customer: 'Sharma Earth Movers', date: '2026-12-21', total: 5000, paid: 0, status: 'unpaid' },
];

test('a customer’s bills: only theirs, newest first, each with its state', () => {
  const bills = customerBills(invoices, 'Garg Construction');
  assert.deepEqual(bills.map((bill) => [bill.id, bill.state]), [
    ['INV-1006', 'cancelled'], ['INV-1005', 'draft'], ['INV-1004', 'settled'],
    ['INV-1003', 'unpaid'], ['INV-1002', 'part'], ['INV-1001', 'paid'],
  ]);
});

test('a draft or cancelled bill owes nothing and is left out of the totals', () => {
  const bills = customerBills(invoices, 'Garg Construction');
  const draft = bills.find((bill) => bill.id === 'INV-1005');
  assert.equal(draft?.due, 0);
  assert.equal(draft?.counted, false);
  assert.deepEqual(billTotals(bills), { count: 4, total: 9732, paid: 4282, due: 5400, unpaid: 2 });
});

test('an amount let go at settlement is not owed', () => {
  const bill = customerBills(invoices, 'Garg Construction').find((b) => b.id === 'INV-1004');
  assert.equal(bill?.due, 0);
  assert.equal(bill?.writtenOff, 50);
});

test('a customer’s bill carries its GST and no separate bill number', () => {
  const bill = customerBills(invoices, 'Garg Construction').find((b) => b.id === 'INV-1002');
  assert.equal(bill?.gst, 180);
  assert.equal(bill?.due, 680);
  assert.equal(bill?.billNo, '');
});
