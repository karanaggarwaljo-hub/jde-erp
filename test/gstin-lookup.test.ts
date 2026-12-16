/**
 * A customer's details from their GST number (lib/gstin-lookup.ts), December 2026: the request sent to
 * gstinapi.in, how its answer is read, and every failure in words.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { gstinCheckCharacter } from '../lib/gstin';
import { detailsFromLookup, gstStatusFrom, lookupFailure, lookupGstin, lookupsLeftText, oneLineAddress } from '../lib/gstin-lookup';

const GSTIN = `03AAACJ1234K1Z${gstinCheckCharacter('03AAACJ1234K1Z')}`;

const answer = (record: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  success: true, gstin: GSTIN, billed_to: 'free', credits_remaining: 0, free_remaining: 72, response_ms: 310,
  data: {
    gstin: GSTIN, legal_name: 'SHARMA EARTH MOVERS PRIVATE LIMITED', trade_name: 'SHARMA JCB SERVICES', status: 'Active',
    taxpayer_type: 'Regular', registration_date: '2019-04-01', cancellation_date: null, state_code: '03',
    address: 'Plot 12, Industrial Area Phase 2', city: 'Mohali', pincode: '160055',
    address_details: { building_number: '12', building_name: null, floor: null, street: 'Industrial Area Phase 2', locality: 'Mohali', district: null, city: null, state: 'Punjab', landmark: null, pincode: '160055' },
    ...record,
  },
  ...extra,
});

test('the answer becomes the name, a Bill To address with state and PIN, and the GST status', () => {
  const details = detailsFromLookup(answer({}), GSTIN);
  assert.deepEqual(details, {
    gstin: GSTIN,
    legalName: 'SHARMA EARTH MOVERS PRIVATE LIMITED',
    tradeName: 'SHARMA JCB SERVICES',
    status: 'active',
    statusText: 'Active',
    address: 'Plot 12, Industrial Area Phase 2, Mohali, Punjab, 160055',
    stateName: 'Punjab',
    pincode: '160055',
    registrationDate: '2019-04-01',
  });
});

test('missing parts are taken from the GSTIN or left out, and a trade name equal to the legal name is not repeated', () => {
  const details = detailsFromLookup(answer({ trade_name: 'Sharma Earth Movers Private Limited', city: null, address_details: undefined, address: 'SCF 10, Mohali 160055', status: 'Cancelled suo-moto' }), GSTIN);
  assert.equal(details?.tradeName, '');
  assert.equal(details?.stateName, 'Punjab', 'the state from the GSTIN’s first two digits');
  assert.equal(details?.address, 'SCF 10, Mohali 160055, Punjab', 'a PIN code already in the address is not added twice');
  assert.equal(details?.status, 'cancelled');
  assert.equal(detailsFromLookup({ success: true, data: { legal_name: '' } }, GSTIN), null, 'no name, no details');
  assert.equal(detailsFromLookup(null, GSTIN), null);
});

test('GST statuses are read in the records’ own words', () => {
  assert.equal(gstStatusFrom('Active'), 'active');
  assert.equal(gstStatusFrom('Suspended'), 'suspended');
  assert.equal(gstStatusFrom('Cancelled on application of taxpayer'), 'cancelled');
  assert.equal(gstStatusFrom('Provisional'), null);
  assert.equal(oneLineAddress({ address: ' A ', city: 'a', state: '', pincode: null }), 'A');
});

test('the lookup sends the GSTIN with the key in a header, and says what is left', async () => {
  const calls: Array<{ url: string; key: string | null }> = [];
  const fakeFetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, key: new Headers(init?.headers).get('x-api-key') });
    return new Response(JSON.stringify(answer({})), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch;
  const result = await lookupGstin(GSTIN.toLowerCase().replace(/(.{5})/, '$1 '), ' key-1 ', fakeFetch);
  assert.equal(calls[0].url, `https://gstinapi.in/v1/gstin/${GSTIN}`, 'the number cleaned and in capitals');
  assert.equal(calls[0].key, 'key-1');
  assert.ok(result.ok);
  if (result.ok) {
    assert.equal(result.details.legalName, 'SHARMA EARTH MOVERS PRIVATE LIMITED');
    assert.deepEqual(result.left, { free: 72, credits: 0 });
    assert.equal(lookupsLeftText(result.left), '72 free GST lookups left');
  }
  assert.equal(lookupsLeftText({ free: 0, credits: 249 }), '249 GST lookup credits left', 'the credits once the free ones are gone');
  assert.equal(lookupsLeftText({ free: null, credits: null }), '');
});

test('nothing is sent, and no credit used, for a wrong GSTIN or without a key', async () => {
  let sent = 0;
  const fakeFetch = (async () => { sent += 1; return new Response('{}'); }) as unknown as typeof fetch;
  const wrongLast = GSTIN[14] === 'A' ? 'B' : 'A';
  const wrong = await lookupGstin(`${GSTIN.slice(0, 14)}${wrongLast}`, 'key', fakeFetch);
  assert.equal(wrong.ok, false);
  if (!wrong.ok) { assert.equal(wrong.code, 'wrong_gstin'); assert.match(wrong.message, /^Wrong GSTIN\./); }
  const noKey = await lookupGstin(GSTIN, '  ', fakeFetch);
  assert.equal(noKey.ok, false);
  if (!noKey.ok) assert.equal(noKey.code, 'not_set_up');
  assert.equal(sent, 0);
});

test('each failure from the GST records is said in words', async () => {
  const cases: Array<[number, string]> = [[400, 'wrong_gstin'], [401, 'bad_key'], [402, 'no_credits'], [403, 'bad_key'], [404, 'not_found'], [429, 'busy'], [502, 'busy'], [418, 'failed']];
  for (const [status, code] of cases) {
    assert.equal(lookupFailure(status).code, code, `HTTP ${status}`);
    const fakeFetch = (async () => new Response(JSON.stringify({ success: false, error: 'x' }), { status })) as unknown as typeof fetch;
    const result = await lookupGstin(GSTIN, 'key', fakeFetch);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, code);
  }
  assert.match(lookupFailure(402).message, /free GST lookups are used up/);
  const offline = await lookupGstin(GSTIN, 'key', (async () => { throw new Error('network'); }) as unknown as typeof fetch);
  assert.equal(offline.ok ? '' : offline.code, 'busy');
});
