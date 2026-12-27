/**
 * Naming a part a supplier's bill prints only as a code (lib/supplier-code-name.ts), December 2026:
 * KRISHNA HYDRAULICS' NOK seal kits were saved with the code as their name.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { jcbNumberIn, looksLikeCodeOnly, nameFromSupplierCode } from '../lib/supplier-code-name';

const ref = (part_number: string, description: string) => ({ part_number, description });

test('a code-only item is told from ordinary words', () => {
  assert.equal(looksLikeCodeOnly('JCB-3DX-2021-22-STAB-400/03292-045-065-PR'), true);
  assert.equal(looksLikeCodeOnly('JCB-3DX-EXTRA-LIFT-336/F1985-PR'), true);
  assert.equal(looksLikeCodeOnly('Boom Seal Kit'), false);
  assert.equal(looksLikeCodeOnly('JCB. PIN 12400 SPL 15"'), false);
  assert.equal(looksLikeCodeOnly('332/Y6462'), false, 'a plain part number is not a code-only description');
});

test('the JCB number inside a code is found and written the JCB way', () => {
  assert.equal(jcbNumberIn('JCB-3DX-2021-22-STAB-400/03292-045-065-PR'), '400/03292');
  assert.equal(jcbNumberIn('JCB-3DX-2021-22-BKT-336F1480-060-085-PR'), '336/F1480');
  assert.equal(jcbNumberIn('JCB-3DX-EXTRA-LIFT-336/F1985-PR'), '336/F1985');
  assert.equal(jcbNumberIn('JCB-3DX-SLEW-42261-PR'), null, 'no JCB number in it');
  assert.equal(jcbNumberIn('JCB-2011-BKT-6519-PR'), null, 'a year is not a JCB number');
});

test('the four KRISHNA HYDRAULICS seal kits get the names the owner uses', () => {
  const cases: Array<[string, ReturnType<typeof ref>, string, string, string]> = [
    ['JCB-3DX-2021-22-STAB-400/03292-045-065-PR', ref('400/03292', 'Spare Seal Kit'), '400/03292', 'Stabilizer Seal Kit (3DX 2021-22)', 'JCB 3DX 2021-22'],
    ['JCB-3DX-2021-22-BKT-336F1480-060-085-PR', ref('336/F1480', 'Kit Seal'), '336/F1480', 'Bucket Seal Kit (3DX 2021-22)', 'JCB 3DX 2021-22'],
    ['JCB-3DX-2021-22-BOOM-336F1477-060-105-PR', ref('336/F1477', 'SEAL KIT Boom Ram'), '336/F1477', 'Boom Seal Kit (3DX 2021-22)', 'JCB 3DX 2021-22'],
    ['JCB-3DX-EXTRA-LIFT-336/F1985-PR', ref('336/F1985', 'SpareSealKit'), '336/F1985', 'Loader Lift Seal Kit (3DX Xtra)', 'JCB 3DX Xtra'],
  ];
  for (const [code, reference, partNumber, name, fits] of cases) {
    assert.deepEqual(nameFromSupplierCode(code, reference), { partNumber, name, fits, sealKit: true }, code);
  }
});

test('nothing is guessed without the JCB price list', () => {
  const code = 'JCB-3DX-2021-22-STAB-400/03292-045-065-PR';
  assert.equal(nameFromSupplierCode(code, null), null, 'number not in the price list');
  assert.equal(nameFromSupplierCode(code, ref('400/03293', 'Spare Seal Kit')), null, 'a different number');
  assert.equal(nameFromSupplierCode('JCB-3DX-SLEW-42261-PR', ref('422/61000', 'x')), null, 'no JCB number in the code');
  assert.equal(nameFromSupplierCode('Boom Seal Kit', ref('336/F1477', 'SEAL KIT Boom Ram')), null, 'already words');
  assert.deepEqual(nameFromSupplierCode('JCB-3CX-TILT-123/04567-PR', ref('123/04567', 'PIN, PIVOT')),
    { partNumber: '123/04567', name: 'Loader Tilt Pin, Pivot (3CX)', fits: 'JCB 3CX', sealKit: false }, 'not a seal kit: the list’s own words');
});
