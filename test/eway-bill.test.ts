import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTallyInvoice } from '../lib/tally-invoice';
import {
  EWAY_FILE_VERSION, amountOf, buildEwayBill, cleanEwayBillNo, cleanVehicleNo, ewayFileName, findPincode,
  formatEwayBillNo, isVehicleNo, siteDate, vehicleNoIn,
} from '../lib/eway-bill';

const CHANDIGARH = '04AGOPA6394H1ZA';
const PUNJAB_BUYER = '03ZZZZZ9999Z1Z9';
const company = { name: 'Jai Durga Enterprises', gstin: CHANDIGARH, address: 'Plot 12, Industrial Area Phase 1, Chandigarh 160002' };
const items = [
  { part_number: '808/00364', name: 'Boom main pin bush', qty: 4, unit_price: 5000, line_total: 20000, hsn: '8431' },
  { part_number: '581/18063', name: 'Hydraulic filter', qty: 10, unit_price: 3000, line_total: 30000, hsn: '8421 23' },
];
const base = { id: 'JDE/26-27/045', date: '2026-12-05', customer: 'Sharma Earthmovers', total: 59000, paid: 0, gst_percent: 18, gst_amount: 9000, gst_mode: 'exclusive' };
const ride = { vehicleNo: 'pb65 ab-1234', fromPin: '160002', toPin: '140301' };

test('a sale to Punjab over Rs. 50,000 makes a bulk-upload file with IGST and both PIN codes', () => {
  const doc = buildTallyInvoice({ invoice: base, items, company, customer: { address: 'SCO 5, Phase 7, Mohali 140301', gstin: PUNJAB_BUYER } });
  const result = buildEwayBill(doc, base, ride, '2026-12-09');
  assert.deepEqual(result.problems, []);
  assert.equal(result.needed, true);
  const file = result.file!;
  assert.equal(file.version, EWAY_FILE_VERSION);
  const bill = file.billLists[0];
  assert.equal(bill.docNo, 'JDE/26-27/045');
  assert.equal(bill.docDate, '05/12/2026');
  assert.equal(bill.userGstin, CHANDIGARH);
  assert.equal(bill.toGstin, PUNJAB_BUYER);
  assert.deepEqual([bill.fromStateCode, bill.toStateCode, bill.actualToStateCode], [4, 3, 3]);
  assert.deepEqual([bill.fromPincode, bill.toPincode], [160002, 140301]);
  assert.deepEqual([bill.totalValue, bill.cgstValue, bill.sgstValue, bill.igstValue, bill.totInvValue], [50000, 0, 0, 9000, 59000]);
  assert.equal(bill.vehicleNo, 'PB65AB1234');
  assert.equal(bill.transType, 1);
  assert.equal(bill.transDistance, 0);
  assert.equal(bill.mainHsnCode, 842123);
  assert.deepEqual(bill.itemList.map((item) => [item.hsnCode, item.quantity, item.taxableAmount, item.igstRate, item.cgstRate]), [[8431, 4, 20000, 18, 0], [842123, 10, 30000, 18, 0]]);
  assert.equal(bill.fromPlace, 'Chandigarh');
  assert.equal(bill.toPlace, 'Mohali');
});

test('inside Chandigarh: CGST + UTGST (sent as SGST), an unregistered buyer is URP, a bill discount comes off every line', () => {
  const invoice = { ...base, discount_percent: 10, discount_amount: 5000, gst_amount: 8100, total: 53100 };
  const doc = buildTallyInvoice({ invoice, items, company, customer: { address: 'Sector 22, Chandigarh 160022' } });
  const bill = buildEwayBill(doc, invoice, ride, '2026-12-09').file!.billLists[0];
  assert.equal(bill.toGstin, 'URP');
  assert.equal(bill.toStateCode, 4);
  assert.deepEqual([bill.totalValue, bill.cgstValue, bill.sgstValue, bill.igstValue, bill.totInvValue], [45000, 4050, 4050, 0, 53100]);
  assert.deepEqual(bill.itemList.map((item) => [item.taxableAmount, item.cgstRate, item.sgstRate]), [[18000, 9, 9], [27000, 9, 9]]);
  assert.equal(bill.itemList.reduce((sum, item) => sum + item.taxableAmount, 0), bill.totalValue);
});

