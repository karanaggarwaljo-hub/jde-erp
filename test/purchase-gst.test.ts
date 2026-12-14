import assert from 'node:assert/strict';
import test from 'node:test';
import {
  billGstTotals, billTotalCheck, cleanDiscountPercent, cleanGstPercent, costWithGst, lineGst, lineGstPercent, purchaseGstRate, scannedBillGst, scannedLineDiscount, withGstCosts,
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
  assert.deepEqual([inclusive.beforeGst, inclusive.gst, inclusive.total], [2000, 360, 2360]);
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

/** "It does not read the bill discount, and the final amount on the bill and on the ERP were
 *  completely different" (December 2026). */
test('a line discount comes off the rate before GST is added', () => {
  const lines = [{ quantity: 2, unit_price: 7300, discount_percent: 10 }];
  assert.equal(withGstCosts(lines, before18)[0].unit_price, 7752.6, '7300 − 10% = 6570, + 18% = 7752.60');
  const totals = billGstTotals(lines, before18);
  assert.deepEqual([totals.gross, totals.lineDiscount, totals.beforeGst, totals.gst, totals.total], [14600, 1460, 13140, 2365.2, 15505.2]);
});

test('a discount on the whole bill, and freight, are shared over the lines by value', () => {
  const lines = [{ quantity: 2, unit_price: 7300 }, { quantity: 2, unit_price: 9500 }];
  const bill = { ...before18, discount: 3360, charges: 0 }; // 10% of 33,600 off the whole bill
  const costed = withGstCosts(lines, bill);
  assert.deepEqual(costed.map((line) => line.unit_price), [7752.6, 10089]);
  const totals = billGstTotals(lines, bill);
  assert.deepEqual([totals.gross, totals.billDiscount, totals.beforeGst, totals.gst, totals.total], [33600, 3360, 30240, 5443.2, 35683.2]);
  const freight = billGstTotals([{ quantity: 1, unit_price: 1000 }], { ...before18, charges: 100 });
  assert.deepEqual([freight.charges, freight.beforeGst, freight.gst, freight.total], [100, 1100, 198, 1298]);
});

test('a discount printed as an amount, not a percent, is still found', () => {
  assert.equal(scannedLineDiscount({ quantity: 2, unit_price: 7300, discount_percent: 10 }), 10);
  assert.equal(scannedLineDiscount({ quantity: 2, unit_price: 7300, discount_percent: null, line_amount: 13140 }), 10);
  assert.equal(scannedLineDiscount({ quantity: 2, unit_price: 7300, discount_percent: null, line_amount: 14600 }), null, 'amount is quantity × rate: no discount');
  assert.equal(scannedLineDiscount({ quantity: 2, unit_price: 7300, line_amount: null }), null);
  assert.equal(cleanDiscountPercent('12.5%'), 12.5);
  assert.equal(cleanDiscountPercent(0), null);
  assert.equal(cleanDiscountPercent(100), null);
});

test('the scan’s whole-bill discount and charges are kept', () => {
  assert.deepEqual(scannedBillGst({ bill_gst_percent: 18, prices_include_gst: false, bill_discount: 3360, other_charges: 250 }), { percent: 18, pricesInclude: false, discount: 3360, charges: 250 });
  assert.deepEqual(scannedBillGst({ bill_gst_percent: 18, bill_discount: null, other_charges: -5 }), before18);
});

/** "If not included on the bill there should be an option to enter it by hand, and the amount should
 *  be distributed among the items on the basis of their value" (December 2026). */
test('freight paid separately is shared by value into the parts’ cost, not into the supplier’s total', () => {
  const lines = [{ quantity: 1, unit_price: 3000 }, { quantity: 2, unit_price: 500 }, { quantity: 5, unit_price: 20, skip: true }];
  const bill = { ...before18, separateFreight: 400 };
  // Items worth 3,000 and 1,000: freight 300 and 100, so 300 on the first unit and 50 on each of the second.
  assert.deepEqual(withGstCosts(lines, bill).slice(0, 2).map((line) => line.unit_price), [3840, 640]);
  const totals = billGstTotals(lines, bill);
  assert.deepEqual([totals.total, totals.separateFreight, totals.stockTotal, totals.gst], [4720, 400, 5120, 720], 'owed to the supplier: 4,720; cost in stock: 5,120');
  assert.equal(billGstTotals(lines, before18).separateFreight, 0);
});
