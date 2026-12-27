/**
 * Z.ai (lib/ai/providers/zai.ts): a free GLM backup that also reads bill photos, added at the
 * owner's request (December 2026).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { generateJson, registerProvider } from '../lib/ai/generate';
import { markHealthy } from '../lib/ai/health';
import { missingFields, unfenced, zaiFailureKind, zaiProvider } from '../lib/ai/providers/zai';
import type { AiProvider } from '../lib/ai/types';

type Sent = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

/** Replaces fetch for one test: each call is answered by the next of `answers`. */
async function withFetch<T>(answers: Array<() => Response>, run: (sent: Sent[]) => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    const next = answers[sent.length - 1];
    if (!next) throw new Error('more requests than expected');
    return next();
  }) as typeof fetch;
  try {
    return await run(sent);
  } finally {
    globalThis.fetch = real;
  }
}

const ok = (content: string, finish = 'stop') => () => new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }] }), { status: 200 });
const fail = (status: number, code: string, message: string) => () => new Response(JSON.stringify({ error: { code, message } }), { status });
const request = { system: 'Be brief.', prompt: 'Name a part.', schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] }, schemaName: 'part' };
const signal = new AbortController().signal;

function withKey<T>(run: () => T): T {
  const saved = { key: process.env.ZAI_API_KEY, model: process.env.ZAI_MODEL, vision: process.env.ZAI_VISION_MODEL };
  process.env.ZAI_API_KEY = 'test-key';
  delete process.env.ZAI_MODEL;
  delete process.env.ZAI_VISION_MODEL;
  const restore = () => {
    if (saved.key === undefined) delete process.env.ZAI_API_KEY; else process.env.ZAI_API_KEY = saved.key;
    if (saved.model !== undefined) process.env.ZAI_MODEL = saved.model;
    if (saved.vision !== undefined) process.env.ZAI_VISION_MODEL = saved.vision;
  };
  const result = run();
  if (result instanceof Promise) return result.finally(restore) as T;
  restore();
  return result;
}

test('it is used only with a key, for text and photos but not PDFs', () => {
  const saved = process.env.ZAI_API_KEY;
  delete process.env.ZAI_API_KEY;
  assert.equal(zaiProvider.configured(), false);
  withKey(() => assert.equal(zaiProvider.configured(), true));
  if (saved !== undefined) process.env.ZAI_API_KEY = saved;
  assert.equal(zaiProvider.supports(request), true);
  assert.equal(zaiProvider.supports({ ...request, attachments: [{ base64: 'x', mimeType: 'image/jpeg' }] }), true, 'a bill photo');
  assert.equal(zaiProvider.supports({ ...request, attachments: [{ base64: 'x', mimeType: 'application/pdf' }] }), false, 'a PDF bill');
});

test('text goes to the free text model, with JSON mode, the shape in the instructions and thinking off', () => withKey(async () => {
  await withFetch([ok('{"name":"Pin"}')], async (sent) => {
    const result = await zaiProvider.generateJson(request, signal);
    assert.deepEqual(result, { text: '{"name":"Pin"}', model: 'glm-4.7-flash' });
    assert.equal(sent[0].url, 'https://api.z.ai/api/paas/v4/chat/completions');
    assert.equal(sent[0].headers.Authorization, 'Bearer test-key');
    assert.equal(sent[0].body.model, 'glm-4.7-flash');
    assert.deepEqual(sent[0].body.response_format, { type: 'json_object' });
    assert.deepEqual(sent[0].body.thinking, { type: 'disabled' });
    const messages = sent[0].body.messages as Array<{ role: string; content: unknown }>;
    assert.equal(messages[0].role, 'system');
    assert.match(String(messages[0].content), /^Be brief\./);
    assert.match(String(messages[0].content), /"required":\["name"\]/, 'the shape is spelled out');
    assert.equal(messages[1].content, 'Name a part.');
  });
}));

test('a bill photo goes to the free vision model as an image', () => withKey(async () => {
  await withFetch([ok('{"name":"Pin"}')], async (sent) => {
    const result = await zaiProvider.generateJson({ ...request, attachments: [{ base64: 'AAAA', mimeType: 'image/jpeg' }] }, signal);
    assert.equal(result.model, 'glm-4.6v-flash');
    const user = (sent[0].body.messages as Array<{ role: string; content: unknown }>)[1].content as Array<Record<string, unknown>>;
    assert.deepEqual(user[0], { type: 'text', text: 'Name a part.' });
    assert.deepEqual(user[1], { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } });
  });
}));

