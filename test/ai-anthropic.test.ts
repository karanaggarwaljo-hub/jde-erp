import assert from 'node:assert/strict';
import test from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { anthropicContent, anthropicFailureKind, anthropicProvider, anthropicReads, DEFAULT_ANTHROPIC_MODEL } from '../lib/ai/providers/anthropic';
import { generateJson, registerProvider } from '../lib/ai/generate';
import { markHealthy } from '../lib/ai/health';

const SCHEMA = {
  type: 'object',
  properties: { supplier_name: { anyOf: [{ type: 'string' }, { type: 'null' }] }, items: { type: 'array', maxItems: 3, items: { type: 'object', properties: { description: { type: 'string' } } } } },
  required: ['supplier_name', 'items'],
};

/** Stands in for Anthropic's server: records what was sent and answers like the Messages API. */
function fakeAnthropic(answer: { text?: string; stop_reason?: string; status?: number; delayMs?: number }) {
  const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.includes('anthropic.com')) return original(input, init);
    sent.push({ url, body: JSON.parse(String(init?.body ?? '{}')) });
    if (answer.delayMs) await new Promise((resolve) => setTimeout(resolve, answer.delayMs));
    if (answer.status && answer.status >= 400) {
      return new Response(JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } }), { status: answer.status, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      id: 'msg_test', type: 'message', role: 'assistant', model: DEFAULT_ANTHROPIC_MODEL,
      content: answer.text === undefined ? [] : [{ type: 'text', text: answer.text }],
      stop_reason: answer.stop_reason ?? 'end_turn', stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 5 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = original; } };
}

/** The owner's free AI allowances kept running out; Claude Haiku is the paid one that leads. */
test('Claude is asked with Haiku, the bill photo or PDF first, and the schema as a strict JSON format', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  const fake = fakeAnthropic({ text: '{"supplier_name":"Sharma Spares","items":[]}' });
  try {
    const result = await anthropicProvider.generateJson({
      system: 'Read the bill.', prompt: 'Extract it.', schema: SCHEMA,
      attachments: [{ base64: 'aGVsbG8=', mimeType: 'image/jpeg' }, { base64: 'JVBERi0=', mimeType: 'application/pdf' }],
    }, new AbortController().signal);
    assert.equal(result.model, 'claude-haiku-5-5');
    assert.equal(result.text, '{"supplier_name":"Sharma Spares","items":[]}');
    const body = fake.sent[0].body as { model: string; system: string; messages: Array<{ content: Array<{ type: string }> }>; output_config: { format: { type: string; schema: { additionalProperties: boolean; properties: { items: { description?: string; maxItems?: number } } } } } };
    assert.equal(body.model, 'claude-haiku-5-5');
    assert.equal(body.system, 'Read the bill.');
    assert.deepEqual(body.messages[0].content.map((block) => block.type), ['image', 'document', 'text']);
    assert.equal(body.output_config.format.type, 'json_schema');
    assert.equal(body.output_config.format.schema.additionalProperties, false);
    assert.equal(body.output_config.format.schema.properties.items.maxItems, undefined, 'unsupported keywords are translated away');
  } finally {
    fake.restore();
  }
});

test('a refusal, a cut-off answer and an empty one are failures the next provider can take over', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  for (const [answer, kind] of [[{ text: '{}', stop_reason: 'refusal' }, 'blocked'], [{ text: '{"a', stop_reason: 'max_tokens' }, 'empty'], [{ text: '' }, 'empty']] as const) {
    const fake = fakeAnthropic(answer);
    try {
      await assert.rejects(anthropicProvider.generateJson({ prompt: 'x', schema: SCHEMA }, new AbortController().signal), (error: { kind?: string }) => error.kind === kind);
    } finally {
      fake.restore();
    }
  }
});

