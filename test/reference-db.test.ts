/**
 * Parts Lookup's database calls (lib/db/index.ts), against a pretend Supabase: the requests they make
 * are checked, so the search finds what the screen asks for and an upload swaps the lists safely.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';

type Sent = { method: string; url: URL; body: unknown; prefer: string };
const sent: Sent[] = [];
let answer: (request: Sent) => { status?: number; body: unknown; range?: string } = () => ({ body: [] });
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  const headers = new Headers(init?.headers);
  const request = { method: init?.method ?? 'GET', url, body: init?.body ? JSON.parse(String(init.body)) : null, prefer: headers.get('Prefer') ?? '' };
  sent.push(request);
  const { status = 200, body, range } = answer(request);
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...(range ? { 'Content-Range': range } : {}) } });
}) as typeof fetch;

const loadDb = () => import('../lib/db');

test('a search asks for every word, the filters and one page, newest list only', async () => {
  const db = await loadDb();
  sent.length = 0;
  answer = () => ({ body: [{ part_number: '811/50483', description: 'PIVOTPIN' }], range: '0-0/37' });
  const { rows, total } = await db.searchReferenceParts('list-1', { words: ['PIVOT', 'PIN'], partType: 'Pins & Bushes', machine: 'Backhoe loader', fits: 'Yes', offset: 50, limit: 50 });
  assert.equal(total, 37);
  assert.equal(rows.length, 1);
  const { url, prefer } = sent[0];
  assert.equal(url.pathname, '/rest/v1/jde_reference_parts');
  assert.deepEqual(url.searchParams.getAll('search_key'), ['ilike.%PIVOT%', 'ilike.%PIN%']);
  assert.equal(url.searchParams.get('list_id'), 'eq.list-1');
  assert.equal(url.searchParams.get('part_type'), 'eq.Pins & Bushes');
  assert.equal(url.searchParams.get('machine'), 'ilike.Backhoe loader%', 'a machine also finds its models: Backhoe loader (3DX)');
  assert.equal(url.searchParams.get('fits_3dx'), 'eq.Yes');
  assert.equal(url.searchParams.get('order'), 'part_key.asc');
  assert.equal(url.searchParams.get('offset'), '50');
  assert.equal(url.searchParams.get('limit'), '50');
  assert.match(prefer, /count=exact/);
  assert.ok(!url.searchParams.get('select')?.includes('search_key'), 'the keys are not sent to the screen');
});

test('finishing an upload counts it, makes it the list in use, then deletes the old ones', async () => {
  const db = await loadDb();
  sent.length = 0;
  answer = (request) => (request.method === 'HEAD' || request.prefer.includes('count') ? { body: null, range: '*/87675' } : { body: [] });
  const count = await db.finishReferenceList('c1', 'new-list');
  assert.equal(count, 87675);
  const [counting, activating, deleting] = sent;
  assert.equal(counting.url.searchParams.get('list_id'), 'eq.new-list');
  assert.equal(activating.method, 'PATCH');
  assert.deepEqual(activating.body, { status: 'active', row_count: 87675 });
  assert.equal(activating.url.searchParams.get('id'), 'eq.new-list');
  assert.equal(activating.url.searchParams.get('company_id'), 'eq.c1');
  assert.equal(deleting.method, 'DELETE');
  assert.equal(deleting.url.searchParams.get('company_id'), 'eq.c1', 'only this company’s lists');
  assert.equal(deleting.url.searchParams.get('id'), 'neq.new-list', 'never the one just loaded');
  assert.equal(sent.indexOf(deleting) > sent.indexOf(activating), true, 'the old list goes only after the new one is in use');
});

test('lines are stored a thousand at a time with their list and company', async () => {
  const db = await loadDb();
  sent.length = 0;
  answer = () => ({ status: 201, body: [] });
  const record = { part_number: 'X', description: '', dealer_price: null, retail_price: null, mrp: null, hsn_code: '', gst_percent: null, cat1: '', cat2: '', part_key: 'X', search_key: 'X', part_type: 'Other', machine: 'Not stated in the list', fits_3dx: '' };
  await db.insertReferenceParts('c1', 'list-1', Array.from({ length: 2500 }, () => record));
  assert.deepEqual(sent.map((request) => (request.body as unknown[]).length), [1000, 1000, 500]);
  assert.deepEqual((sent[0].body as Array<Record<string, unknown>>)[0].list_id, 'list-1');
  assert.deepEqual((sent[0].body as Array<Record<string, unknown>>)[0].company_id, 'c1');
});
