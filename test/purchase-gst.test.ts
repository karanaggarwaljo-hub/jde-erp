import assert from 'node:assert/strict';
import test from 'node:test';
import {
  billGstTotals, billTotalCheck, cleanGstPercent, costWithGst, lineGst, lineGstPercent, purchaseGstRate, scannedBillGst, withGstCosts,
} from '../lib/purchase-gst';

/** The owner: "when I scan a bill it does not add the GST in the price of the items" (December 2026).
 *  They chose for a part's cost to include the GST paid: ₹1,200 + 18% is a cost of ₹1,416. */

const before18 = { percent: 18, pricesInclude: false };
const inclusive18 = { percent: 18, pricesInclude: true };

test('a rate before GST becomes a cost with the GST added', () => {
  assert.equal(costWithGst({ quantity: 5, unit_price: 1200 }, before18), 1416);
  assert.equal(costWithGst({ quantity: 50, unit_price: 80 }, before18), 94.4);
  assert.equal(costWithGst({ quantity: 1, unit_price: 1000, gst_percent: 28 }, before18), 1280, 'a line with its own rate');
  assert.equal(costWithGst({ quantity: 1, unit_price: 1000 }, { percent: 0, pricesInclude: false }), 1000, 'no GST');
});

test('a rate that already includes GST is kept as printed', () => {
  assert.equal(costWithGst({ quantity: 1, unit_price: 1416 }, inclusive18), 1416);
  assert.equal(lineGst({ quantity: 1, unit_price: 1416 }, inclusive18), 216);
});

test('the bill total is the items plus their GST, and skipped items are left out', () => {
  const lines = [
    { quantity: 5, unit_price: 1200 },
    { quantity: 50, unit_price: 80 },
    { quantity: 4, unit_price: 576.27 },
    { quantity: 9, unit_price: 999, skip: true },
  ];
  const totals = billGstTotals(lines, before18);
  // Each unit's cost with GST is rounded to the paisa (₹576.27 → ₹680.00), as it goes into stock,
  // so the total is the sum of what is stocked.
  assert.equal(totals.total, 14520);
  assert.equal(totals.gst, 2214.91);
  assert.equal(totals.beforeGst, 12305.09);
  assert.equal(Math.round((totals.beforeGst + totals.gst) * 100) / 100, totals.total);
  const inclusive = billGstTotals([{ quantity: 2, unit_price: 1180 }], inclusive18);
  assert.deepEqual(inclusive, { beforeGst: 2000, gst: 360, total: 2360 });
});

test('each line goes into stock at its cost with GST', () => {
  const costed = withGstCosts([{ quantity: 5, unit_price: 1200, description: 'Bush set' }], before18);
  assert.deepEqual(costed, [{ quantity: 5, unit_price: 1416, description: 'Bush set' }]);
});

test('the purchase is recorded at one rate, or none when its lines differ', () => {
  assert.equal(purchaseGstRate([{ quantity: 1, unit_price: 1 }, { quantity: 1, unit_price: 2 }], before18), 18);
  assert.equal(purchaseGstRate([{ quantity: 1, unit_price: 1 }, { quantity: 1, unit_price: 2, gst_percent: 28 }], before18), null);
  assert.equal(purchaseGstRate([{ quantity: 1, unit_price: 1, gst_percent: 28, skip: true }, { quantity: 1, unit_price: 2 }], before18), 18, 'a skipped line does not count');
});

test('what the scan read decides the GST, with a sensible default when it read nothing', () => {
  assert.deepEqual(scannedBillGst({ bill_gst_percent: 18, prices_include_gst: false }), before18);
  assert.deepEqual(scannedBillGst({ bill_gst_percent: '28%', prices_include_gst: true }), { percent: 28, pricesInclude: true });
  assert.deepEqual(scannedBillGst({ bill_gst_percent: null, items: [{ gst_percent: 12 }, { gst_percent: 12 }] }), { percent: 12, pricesInclude: false }, 'one rate on every line');
  assert.deepEqual(scannedBillGst({ supplier_gstin: '04AAUPG7442A1ZT' }), before18, 'a GST-registered supplier: 18% on top');
  assert.deepEqual(scannedBillGst({ supplier_gstin: null }), { percent: 0, pricesInclude: false }, 'no GSTIN: no GST');
  assert.equal(lineGstPercent({ quantity: 1, unit_price: 1, gst_percent: null }, before18), 18);
});

test('a GST rate read off a bill is cleaned', () => {
  assert.equal(cleanGstPercent('18%'), 18);
  assert.equal(cleanGstPercent(9), 9);
  assert.equal(cleanGstPercent(''), null);
  assert.equal(cleanGstPercent(null), null);
  assert.equal(cleanGstPercent(118), null, 'not a rate');
  assert.equal(cleanGstPercent(-5), null);
});

test('the total is checked against the bill, allowing for round-off', () => {
  assert.equal(billTotalCheck(14520, null), null);
  assert.deepEqual(billTotalCheck(14519.4, 14520), { matches: true, difference: 0.6 });
  assert.deepEqual(billTotalCheck(12305.09, 14520), { matches: false, difference: 2214.91 }, 'GST missing');
  assert.deepEqual(billTotalCheck(14800, 14520), { matches: false, difference: -280 });
});
