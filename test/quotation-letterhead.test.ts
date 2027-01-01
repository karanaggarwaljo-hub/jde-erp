/**
 * Quotations on the shop's letterhead (lib/letterhead.ts, components/sales/QuotationSheet.tsx),
 * January 2027: the owner sent the paper letterhead and asked for every quotation to be on it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlainLetterhead } from '../components/sales/Letterhead';
import QuotationSheet from '../components/sales/QuotationSheet';
import type { QuotationDetail } from '../lib/client-quotations';
import { addressOnOneLine, letterheadPhone, letterheadText } from '../lib/letterhead';

const COMPANY = { name: 'Jai Durga Enterprises', gstin: '04abcde1234f1z5', address: 'SCF 1, \nTEST MARKET,\nCHANDIGARH. ', contact_phone: '+91 98765 00000', second_phone: '098765 00001', deals_in: 'Deals in : Test parts' };
const quote = (extra: Partial<QuotationDetail> = {}): QuotationDetail => ({
  id: 'QT-9', company_id: 'c1', customer_id: 'cu1', customer: 'Himachal Builders', date: '2026-12-18', validity: '2027-01-17',
  subtotal: 1000, discount_percent: 0, discount_amount: 0, gst_percent: 18, gst_amount: 180, gst_mode: 'exclusive', status: 'final', total: 1180,
  items: [{ product_id: 'p1', part_number: 'T-1', name: 'Test pin', qty: 2, unit_price: 500, line_total: 1000, discount_percent: 0, discount_amount: 0 }], ...extra,
} as QuotationDetail);
const html = (q: QuotationDetail, company: object = COMPANY) => renderToStaticMarkup(createElement(QuotationSheet, { quotation: q, company, customer: { address: 'Solan', gstin: '' } }));

test('the address is one clean line, and mobiles are ten digits', () => {
  assert.equal(addressOnOneLine('SCF 1, \nTEST MARKET,\nCHANDIGARH. '), 'SCF 1, TEST MARKET, CHANDIGARH');
  assert.equal(addressOnOneLine('SCF 1, Test Market,\nChandigarh - 160101'), 'SCF 1, Test Market, Chandigarh - 160101');
  assert.equal(addressOnOneLine(null), '');
  assert.equal(letterheadPhone('+91 98765 43210'), '9876543210');
  assert.equal(letterheadPhone('0172 123456'), '0172 123456');
});

test('the letterhead comes from the company’s own details', () => {
  assert.deepEqual(letterheadText(COMPANY), { name: 'M/s Jai Durga Enterprises', drawnName: true, gstin: '04ABCDE1234F1Z5', phone: '9876500000', secondPhone: '9876500001', dealsIn: 'Test parts', address: 'SCF 1, TEST MARKET, CHANDIGARH' });
  assert.equal(letterheadText({ name: 'Other Traders' }).drawnName, false);
  assert.equal(letterheadText(null).name, '');
});

test('a quotation prints on the letterhead with its number, date and totals', () => {
  const page = html(quote());
  for (const piece of ['aria-label="M/s Jai Durga Enterprises"', 'GSTIN : 04ABCDE1234F1Z5', 'M : 9876500001', 'Deals in : Test parts', 'SCF 1, TEST MARKET, CHANDIGARH', 'Ref. No. <b>QT-9</b>', 'Date <b>18-Dec-2026</b>', '17-Jan-2027', 'Himachal Builders', '₹1,180.00', 'GST 18%']) {
    assert.ok(page.includes(piece), piece);
  }
  assert.doesNotMatch(page, /stock|converted|DRAFT|CANCELLED/i);
});

test('only a draft or a cancelled quotation says so', () => {
  assert.match(html(quote({ status: 'draft' })), /DRAFT — NOT YET CONFIRMED/);
  assert.match(html(quote({ status: 'cancelled' })), /CANCELLED/);
  assert.doesNotMatch(html(quote({ status: 'converted' })), /onverted/);
});

test('GST already inside the rates is taken out of the taxable value', () => {
  const page = html(quote({ gst_mode: 'inclusive', subtotal: 1180, total: 1180, gst_amount: 180 }));
  assert.match(page, /Taxable value<\/td><td class="r">1,000\.00/);
  assert.match(page, /included in the rates/);
});

test('another company gets its own name, never Jai Durga’s lettering, and no blank lines', () => {
  const page = html(quote(), { name: 'Other Traders' });
  assert.match(page, /M\/s <\/span>Other Traders/);
  assert.doesNotMatch(page, /Jai Durga|lh-deals"|lh-address"|GSTIN : |M : /);
});

test('the plain letterhead has the shop’s details and two empty lines, and is not a quotation', () => {
  const page = renderToStaticMarkup(createElement(PlainLetterhead, { company: COMPANY })).replace(/<style>[\s\S]*?<\/style>/, '');
  assert.match(page, /GSTIN : 04ABCDE1234F1Z5/);
  assert.match(page, /SCF 1, TEST MARKET, CHANDIGARH/);
  assert.match(page, /Ref\. No\. <b><\/b>/);
  assert.match(page, /Date <b><\/b>/);
  assert.doesNotMatch(page, /quotation|total|<table/i);
});
