import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanHsnCode, isHsnCode } from '../lib/hsn';

/** The owner asked for the HSN code of every scanned item (December 2026). */
test('HSN codes as bills print them are kept as digits', () => {
  assert.equal(cleanHsnCode('8431.49.90'), '84314990');
  assert.equal(cleanHsnCode('HSN 8431 49'), '843149');
  assert.equal(cleanHsnCode(' 4016 '), '4016');
  assert.equal(cleanHsnCode('18%'), '', 'a tax rate is not an HSN code');
  assert.equal(cleanHsnCode('04AAUPG7442A1ZT'), '', 'nor is a GSTIN');
  assert.equal(cleanHsnCode(null), '');
  assert.ok(isHsnCode('8431') && isHsnCode('843149') && isHsnCode('84314990'));
  assert.ok(!isHsnCode('84314') && !isHsnCode('') && !isHsnCode('8431.49'));
});
