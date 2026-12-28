import { websiteProductLink } from '../lib/catalog-link';
import assert from 'node:assert/strict';
import test from 'node:test';
import { publicPrice, syncedPrice } from '../lib/catalog-price';
import { siteHitFromBody, quoteChannel, summarizeVisits } from '../lib/site-visits';
import { checkRfqRequest } from '../lib/catalog-rfq';

test('sync from stock can never turn on a quote-only price', () => {
  for (const hidden of [null, undefined, false, '', 0, -1, 'invalid', Infinity, 0.001]) {
    assert.equal(publicPrice(hidden), null);
    assert.equal(syncedPrice(hidden, 9900), null);
    assert.equal(syncedPrice(199, hidden), null);
  }
  assert.equal(syncedPrice('1500.00', 1999.25), 1999.25);
  assert.equal(publicPrice('0.01'), 0.01);
});

test('source counts are limited to known channels and only include contact taps', () => {
  const common = { day: '2026-12-28', path: '/catalog', count: 1 };
  const hit = (kind: string, source: string) => ({...common, ...siteHitFromBody({ kind, source, path: common.path })!});
  assert.equal(hit('call', 'random customer input').source, '');
  assert.equal(hit('view', 'whatsapp').source, 'whatsapp');
  const summary = summarizeVisits([hit('view', 'site'), hit('call', 'google'), hit('whatsapp', 'google'),
    hit('share', 'google'), hit('whatsapp', '')], {
    from: common.day, to: common.day, postTitles: new Map(), productTitles: new Map(),
  });
  assert.deepEqual(summary.taps, [{ label: 'Google', call: 1, whatsapp: 1 }, { label: 'Unattributed', call: 0, whatsapp: 1 }]);
  assert.equal(summary.totals.view, 1);
  assert.equal(summary.sources[0].source, 'site');
});

test('a website source survives quote validation and older messages stay unattributed', () => {
  const result = checkRfqRequest({
    catalogProductId: '6d0e3949-798e-4ea9-9de6-e0936b8bf198', customerName: 'Test', customerPhone: '9000000000',
    message: 'Quote requested on jd-enterprise.com [source:whatsapp]',
  });
  assert.ok(result.ok);
  assert.equal(quoteChannel(result.value.message), 'WhatsApp');
  for (const msg of [null, 'Quote requested on jd-enterprise.com', 'Hello [source:google]',
    'Quote requested on jd-enterprise.com [source:constructor]']) assert.equal(quoteChannel(msg), 'Unattributed');
});

test('live links point to the public part and WhatsApp links have one known tag', () => {
  const part = { id: 'p1', title: ' JCB Pins & Bushes (3DX)' };
  const path = 'https://jd-enterprise.com/products/p1/jcb-pins-and-bushes-3dx';
  assert.equal(websiteProductLink(part), path);
  assert.equal(websiteProductLink(part, 'whatsapp'), path + '?utm_source=whatsapp');
});
