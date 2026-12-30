/**
 * Limits from the security check of December 2026: what the public may write (lib/catalog-event.ts),
 * which addresses the server may fetch (lib/public-address.ts), and which tables are the owner's.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { CATALOG_EVENT_MAX_BODY, catalogEventFromBody } from '../lib/catalog-event';
import { isPublicWebAddress } from '../lib/public-address';
import { isKnownTable } from '../lib/db';
import { TABLES } from '../lib/db/schema';

const ID = '11111111-2222-4333-8444-555555555555';

test('a catalogue event keeps only known fields, cut to size', () => {
  assert.deepEqual(catalogEventFromBody(JSON.stringify({ eventType: 'search', query: '  hydraulic   pump ', zeroResults: false, extra: 'x', company_id: 'c9' })),
    { eventType: 'search', query: 'hydraulic pump', zeroResults: false });
  assert.deepEqual(catalogEventFromBody(JSON.stringify({ eventType: 'view', catalogProductId: ID })), { eventType: 'view', catalogProductId: ID });
  assert.deepEqual(catalogEventFromBody(JSON.stringify({ eventType: 'view', catalogProductId: 'not-an-id' })), { eventType: 'view' });
  assert.equal(catalogEventFromBody(JSON.stringify({ eventType: 'search', query: 'a'.repeat(500) }))?.query?.length, 100);
});

test('anything else, or anything too large, is not an event', () => {
  for (const text of ['', 'null', '[]', '{', '"search"', JSON.stringify({ eventType: 'delete' })]) assert.equal(catalogEventFromBody(text), null, text);
  assert.equal(catalogEventFromBody(JSON.stringify({ eventType: 'search', query: 'a'.repeat(CATALOG_EVENT_MAX_BODY) })), null);
});

test('the server only fetches ordinary public https websites', () => {
  for (const url of ['https://example.com/a.jpg', 'https://cdn.shop.example.co.in/x.png?w=1']) assert.equal(isPublicWebAddress(url), true, url);
  for (const url of ['http://example.com/a.jpg', 'https://127.0.0.1/a', 'https://169.254.169.254/latest', 'https://[::1]/a', 'https://2130706433/a', 'https://0x7f.1/a',
    'https://localhost/a', 'https://db.internal/a', 'https://printer.local./a', 'https://example.com:8080/a', 'https://me:pass@example.com/a', 'file:///etc/passwd', 'nonsense']) {
    assert.equal(isPublicWebAddress(url), false, url);
  }
});

test('staff and companies are the owner’s tables, and only real tables are known', () => {
  assert.deepEqual(Object.keys(TABLES).filter((name) => TABLES[name].ownerOnly).sort(), ['companies', 'users']);
  assert.equal(isKnownTable('customers'), true);
  for (const name of ['constructor', 'toString', '__proto__', 'audit_log', 'drive_app']) assert.equal(isKnownTable(name), false, name);
});
