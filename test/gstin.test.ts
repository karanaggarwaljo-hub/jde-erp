/** Checking a party's GST number (lib/gstin.ts). The good numbers below are real GSTINs already on
 *  this shop's bills and suppliers; the bad ones are those with one character changed. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkGstin, cleanGstin, gstinCheckCharacter } from '../lib/gstin';

test('a real GSTIN passes, with its state and PAN', () => {
  for (const gstin of ['04AGOPA6394H1ZA', '03AAGCR4421H1ZQ', '04AOMPG7285H1ZP', '06AALPJ5506D1Z0', '27AAPFU0939F1ZV']) {
    assert.equal(checkGstin(gstin).status, 'ok', gstin);
  }
  const rkcpl = checkGstin(' 03aagcr4421h1zq ');
  assert.deepEqual(rkcpl, { status: 'ok', gstin: '03AAGCR4421H1ZQ', stateCode: '03', stateName: 'Punjab', pan: 'AAGCR4421H' });
  assert.equal(gstinCheckCharacter('04AGOPA6394H1Z'), 'A');
});

test('one mistyped or swapped character fails the check', () => {
  assert.equal(checkGstin('03AAGCR4421H1ZR').status, 'wrong', 'last character changed');
  assert.equal(checkGstin('03AAGCR4412H1ZQ').status, 'wrong', 'two digits swapped');
  assert.equal(checkGstin('03ABCDE1234F1Z5').status, 'wrong', 'a made-up number');
  assert.equal(checkGstin('04AAUPG7442A1ZT').status, 'wrong');
});

test('each kind of mistake is explained in words', () => {
  const problem = (gstin: string) => { const result = checkGstin(gstin); return result.status === 'wrong' ? result.problem : ''; };
  assert.match(problem('03AAGCR4421H1Z'), /15 characters; this has 14/);
  assert.match(problem('03AAGCR4421H1Z!'), /only letters and numbers/);
  assert.match(problem('99AAGCR4421H1ZQ'.replace('99', '00')), /not a state code/);
  assert.match(problem('03AAGC14421H1ZQ'), /should be a PAN/);
  assert.match(problem('03AAGCR4421H0ZQ'), /13th character cannot be 0/);
  assert.match(problem('03AAGCR4421H1YQ'), /14th character should be Z/);
  assert.equal(checkGstin('').status, 'empty');
  assert.equal(checkGstin(null).status, 'empty');
  assert.equal(cleanGstin('03 aagcr-4421h1zq'), '03AAGCR4421H1ZQ');
});
