import assert from 'node:assert/strict';
import test from 'node:test';
import { checkQuickPart, emptyQuickPart, quickPartFromTyped, type QuickPartForm } from '../lib/quick-part';

/** The owner asked to add a part from the bill when it is not in Stock yet (December 2026). */

test('what was typed in the search box fills the part number and the name', () => {
  assert.deepEqual(quickPartFromTyped('GN-U107 spider kit cross'), { partNumber: 'GN-U107', name: 'spider kit cross' });
  assert.deepEqual(quickPartFromTyped('32/925694'), { partNumber: '32/925694', name: '' });
  assert.deepEqual(quickPartFromTyped('8901234567890'), { partNumber: '8901234567890', name: '' }, 'a scanned barcode is a number');
  assert.deepEqual(quickPartFromTyped('fuel filter 3DX'), { partNumber: '', name: 'fuel filter 3DX' });
  assert.deepEqual(quickPartFromTyped('3DX bush'), { partNumber: '', name: '3DX bush' }, 'a model word is not a part number');
  assert.deepEqual(quickPartFromTyped('  spider   kit '), { partNumber: '', name: 'spider kit' });
  assert.deepEqual(quickPartFromTyped(''), { partNumber: '', name: '' });
});

test('a blank form starts with one on the shelf', () => {
  const form = emptyQuickPart('gn-u107 spider kit');
  assert.equal(form.partNumber, 'GN-U107');
  assert.equal(form.name, 'spider kit');
  assert.equal(form.stock, '1');
  assert.equal(form.salePrice, '');
});

const filled = (patch: Partial<QuickPartForm> = {}): QuickPartForm => ({
  ...emptyQuickPart(), name: 'Spider kit (cross)', salePrice: '1250', costPrice: '500', stock: '3', ...patch,
});

test('a filled form becomes the part and its opening batch', () => {
  const checked = checkQuickPart(filled({ partNumber: 'gn-u107', brand: ' GN ', hsn: '8431.49', category: 'Transmission' }));
  assert.ok(checked.ok);
  assert.equal(checked.input.openingQty, 3);
  assert.equal(checked.input.openingCost, 500);
  assert.equal(checked.input.product.part_number, 'GN-U107');
  assert.equal(checked.input.product.name, 'Spider kit (cross)');
  assert.equal(checked.input.product.brand, 'GN');
  assert.equal(checked.input.product.sale_price, 1250);
  assert.equal(checked.input.product.cost_price, 500);
  assert.equal(checked.input.product.hsn_code, '843149');
  assert.equal(checked.input.product.category, 'Transmission');
});

test('a blank part number is left for the database to give', () => {
  const checked = checkQuickPart(filled());
  assert.ok(checked.ok);
  assert.equal(checked.input.product.part_number, '');
});

test('the cost can be left blank, and prices may carry ₹ and commas', () => {
  const checked = checkQuickPart(filled({ costPrice: '', salePrice: '₹1,250' }));
  assert.ok(checked.ok);
  assert.equal(checked.input.product.cost_price, 0);
  assert.equal(checked.input.openingCost, 0);
  assert.equal(checked.input.product.sale_price, 1250);
});

test('nothing on the shelf is allowed: the bill then warns it goes below zero', () => {
  const checked = checkQuickPart(filled({ stock: '0' }));
  assert.ok(checked.ok);
  assert.equal(checked.input.openingQty, 0);
});

test('what is missing or wrong is said in plain words', () => {
  const error = (patch: Partial<QuickPartForm>) => {
    const checked = checkQuickPart(filled(patch));
    return checked.ok ? '' : checked.error;
  };
  assert.match(error({ name: '  ' }), /name/);
  assert.match(error({ salePrice: '' }), /selling/);
  assert.match(error({ salePrice: '0' }), /selling/);
  assert.match(error({ salePrice: 'abc' }), /selling/);
  assert.match(error({ costPrice: '-5' }), /Cost price/);
  assert.match(error({ stock: '' }), /how many/);
  assert.match(error({ stock: '-1' }), /how many/);
  assert.match(error({ stock: '1.234' }), /decimals/);
  assert.match(error({ hsn: '12' }), /HSN/);
  assert.match(error({ hsn: '04AAUPG7442A1ZT' }), /HSN/);
});

test('a part already in Stock is named instead of added twice', () => {
  const existing = [
    { partNumber: 'GN-U107', name: 'Spider kit', brand: 'GN' },
    { partNumber: 'SP-12', name: 'Brake oil', brand: '' },
  ];
  const error = (patch: Partial<QuickPartForm>) => {
    const checked = checkQuickPart(filled(patch), existing);
    return checked.ok ? '' : checked.error;
  };
  assert.match(error({ partNumber: 'gn-u107', brand: 'gn' }), /GN-U107 is already in Stock as Spider kit \(GN\)/);
  assert.match(error({ partNumber: 'GN-U107', name: 'spider kit', brand: 'Other' }), /already in Stock/, 'same number and name, only the brand differs');
  assert.equal(error({ partNumber: 'GN-U107', name: 'Universal joint', brand: 'Sparex' }), '', 'another brand under the same number is allowed');
  assert.match(error({ partNumber: '', name: 'brake oil' }), /already in Stock as SP-12 - Brake oil/);
  assert.equal(error({ partNumber: '', name: 'Brake oil', brand: 'Castrol' }), '', 'the same name in another brand is allowed');
});
