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

test('category refresh corrects stored rows, scoped to company and list, without changing prices or stock', async () => {
  const db = await loadDb();
  sent.length = 0;
  answer = (request) => request.method === 'GET' ? { body: [
    { id: 10, description: 'BUCKET PIN 3DX', part_type: 'Buckets & Attachments' },
    { id: 11, description: 'HYDRAULIC HOSE', part_type: 'Hydraulics' },
    { id: 12, description: 'DIPPER BUSH', part_type: 'Pins & Bushes' },
    { id: 13, description: 'BOOM PIN', part_type: 'Structure (boom, arm, chassis)' },
  ] } : { body: [] };
  assert.deepEqual(await db.refreshReferenceCategories('c1', 'list-1', 9), { scanned: 4, changed: 3, nextCursor: null });
  const [read, ...writes] = sent;
  assert.equal(read.url.searchParams.get('id'), 'gt.9');
  assert.equal(read.url.searchParams.get('order'), 'id.asc');
  assert.equal(read.url.searchParams.get('limit'), '500');
  assert.equal(writes.length, 2, 'updates are grouped by their correct category');
  for (const request of sent) {
    assert.equal(request.url.pathname, '/rest/v1/jde_reference_parts');
    assert.equal(request.url.searchParams.get('company_id'), 'eq.c1');
    assert.equal(request.url.searchParams.get('list_id'), 'eq.list-1');
  }
  assert.equal(writes[0].method, 'PATCH');
  assert.equal(writes[0].url.searchParams.get('id'), 'in.(10,13)');
  assert.deepEqual(writes[0].body, { part_type: 'Pins & Bushes' });
  assert.deepEqual(writes[1].body, { part_type: 'Hoses & Pipes' });
});

test('category refresh visits a full list by stable ids and skips corrected rows on retry', async () => {
  const db = await loadDb();
  sent.length = 0;
  answer = () => ({ body: Array.from({ length: 500 }, (_, i) => ({ id: i + 1001, description: 'BUCKET PIN', part_type: 'Pins & Bushes' })) });
  assert.deepEqual(await db.refreshReferenceCategories('c1', 'list-1', 1000), { scanned: 500, changed: 0, nextCursor: 1500 });
  assert.equal(sent.length, 1, 'no writes for correct categories');
  answer = () => ({ body: [] });
  assert.deepEqual(await db.refreshReferenceCategories('c1', 'list-1', 1500), { scanned: 0, changed: 0, nextCursor: null });
  for (const cursor of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(db.refreshReferenceCategories('c1', 'list-1', cursor), /Invalid category refresh cursor/);
  }
});

test('a failed category batch throws rather than returning a cursor past uncorrected rows', async () => {
  const db = await loadDb();
  sent.length = 0;
  answer = (request) => request.method === 'GET'
    ? { body: [{ id: 1, description: 'BUCKET PIN', part_type: 'Buckets & Attachments' }] }
    : { status: 500, body: { message: 'Database unavailable' } };
  await assert.rejects(db.refreshReferenceCategories('c1', 'list-1'), { message: 'Database unavailable' });
});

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

test('a part’s local names are written into its lines in every list of the company', async () => {
  const db = await loadDb();
  sent.length = 0;
  answer = (request) => {
    if (request.url.pathname.endsWith('/jde_reference_lists')) return { body: [{ id: 'list-1' }, { id: 'list-2' }] };
    if (request.method === 'GET') return { body: [{ id: 7, part_number: '811/50483', description: 'PIVOTPIN', search_key: '81150483PIVOTPIN' }, { id: 8, part_number: '811/50483', description: 'PIVOTPIN', search_key: '81150483PIVOTPIN|DHURA' }] };
    return { body: [] };
  };
  await db.refreshReferenceSearchKeys('c1', '81150483', ['dhura']);
  const [lists, lines, ...updates] = sent;
  assert.equal(lists.url.searchParams.get('company_id'), 'eq.c1');
  assert.equal(lines.url.searchParams.get('list_id'), 'in.(list-1,list-2)');
  assert.equal(lines.url.searchParams.get('part_key'), 'eq.81150483');
  assert.equal(updates.length, 1, 'a line that already has the names is left alone');
  assert.equal(updates[0].method, 'PATCH');
  assert.equal(updates[0].url.searchParams.get('id'), 'eq.7');
  assert.deepEqual(updates[0].body, { search_key: '81150483PIVOTPIN|DHURA' });
});

test('local names are read for the parts shown, and a name a part already has is not saved twice', async () => {
  const db = await loadDb();
  sent.length = 0;
  answer = () => ({ body: [{ part_key: 'A1', name: 'dhura' }, { part_key: 'A1', name: 'kamani' }, { part_key: 'B2', name: 'patta' }] });
  const names = await db.localNamesFor('c1', ['A1', 'B2', 'A1', '']);
  assert.deepEqual(Object.fromEntries(names), { A1: ['dhura', 'kamani'], B2: ['patta'] });
  assert.equal(sent[0].url.pathname, '/rest/v1/jde_part_local_names');
  assert.equal(sent[0].url.searchParams.get('company_id'), 'eq.c1');
  assert.equal(sent[0].url.searchParams.get('part_key'), 'in.(A1,B2)');
  sent.length = 0;
  answer = () => ({ status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint' } });
  assert.equal(await db.addLocalName('c1', { partKey: 'A1', partNumber: 'A-1', name: 'Dhura', nameKey: 'DHURA', addedBy: 'owner@example.com' }), false);
  assert.deepEqual(sent[0].body, { company_id: 'c1', part_key: 'A1', part_number: 'A-1', name: 'Dhura', name_key: 'DHURA', added_by: 'owner@example.com' });
});
