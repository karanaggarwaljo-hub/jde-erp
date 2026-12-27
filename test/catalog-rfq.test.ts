import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { RFQ_LIMITS, checkRfqRequest, normalizeMobile, rfqLimitReached } from '../lib/catalog-rfq';

const id = '6d0e3949-798e-4ea9-9de6-e0936b8bf198';
const good = { catalogProductId: id, customerName: '  Ravi Kumar ', customerPhone: '+91 98765 43210', quantity: 2, machineModel: ' 3DX ', message: '' };

test('a good request is tidied: trimmed text, the number without spaces, empty optional fields left out', () => {
  assert.deepEqual(checkRfqRequest(good), {
    ok: true,
    value: { catalogProductId: id, customerName: 'Ravi Kumar', customerPhone: '+919876543210', quantity: 2, machineModel: '3DX', message: null },
  });
  const noQuantity = checkRfqRequest({ ...good, quantity: undefined });
  assert.equal(noQuantity.ok && noQuantity.value.quantity, 1, 'no quantity means one');
});

test('the same mobile numbers the website accepts, and no others', () => {
  for (const phone of ['9876543210', '+919876543210', '09876543210', '98765 43210', '98765-43210', '(98765) 43210', '6000000000']) {
    assert.notEqual(normalizeMobile(phone), '', phone);
  }
  for (const phone of ['', '12345', '5876543210', '98765432101', '+1 9876543210', 'call me', '++919876543210', 9876543210]) {
    assert.equal(normalizeMobile(phone), '', String(phone));
  }
});

test('everything outside the website rules is refused with a plain reason', () => {
  const refused = [
    { ...good, catalogProductId: 'not-an-id' },
    { ...good, catalogProductId: undefined },
    { ...good, customerName: '   ' },
    { ...good, customerName: 'x'.repeat(81) },
    { ...good, customerPhone: '12345' },
    { ...good, quantity: 0 },
    { ...good, quantity: 1.5 },
    { ...good, quantity: 10000 },
    { ...good, quantity: -3 },
    { ...good, quantity: 'lots' },
    { ...good, machineModel: 'x'.repeat(61) },
    { ...good, message: 'x'.repeat(501) },
  ];
  for (const body of refused) {
    const result = checkRfqRequest(body);
    assert.equal(result.ok, false, JSON.stringify(body).slice(0, 80));
    assert.ok(!result.ok && result.error.length > 10);
  }
  for (const body of [null, 'text', [good], 42]) assert.equal(checkRfqRequest(body).ok, false);
});

test('the limits match what the website and the privacy policy promise', () => {
  assert.equal(rfqLimitReached({ samePhoneLastHour: 2, allLastTenMinutes: 29 }), false);
  assert.equal(rfqLimitReached({ samePhoneLastHour: RFQ_LIMITS.perPhonePerHour, allLastTenMinutes: 0 }), true);
  assert.equal(rfqLimitReached({ samePhoneLastHour: 0, allLastTenMinutes: RFQ_LIMITS.allPerTenMinutes }), true);
});

test('the route reads the part from the catalogue, never from the request, and checks before saving', () => {
  const route = readFileSync(new URL('../app/api/catalog-rfq/route.ts', import.meta.url), 'utf8');
  assert.match(route, /checkRfqRequest\(body\)/);
  assert.match(route, /getPublishedCatalogProduct\(input\.catalogProductId\)/);
  assert.match(route, /insertCatalogLead\(\{ \.\.\.input, partTitle, partNumber \}\)/);
  assert.doesNotMatch(route, /request\.json\(\)/, 'a body that is not JSON must not crash the route');
  assert.ok(route.indexOf('countRecentCatalogLeads') < route.indexOf('insertCatalogLead({'), 'the limit is checked before saving');
  const form = readFileSync(new URL('../app/catalog/RfqForm.tsx', import.meta.url), 'utf8');
  assert.match(form, /checkRfqRequest\(/, 'the ERP catalogue form uses the same rules');
});
