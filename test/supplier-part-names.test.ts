import assert from 'node:assert/strict';
import test from 'node:test';
import { matchImportedLine, rememberedNamesFor, supplierNameKey, type MatchableProduct } from '../lib/import-matching';
import type { ImportedLine } from '../lib/client-import';

const part = (id: string, part_number: string, name: string): MatchableProduct => ({ id, part_number, name, other_numbers: [], oem_number: '', hsn_code: '', brand: '', cost_price: 0, current_stock: 1 });
const products = [part('p1', '808/00364', 'Boom bush 364'), part('p2', '1450/0002', 'Bucket pin')];
const line = (description: string, extra: Partial<ImportedLine> = {}) => ({ description, quantity: 1, unit_price: 100, ...extra }) as ImportedLine;

/** The owner: a supplier names the same item differently, so a line that matches nothing should be
 *  linkable by hand, and remembered for that supplier's next bill (December 2026). */
test('a supplier\'s own wording, linked once by hand, matches their next bill by itself', () => {
  assert.equal(matchImportedLine(line('GN-50 SPCL 60X45'), products).kind, 'none');
  const rows = [
    { supplier: 'Sharma Spares', name_key: supplierNameKey('GN-50  spcl 60x45'), product_id: 'p1' },
    { supplier: 'Other Traders', name_key: supplierNameKey('Spl item ZZ9'), product_id: 'p2' },
  ];
  const sharma = rememberedNamesFor(rows, ' sharma  spares ');
  const match = matchImportedLine(line('GN-50 SPCL 60X45'), products, sharma);
  assert.equal(match.kind, 'exact');
  if (match.kind === 'exact') {
    assert.equal(match.product.id, 'p1');
    assert.ok(match.reason.includes('linked'));
  }
  // Another supplier's wording does not carry over.
  assert.equal(matchImportedLine(line('Spl item ZZ9'), products, sharma).kind, 'none');
  // A part number on the bill still comes first.
  const byNumber = matchImportedLine(line('GN-50 SPCL 60X45', { part_number: '1450/0002' }), products, sharma);
  assert.equal(byNumber.kind === 'exact' && byNumber.product.id, 'p2');
  // A remembered part that no longer exists is ignored.
  const gone = rememberedNamesFor([{ supplier: 'Sharma Spares', name_key: supplierNameKey('Old thing'), product_id: 'deleted' }], 'Sharma Spares');
  assert.equal(matchImportedLine(line('Old thing'), products, gone).kind, 'none');
});
