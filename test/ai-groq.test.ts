/**
 * Groq (lib/ai/providers/groq.ts): the picture model. Groq retired qwen/qwen3.6-27b on 14 September
 * 2026, and every bill scan sent to Groq failed with "model does not exist" until the ERP moved to
 * its successor, qwen/qwen3.8-27b (17 December 2026).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { GROQ_MAX_IMAGES, groqProvider } from '../lib/ai/providers/groq';

const schema = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] };
const photo = { base64: '/9j/4AAQ', mimeType: 'image/jpeg' };

async function sentFor(request: Parameters<typeof groqProvider.generateJson>[0]) {
  const saved = { key: process.env.GROQ_API_KEY, vision: process.env.GROQ_VISION_MODEL, text: process.env.GROQ_MODEL };
  process.env.GROQ_API_KEY = 'test-key';
  delete process.env.GROQ_VISION_MODEL;
  delete process.env.GROQ_MODEL;
  const real = globalThis.fetch;
  let body: Record<string, unknown> = {};
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    body = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"name":"Bush"}' }, finish_reason: 'stop' }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const result = await groqProvider.generateJson(request, new AbortController().signal);
    return { body, result };
  } finally {
    globalThis.fetch = real;
    if (saved.key === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = saved.key;
    if (saved.vision !== undefined) process.env.GROQ_VISION_MODEL = saved.vision;
    if (saved.text !== undefined) process.env.GROQ_MODEL = saved.text;
  }
}

test('a bill picture goes to Qwen 3.8, with room for a long answer', async () => {
  const { body, result } = await sentFor({ prompt: 'Read the bill.', schema, schemaName: 'bill', attachments: [photo, photo] });
  assert.equal(body.model, 'qwen/qwen3.8-27b');
  assert.equal(result.model, 'qwen/qwen3.8-27b');
  assert.equal(body.max_completion_tokens, 8192);
  assert.deepEqual((body.response_format as { json_schema: { strict: boolean } }).json_schema.strict, true);
});

test('text keeps the text model and Groq’s own answer length', async () => {
  const { body } = await sentFor({ prompt: 'Name a part.', schema, schemaName: 'part' });
  assert.equal(body.model, 'openai/gpt-oss-120b');
  assert.equal('max_completion_tokens' in body, false);
});

test('Groq takes up to three pictures, and no PDF', () => {
  assert.equal(GROQ_MAX_IMAGES, 3);
  const ask = (attachments: Array<{ base64: string; mimeType: string }>) => groqProvider.supports!({ prompt: '', schema, attachments });
  assert.equal(ask([photo, photo, photo]), true);
  assert.equal(ask([photo, photo, photo, photo]), false, 'a fourth picture would be refused by the model');
  assert.equal(ask([{ base64: 'JVBER', mimeType: 'application/pdf' }]), false);
  assert.equal(ask([]), true);
});
