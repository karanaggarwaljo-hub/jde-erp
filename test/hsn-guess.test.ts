import assert from 'node:assert/strict';
import test from 'node:test';
import { guessHsn, hsnToSave } from '../lib/hsn-guess';
import { checkQuickPart, emptyQuickPart } from '../lib/quick-part';

/** The owner asked for new parts' HSN codes to be filled in automatically (December 2026). */

const shop = [
  { name: 'Fuel filter', category: 'Filters', hsn_code: '8421' },
  { name: 'Hydraulic filter', category: 'Filters', hsn_code: '8421' },
  { name: 'Engine oil 15l', category: 'Lubricants & Fluids', hsn_code: '271019' },
  { name: 'Gear oil 5l', category: 'Lubricants & Fluids', hsn_code: '271019' },
  { name: 'Axle oil 20l', category: 'Lubricants & Fluids', hsn_code: '271019' },
  { name: 'Boom bush', category: 'Pins & Bushes', hsn_code: '8431' },
  { name: 'Bucket pin', category: 'Pins & Bushes', hsn_code: '8431' },
  { name: 'Loader pin', category: 'Pins & Bushes', hsn_code: '8431' },
  { name: 'Boom tube 3dx (2018)', category: 'Hydraulic', hsn_code: '8412' },
  { name: 'Dipper rod 3dx', category: 'jack', hsn_code: '8412' },
  { name: 'Bucket rod 3dx', category: 'jack', hsn_code: '8412' },
  { name: 'Slew rod', category: 'jack', hsn_code: '8412' },
  { name: 'Rear hub bearing', category: 'Bearings', hsn_code: '8482' },
  { name: 'Head light', category: 'Electrical', hsn_code: '8512' },
  { name: 'Work light', category: 'Electrical', hsn_code: '8512' },
  { name: 'Ignition switch', category: 'Electrical', hsn_code: '8536' },
  { name: 'KPC kit', category: 'Pins & Bushes', hsn_code: '' },
];
const code = (name: string, category = '') => guessHsn({ name, category }, shop).code;

test('the same part under the same name takes its code', () => {
  assert.deepEqual(guessHsn({ name: 'fuel FILTER ', category: '' }, shop), { code: '8421', why: 'same as fuel FILTER already in Stock' });
});

test('a word in the name settles the code', () => {
  assert.equal(code('Transmission filter'), '8421');
  assert.equal(code('Oil filter'), '8421', 'an oil filter is a filter, not oil');
  assert.equal(code('Oil seal 45x62'), '4016', 'an oil seal is a seal');
  assert.equal(code('Pinion bearing 6007'), '8482');
  assert.equal(code('Gasket cylinder head'), '8484');
  assert.equal(code('Hydraulic pump 54cc'), '8413');
  assert.equal(code('Brake oil 5l'), '3819');
  assert.equal(code('Break OIL 5L'), '3819', 'spelled as it is often typed');
  assert.equal(code('Coolant 3l'), '3820');
  assert.equal(code('Grease gun 1kg'), '8424');
  assert.equal(code('Oil cooler'), '8431', 'an oil cooler is a machine part, not oil');
  assert.equal(code('Wheel nut'), '7318');
  assert.equal(code('Light switch'), '8536', 'a light switch is a switch');
  assert.equal(code('9 blade fan'), '8414', 'a fan, whatever its blades');
  assert.equal(code('jcb Altinator'), '8511');
  assert.equal(code('Rear tyre'), '4011');
  assert.equal(code('Hydra pipe'), '4009');
  assert.equal(code('Spider kit (cross)'), '8483');
  assert.equal(code('Gear lever kit'), '8431', 'a gear lever is a lever');
});

test('the shop’s own longer code under a heading is used', () => {
  assert.equal(code('Servo hydraulic oil 26l'), '271019', 'the shop codes oils as 271019');
  assert.equal(code('Hydraulic oil 26l', 'Lubricants & Fluids'), '271019');
});

test('parts named like others are coded like them, unless the name says what it is', () => {
  assert.equal(code('Boom Tube (2006)', 'Boom'), '8412', 'like the other boom tube');
  assert.equal(code('Rear hub seal'), '4016', 'a seal, though the other rear hub part is a bearing');
});

test('the category decides between the things a name mentions', () => {
  assert.equal(code('Bush - Steering Ram Bush', 'Pins & Bushes'), '8431', 'a bush, not a ram');
  assert.equal(code('Boom piston eco', 'jack'), '8412', 'a jack part, not an engine piston');
  assert.equal(code('Coolant 1l', 'Lubricants & Fluids'), '3820', 'one plain word still wins over the category');
});

test('with no word to go on, the category, then the usual machine-parts code', () => {
  assert.equal(code('Stb tikki set', 'Electrical'), '8512');
  assert.deepEqual(guessHsn({ name: 'Jali', category: '' }, shop), { code: '8431', why: 'usual code for JCB machine parts' });
  assert.equal(guessHsn({ name: '', category: '' }, []).code, '8431', 'never blank, even for an empty shop');
});

test('a typed code is kept as typed; only a blank box is filled', () => {
  assert.equal(hsnToSave('8431.49.90', { name: 'Fuel filter' }, shop), '8431.49.90');
  assert.equal(hsnToSave('  ', { name: 'Fuel filter' }, shop), '8421');
  assert.equal(hsnToSave(null, { name: 'Fuel filter' }, shop), '8421');
});

test('a part added from a bill with no HSN gets one', () => {
  const checked = checkQuickPart({ ...emptyQuickPart('GN-U107 spider kit'), salePrice: '1250' }, [], shop);
  assert.ok(checked.ok);
  assert.equal(checked.input.product.hsn_code, '8483');
  const typed = checkQuickPart({ ...emptyQuickPart('Spider kit'), salePrice: '1250', hsn: '8708' }, [], shop);
  assert.ok(typed.ok);
  assert.equal(typed.input.product.hsn_code, '8708', 'what was typed wins');
});
