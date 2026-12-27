import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanScannedEmail, cleanScannedPhone, contactFills } from '../lib/supplier-contact';

/** The owner: scanning a bill did not pick up the supplier's number and email (December 2026). */
test('a scanned phone number and email are cleaned, and nonsense is dropped', () => {
  assert.equal(cleanScannedPhone('Mob: 98140-12345'), '98140-12345');
  assert.equal(cleanScannedPhone('+91 98140 12345, 0172-2654321'), '+91 98140 12345');
  assert.equal(cleanScannedPhone('Ph. 0172 2654321 / 98765 43210'), '0172 2654321');
  assert.equal(cleanScannedPhone('N/A'), '');
  assert.equal(cleanScannedPhone(null), '');
  assert.equal(cleanScannedEmail('Email: Sales@SharmaSpares.in'), 'sales@sharmaspares.in');
  assert.equal(cleanScannedEmail('sharma spares at gmail'), '');
});

test('a bill fills in only what the supplier does not have yet', () => {
  assert.deepEqual(contactFills({ phone: '', email: null, gstin: '' }, { phone: '98140 12345', email: 'a@b.in', gstin: '04aaupg7442a1zt' }),
    { phone: '98140 12345', email: 'a@b.in', gstin: '04AAUPG7442A1ZT' });
  assert.deepEqual(contactFills({ phone: '99999 00000', email: 'mine@x.in', gstin: '04X' }, { phone: '98140 12345', email: 'a@b.in', gstin: '04Y' }), {},
    'what the owner typed is never replaced');
  assert.deepEqual(contactFills({ phone: '' }, {}), {});
});