test('a fenced answer is unwrapped, and one missing a required field is passed over', () => withKey(async () => {
  assert.equal(unfenced('```json\n{"name":"Pin"}\n```'), '{"name":"Pin"}');
  assert.equal(unfenced('  {"a":1} '), '{"a":1}');
  assert.deepEqual(missingFields('{"other":1}', request.schema), ['name']);
  assert.deepEqual(missingFields('{"name":"x"}', request.schema), []);
  await withFetch([ok('```json\n{"name":"Pin"}\n```')], async () => {
    assert.equal((await zaiProvider.generateJson(request, signal)).text, '{"name":"Pin"}');
  });
  await withFetch([ok('{"part":"Pin"}')], async () => {
    await assert.rejects(zaiProvider.generateJson(request, signal), (error: { kind: string; message: string }) => error.kind === 'empty' && /missing name/.test(error.message));
  });
  await withFetch([ok('{"name":"Pi', 'length')], async () => {
    await assert.rejects(zaiProvider.generateJson(request, signal), (error: { kind: string }) => error.kind === 'empty');
  });
}));

test('Z.ai’s own error codes are read, and no 400 from it stops the other services', async () => {
  assert.equal(zaiFailureKind(429, '1113'), 'quota', 'no balance');
  assert.equal(zaiFailureKind(429, '1302'), 'transient', 'one request at a time on the free models');
  assert.equal(zaiFailureKind(400, '1301'), 'blocked');
  assert.equal(zaiFailureKind(400, '1214'), 'empty', 'a 400 here is this service failing, not a bad request');
  assert.equal(zaiFailureKind(401, '1000'), 'auth');
  assert.equal(zaiFailureKind(503, ''), 'transient');
  await withKey(() => withFetch([fail(429, '1113', 'Insufficient balance or no resource package. Please recharge.')], async () => {
    await assert.rejects(zaiProvider.generateJson(request, signal), (error: { kind: string; message: string }) => error.kind === 'quota' && /Z\.ai 429 \(1113\)/.test(error.message));
  }));
});

test('when Z.ai fails with a 400, the next service still answers', async () => {
  // A stand-in for the next provider in the chain.
  const backup: AiProvider = {
    name: 'zai-test-backup',
    configured: () => true,
    supports: () => true,
    async generateJson() { return { text: '{"name":"Bush"}', model: 'backup-model' }; },
  };
  registerProvider('zai-test-backup', backup);
  markHealthy('zai');
  const savedOrder = process.env.AI_PROVIDER_ORDER;
  const savedRotate = process.env.AI_ROTATE;
  process.env.AI_PROVIDER_ORDER = 'zai,zai-test-backup';
  process.env.AI_ROTATE = 'off';
  try {
    await withKey(() => withFetch([fail(400, '1214', 'Unsupported parameter')], async () => {
      const result = await generateJson<{ name: string }>(request);
      assert.equal(result.data.name, 'Bush');
    }));
  } finally {
    if (savedOrder === undefined) delete process.env.AI_PROVIDER_ORDER; else process.env.AI_PROVIDER_ORDER = savedOrder;
    if (savedRotate === undefined) delete process.env.AI_ROTATE; else process.env.AI_ROTATE = savedRotate;
    markHealthy('zai');
  }
});

test('"temporarily overloaded" (1305) is asked once more after a short pause, and only once', () => withKey(async () => {
  const overloaded = fail(429, '1305', 'The service may be temporarily overloaded, please try again later');
  await withFetch([overloaded, ok('{"name":"Bush"}')], async (sent) => {
    const started = Date.now();
    const result = await zaiProvider.generateJson(request, signal);
    assert.equal(JSON.parse(result.text).name, 'Bush');
    assert.equal(sent.length, 2);
    assert.ok(Date.now() - started >= 1900, 'waits before asking again');
  });
  await withFetch([overloaded, overloaded], async (sent) => {
    await assert.rejects(zaiProvider.generateJson(request, signal), (error: { kind: string }) => error.kind === 'transient');
    assert.equal(sent.length, 2, 'never a third time');
  });
  const controller = new AbortController();
  await withFetch([overloaded], async (sent) => {
    const asked = zaiProvider.generateJson(request, controller.signal);
    setTimeout(() => controller.abort(new Error('someone else answered')), 50);
    await assert.rejects(asked, /someone else answered/);
    assert.equal(sent.length, 1, 'a request given up on is not sent again');
  });
}));
