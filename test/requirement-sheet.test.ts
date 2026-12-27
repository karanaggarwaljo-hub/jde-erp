import assert from 'node:assert/strict';
import test from 'node:test';
import { addLine, addSuggestions, cleanQty, commonSupplier, readSavedSheet, sheetSuppliers, startingSheet, sheetText, suggestedLines, tickedLines, type SheetLine } from '../lib/requirement-sheet';
import type { PartPlan } from '../lib/stock-planning';

const line = (partId: string, qty = 1, supplier = ''): SheetLine => ({ partId, partNumber: `PN-${partId}`, name: `part ${partId}`, qty, supplier });

/** The owner found the reorder screen too complicated; planning is now one list to add to and change. */
test('adding a part already on the sheet adds to its quantity instead of listing it twice', () => {
  const sheet = addLine([line('a', 2)], line('a', 3, 'Sharma'));
  assert.equal(sheet.length, 1);
  assert.equal(sheet[0].qty, 5);
  assert.equal(sheet[0].supplier, 'Sharma');
  assert.equal(addLine(sheet, line('b')).length, 2);
});

test('suggestions fill in only what is not on the sheet, and keep the quantities the owner set', () => {
  const sheet = addSuggestions([line('a', 9)], [line('a', 2), line('b', 4)]);
  assert.deepEqual(sheet.map((l) => [l.partId, l.qty]), [['a', 9], ['b', 4]]);
});

test('a suggested line orders at least one, from the supplier it was last bought from', () => {
  const plan = { partId: 'x', partNumber: '911', name: 'pin', suggestQty: 0, lastSupplier: null } as unknown as PartPlan;
  assert.deepEqual(suggestedLines([plan]), [{ partId: 'x', partNumber: '911', name: 'pin', qty: 1, supplier: '' }]);
});

test('quantities are whole pieces, at least one', () => {
  assert.equal(cleanQty(0), 1);
  assert.equal(cleanQty(-4), 1);
  assert.equal(cleanQty('3.6'), 4);
  assert.equal(cleanQty('abc'), 1);
});

test('the sheet as a message: heading, numbered lines with part numbers, and a total', () => {
  const text = sheetText({ company: 'Jai Durga Enterprises', date: '22-Oct-2026', supplier: 'Sharma', lines: [line('a', 2), { ...line('b', 3), partNumber: '' }] });
  assert.equal(text, '*Requirement - Jai Durga Enterprises*\n22-Oct-2026\nFor: Sharma\n\n1. PN-a - part a - 2 pcs\n2. part b - 3 pcs\n\nTotal: 2 items, 5 pcs');
});

test('suppliers are listed by name with "no supplier" last; a bad saved sheet reads as none', () => {
  assert.deepEqual(sheetSuppliers([line('a', 1, 'Zed'), line('b'), line('c', 1, 'Amar'), line('d', 1, 'Zed')]), ['Amar', 'Zed', '']);
  assert.equal(readSavedSheet('not json'), null);
  assert.equal(readSavedSheet('{"a":1}'), null);
  assert.deepEqual(readSavedSheet(JSON.stringify([line('a', 0), { junk: true }])), [line('a', 1)]);
});

/** The owner: in What to Order he could not choose which items to order and which not (December 2026). */
test('unticked parts stay on the sheet but are left out of the order', () => {
  const sheet: SheetLine[] = [
    { partId: 'a', partNumber: 'A1', name: 'Bush', qty: 2, supplier: 'Sharma Spares' },
    { partId: 'b', partNumber: 'B1', name: 'Pin', qty: 1, supplier: 'Sharma Spares', skip: true },
    { partId: 'c', partNumber: 'C1', name: 'Seal kit', qty: 3, supplier: 'Gupta Hydraulics' },
  ];
  assert.deepEqual(tickedLines(sheet).map((line) => line.partId), ['a', 'c']);
  assert.equal(commonSupplier(tickedLines(sheet)), '', 'two suppliers: one has to be chosen');
  assert.equal(commonSupplier(sheet.filter((line) => line.partId !== 'c')), 'Sharma Spares');
  const saved = readSavedSheet(JSON.stringify(sheet));
  assert.equal(saved?.[1].skip, true, 'an unticked part stays unticked after leaving the page');
  assert.equal(saved?.[0].skip, undefined);
});

/** "I want this to be empty, what I want to add should be there" (December 2026). */
test('the sheet starts empty, and keeps what the owner put on it', () => {
  assert.deepEqual(startingSheet(null, null), [], 'nothing kept: empty, not filled with what is running low');
  const kept = [line('a', 2), line('b', 1)];
  assert.deepEqual(startingSheet(JSON.stringify(kept), null), kept);
  assert.deepEqual(startingSheet(JSON.stringify([]), JSON.stringify(kept)), [], 'an emptied sheet stays empty');
});

test('a sheet kept before it started empty is carried over with only its ticked parts', () => {
  const older = [line('shim', 5), { ...line('bolt', 3), skip: true }, { ...line('washer', 3), skip: true }, line('filter', 2)];
  assert.deepEqual(startingSheet(null, JSON.stringify(older)).map((each) => each.partId), ['shim', 'filter']);
  assert.deepEqual(startingSheet(null, 'not json'), []);
});