test('the SDK\'s errors map onto the failover chain', () => {
  const headers = new Headers();
  assert.equal(anthropicFailureKind(new Anthropic.RateLimitError(429, {}, 'slow', headers)), 'quota');
  assert.equal(anthropicFailureKind(new Anthropic.PaymentRequiredError(402, {}, 'no credit', headers)), 'quota', 'out of credit: let the free providers answer');
  assert.equal(anthropicFailureKind(new Anthropic.AuthenticationError(401, {}, 'bad key', headers)), 'auth');
  assert.equal(anthropicFailureKind(new Anthropic.NotFoundError(404, {}, 'no model', headers)), 'model_missing');
  assert.equal(anthropicFailureKind(new Anthropic.BadRequestError(400, {}, 'schema', headers)), 'empty', 'a 400 here must not stop the chain');
  assert.equal(anthropicFailureKind(new Anthropic.APIConnectionError({ message: 'down' })), 'transient');
});

test('Claude reads photos and PDFs, and the prompt comes after the files', () => {
  assert.ok(anthropicReads('image/png') && anthropicReads('application/pdf'));
  assert.ok(!anthropicReads('text/csv'));
  assert.equal(anthropicProvider.supports({ prompt: 'x', schema: SCHEMA, attachments: [{ base64: '', mimeType: 'text/csv' }] }), false);
  assert.deepEqual(anthropicContent({ prompt: 'Read', schema: SCHEMA }).map((block) => block.type), ['text']);
});

test('with a key, Claude answers first, even when the saved order leaves it out; out of credit, a free provider answers instead', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  delete process.env.GEMINI_API_KEY;
  let backupCalls = 0;
  registerProvider('free-backup', {
    name: 'free-backup',
    configured: () => true,
    supports: () => true,
    async generateJson() { backupCalls += 1; return { text: '{"supplier_name":"from backup","items":[]}', model: 'free' }; },
  });
  process.env.AI_PROVIDER_ORDER = 'free-backup';
  process.env.AI_HEDGE_MS = '0';

  const ok = fakeAnthropic({ text: '{"supplier_name":null,"items":[]}' });
  try {
    const result = await generateJson<{ items: unknown[] }>({ prompt: 'x', schema: SCHEMA });
    assert.equal(result.provider, 'anthropic');
    assert.equal(backupCalls, 0);
  } finally {
    ok.restore();
  }

  const broke = fakeAnthropic({ status: 402 });
  try {
    const result = await generateJson<{ supplier_name: string }>({ prompt: 'x', schema: SCHEMA });
    assert.equal(result.provider, 'free-backup');
    assert.equal(result.data.supplier_name, 'from backup');
  } finally {
    broke.restore();
    delete process.env.AI_PROVIDER_ORDER;
    delete process.env.AI_HEDGE_MS;
  }
});

/** Racing a paid call wastes it: if the free backup answered first, Claude's tokens were billed
 *  for an answer nobody used. A slow but working Claude is waited for; a failing one is not. */
test('a slow Claude answer is waited for rather than raced by a free provider', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  // The out-of-credit test above leaves Claude resting for a few minutes; this one starts healthy.
  markHealthy('anthropic');
  delete process.env.GEMINI_API_KEY;
  let backupCalls = 0;
  registerProvider('free-racer', {
    name: 'free-racer',
    configured: () => true,
    supports: () => true,
    async generateJson() { backupCalls += 1; return { text: '{"supplier_name":"racer","items":[]}', model: 'free' }; },
  });
  process.env.AI_PROVIDER_ORDER = 'free-racer';
  process.env.AI_HEDGE_MS = '20';
  const slow = fakeAnthropic({ text: '{"supplier_name":"claude","items":[]}', delayMs: 200 });
  try {
    const result = await generateJson<{ supplier_name: string }>({ prompt: 'x', schema: SCHEMA });
    assert.equal(result.provider, 'anthropic');
    assert.equal(result.data.supplier_name, 'claude');
    assert.equal(backupCalls, 0, 'the free provider was not started alongside the paid one');
  } finally {
    slow.restore();
    delete process.env.AI_PROVIDER_ORDER;
    delete process.env.AI_HEDGE_MS;
  }
});
