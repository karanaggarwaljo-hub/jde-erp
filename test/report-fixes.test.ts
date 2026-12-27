import assert from 'node:assert/strict';
import test from 'node:test';
import { costOfSales } from '../lib/period-accounts';
import { profitLines, profitTotals } from '../lib/part-profit';
import { buildTallyInvoice } from '../lib/tally-invoice';
import { gstSummary, NO_HSN } from '../lib/gst-summary';

/** The owner's bills drew on stock loaded at ₹0, and Reports called the whole sale profit. */
test('a sale from stock that went in at ₹0 has no known cost, unless the part has a cost price today', () => {
  const invoices = [{ id: 'B1', total: 1180, gst_amount: 180 }];
  const items = [
    { id: 'i1', invoice_id: 'B1', product_id: 'p1', qty: 2, name: 'Loader tooth' },
    { id: 'i2', invoice_id: 'B1', product_id: 'p2', qty: 1, name: 'Bush' },
  ];
  const draws = [{ invoice_item_id: 'i1', qty: 2, unit_cost: 0 }, { invoice_item_id: 'i2', qty: 1, unit_cost: 300 }];
  const unknown = costOfSales(invoices, items, draws);
  assert.equal(unknown.complete, false);
  assert.equal(unknown.linesWithoutCost, 1);
  assert.deepEqual(unknown.partsWithoutCost, ['Loader tooth']);
  const estimated = costOfSales(invoices, items, draws, (id) => (id === 'p1' ? 250 : 0));
  assert.equal(estimated.complete, true);
  assert.equal(estimated.cost, 800, '2 × ₹250 today + ₹300 from its batch');
  assert.equal(estimated.estimatedLines, 1);
});

test('Profit by Part: a ₹0 batch is unknown cost, or today\'s cost price marked as an estimate', () => {
  const source = {
    invoices: [{ id: 'B1', date: '2026-12-09', customer: 'RKCPL', total: 1180, discount_amount: 0, gst_amount: 180, gst_mode: 'exclusive' }],
    items: [{ id: 'i1', invoice_id: 'B1', product_id: 'p1', part_number: 'X1', name: 'Loader tooth', qty: 2, line_total: 1000, discount_amount: 0, discount_percent: 0 }],
    returnItems: [],
    consumptions: [{ invoice_item_id: 'i1', layer_id: 'l1', qty: 2, unit_cost: 0 }],
    batchSuppliers: {},
  };
  const noCost = profitLines({ ...source, parts: [{ id: 'p1', name: 'Loader tooth', cost_price: 0 }] });
  assert.equal(noCost[0].cost, null);
  assert.equal(profitTotals(noCost).uncostedLines, 1);
  const withCost = profitLines({ ...source, parts: [{ id: 'p1', name: 'Loader tooth', cost_price: 300 }] });
  assert.equal(withCost[0].cost, 600);
  assert.equal(withCost[0].estimated, true);
  assert.equal(profitTotals(withCost).estimatedLines, 1);
  assert.equal(profitTotals(withCost).profit, 400);
});

test('the GST summary splits B2B from B2C and adds up taxable value and tax by HSN', () => {
  const company = { name: 'Jai Durga Enterprises', gstin: '04AGOPA6394H1ZA' };
  const b2b = buildTallyInvoice({
    invoice: { id: 'B1', date: '2026-12-09', customer: 'RKCPL', total: 1770, paid: 0, gst_percent: 18, gst_amount: 270, gst_mode: 'exclusive' },
    items: [
      { name: 'Bush', qty: 2, unit_price: 500, line_total: 1000, hsn: '8431' },
      { name: 'Seal kit', qty: 1, unit_price: 500, line_total: 500, hsn: '4016' },
    ],
    company, customer: { gstin: '03ZZZZZ9999Z1Z9' },
  });
  const b2c = buildTallyInvoice({
    invoice: { id: 'B2', date: '2026-12-09', customer: 'Walk-in', total: 1180, paid: 0, gst_percent: 18, gst_amount: 180, gst_mode: 'exclusive' },
    items: [{ name: 'Pin', qty: 1, unit_price: 600, line_total: 600, hsn: '8431' }, { name: 'Odd part', qty: 1, unit_price: 400, line_total: 400, hsn: '' }],
    company, customer: null,
  });
  const summary = gstSummary([b2b, b2c]);
  assert.deepEqual(summary.b2b, { bills: 1, taxable: 1500, tax: 270 });
  assert.deepEqual(summary.b2c, { bills: 1, taxable: 1000, tax: 180 });
  const bush = summary.hsn.find((row) => row.hsn === '8431')!;
  assert.deepEqual([bush.qty, bush.taxable, bush.igst, bush.cgst, bush.stateTax], [3, 1600, 180, 54, 54]);
  assert.equal(summary.hsn[summary.hsn.length - 1].hsn, NO_HSN);
  assert.equal(summary.withoutHsn, 400);
});