test('a separate Ship To address is the "Bill To - Ship To" type with the delivery address and its PIN', () => {
  const doc = buildTallyInvoice({ invoice: base, items, company, customer: { address: 'SCO 5, Phase 7, Mohali 140301', shipping_address: 'Site office, NH-5, Kalka 133302', gstin: PUNJAB_BUYER } });
  const bill = buildEwayBill(doc, base, { ...ride, toPin: '133302' }, '2026-12-09').file!.billLists[0];
  assert.equal(bill.transType, 2);
  assert.equal(bill.toPlace, 'Kalka');
  assert.equal(bill.toPincode, 133302);
});

test('what stops the file is said in plain words: missing PIN, HSN, vehicle, an old or cancelled bill', () => {
  const noHsn = [{ ...items[0], hsn: '' }];
  const doc = buildTallyInvoice({ invoice: base, items: noHsn, company, customer: null });
  const result = buildEwayBill(doc, base, { fromPin: '160002' }, '2026-12-09');
  assert.equal(result.file, null);
  assert.ok(result.problems.some((p) => p.includes('PIN code of the delivery')));
  assert.ok(result.problems.some((p) => p.includes('HSN') && p.includes('Boom main pin bush')));
  assert.ok(result.problems.some((p) => p.includes('vehicle number')));

  const good = buildTallyInvoice({ invoice: base, items, company, customer: null });
  const old = buildEwayBill(good, { ...base, date: '2026-05-01' }, ride, '2026-12-09');
  assert.ok(old.problems.some((p) => p.includes('days old')));
  const cancelled = buildEwayBill(good, { ...base, status: 'cancelled' }, ride, '2026-12-09');
  assert.ok(cancelled.problems.some((p) => p.includes('cancelled')));
  const badVehicle = buildEwayBill(good, base, { ...ride, vehicleNo: 'tractor' }, '2026-12-09');
  assert.ok(badVehicle.problems.some((p) => p.includes('does not look like a vehicle number')));
  // A transporter's ID instead of a vehicle is enough; they add the vehicle themselves.
  assert.deepEqual(buildEwayBill(good, base, { fromPin: '160002', toPin: '160022', transporterId: '04ABCDE1234F1Z5' }, '2026-12-09').problems, []);
});

test('a bill of Rs. 50,000 or less is not flagged as needing one', () => {
  const small = { ...base, total: 29500, gst_amount: 4500 };
  const doc = buildTallyInvoice({ invoice: small, items: [items[0], { ...items[1], qty: 1, line_total: 5000, unit_price: 5000 }], company, customer: null });
  assert.equal(buildEwayBill(doc, small, ride, '2026-12-09').needed, false);
});

test('PIN codes, vehicle numbers and e-way bill numbers are read the way people type them', () => {
  assert.equal(findPincode('Plot 12, Industrial Area, Chandigarh - 160 002'), '160002');
  assert.equal(findPincode('Phone 9876543210, no pin'), '');
  assert.equal(findPincode('Sector 22'), '');
  assert.equal(cleanVehicleNo('ch 01 ab-1234'), 'CH01AB1234');
  assert.ok(isVehicleNo('CH01AB1234'));
  assert.ok(isVehicleNo('HR26DK8337'));
  assert.ok(isVehicleNo('PB65A1234'));
  assert.ok(isVehicleNo('22BH1234AA'));
  assert.ok(!isVehicleNo('1234'));
  assert.equal(vehicleNoIn('By road, PB65 AB 1234 / transporter'), 'PB65AB1234');
  assert.equal(vehicleNoIn('Courier'), '');
  assert.equal(cleanEwayBillNo('1234 5678 9012'), '123456789012');
  assert.equal(cleanEwayBillNo('12345'), '');
  assert.equal(formatEwayBillNo('123456789012'), '1234 5678 9012');
  assert.equal(siteDate('2026-01-07'), '07/01/2026');
  assert.equal(amountOf('-1,23,456.78'), -123456.78);
  assert.equal(ewayFileName('JDE/26-27/045'), 'EWB_JDE_26-27_045.json');
});
