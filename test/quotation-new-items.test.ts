/**
 * Quotations for items not in Stock, and with no customer name (the owner, January 2027: "if I have
 * not added the product there should be option to add items there and make the customer name optional").
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PartPicker from '../components/PartPicker';
import QuickAddPart from '../components/sales/QuickAddPart';
import QuotationSheet from '../components/sales/QuotationSheet';
import type { QuotationDetail } from '../lib/client-quotations';
import { checkOneOffItem, emptyQuickPart, oneOffFromTyped } from '../lib/quick-part';
import { addOneOffLine } from '../lib/sale-entry';
import { namedCustomer, WALK_IN_CUSTOMER } from '../lib/sales-types';
import { savedLineLabel } from '../lib/trade-history';

const quote = (extra: Partial<QuotationDetail> = {}): QuotationDetail => ({
  id: 'QT-9', company_id: 'c1', customer_id: null, customer: WALK_IN_CUSTOMER, date: '2027-01-01', validity: '2027-01-31',
  subtotal: 1000, discount_percent: 0, discount_amount: 0, gst_percent: 18, gst_amount: 180, gst_mode: 'exclusive', status: 'final', total: 1180,
  items: [{ product_id: null, part_number: '', name: 'Cabin glass', qty: 1, unit_price: 1000, line_total: 1000 }], ...extra,
});
const sheet = (q: QuotationDetail) => renderToStaticMarkup(createElement(QuotationSheet, { quotation: q, company: { name: 'Other Traders' } }));

test('a quotation with no customer prints without "To," or "Walk-in Customer"', () => {
  const page = sheet(quote());
  assert.doesNotMatch(page, /To,|Walk-in/);
  assert.match(page, /Cabin glass/);
  assert.match(page, /Valid until/);
  assert.match(sheet(quote({ customer_id: 'cu1', customer: 'Himachal Builders' })), /To,.*Himachal Builders/);
});

test('the walk-in label is not a customer name', () => {
  assert.equal(namedCustomer(WALK_IN_CUSTOMER), '');
  assert.equal(namedCustomer(null), '');
  assert.equal(namedCustomer(' Himachal Builders '), 'Himachal Builders');
});

test('an item for the quotation only needs just a name and a price', () => {
  const form = { ...emptyQuickPart('32/925694 fuel  filter', '0'), stock: '', hsn: 'junk' };
  assert.deepEqual(checkOneOffItem(form), { ok: false, error: 'Type the price.' });
  assert.deepEqual(checkOneOffItem({ ...form, salePrice: '₹1,250' }), { ok: true, item: { partNumber: '32/925694', name: 'fuel filter', price: 1250 } });
  assert.equal(checkOneOffItem({ ...form, name: ' ', salePrice: '5' }).ok, false);
});

test('what was typed becomes the item, and a number alone is its name', () => {
  assert.deepEqual(oneOffFromTyped('cabin glass'), { partNumber: '', name: 'cabin glass', price: 0 });
  assert.deepEqual(oneOffFromTyped('32/925694 fuel filter'), { partNumber: '32/925694', name: 'fuel filter', price: 0 });
  assert.deepEqual(oneOffFromTyped('32/925694'), { partNumber: '', name: '32/925694', price: 0 });
});

test('the line keeps its part number apart from its name', () => {
  const { lines } = addOneOffLine([], { partNumber: '32/925694', name: 'fuel filter', price: 1250 });
  assert.deepEqual(lines, [{ part: '32/925694 - fuel filter', qty: 1, price: 1250, discount: 0, custom: true, oneOff: { partNumber: '32/925694', name: 'fuel filter' } }]);
  assert.equal(addOneOffLine(lines, { partNumber: '', name: 'cabin glass', price: 0 }).lines[1].oneOff, undefined);
});

test('a one-off line opened again is its name, with no stray dash', () => {
  assert.equal(savedLineLabel({ product_id: null, part_number: '', name: 'Cabin glass' }, new Map()), 'Cabin glass');
  assert.equal(savedLineLabel({ product_id: null, part_number: 'T-1', name: 'Pin' }, new Map()), 'T-1 - Pin');
});

test('on a quotation the new-item window offers both ways, and starts at none on the shelf', () => {
  const props = { typed: 'cabin glass', existing: [], categories: [], known: [], onSave: async () => {}, onClose: () => {} };
  const onQuote = renderToStaticMarkup(createElement(QuickAddPart, { ...props, paper: 'quotation', onOneOff: () => {} }));
  assert.match(onQuote, /Only on this quotation/);
  assert.match(onQuote, /Add to Stock &amp; quotation/);
  assert.match(onQuote, /-stock"[^>]*value="0"/);
  const onBill = renderToStaticMarkup(createElement(QuickAddPart, props));
  assert.doesNotMatch(onBill, /quotation/i);
  assert.match(onBill, /Add to Stock &amp; bill/);
  assert.match(onBill, /-stock"[^>]*value="1"/);
  assert.ok(renderToStaticMarkup(createElement(PartPicker, { parts: [], onPick: () => {} })));
});

test('the database takes a blank product and a blank customer, and never makes a bill without one', () => {
  const sql = readFileSync('scripts/quotation-items-not-in-stock.sql', 'utf8');
  assert.match(sql, /alter column product_id drop not null/);
  assert.match(sql, /if coalesce\(v_quote\.customer_id,''\) = '' then raise exception/);
  assert.match(sql, /qi\.product_id is not null and p\.id is null/);
});
