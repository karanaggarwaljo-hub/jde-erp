import { AiProviderError, classifyError, classifyStatus, type AiFailureKind } from '../errors';
import type { AiJsonRequest, AiProvider, AiProviderResult } from '../types';

/**
 * Z.ai (Zhipu GLM): a free backup, added at the owner's request (December 2026) after Cerebras's
 * free use ended and Groq was left carrying most answers alone.
 *
 * Z.ai speaks the OpenAI chat API, so this is a plain fetch like Groq and Cerebras. Two free
 * models are used: glm-4.7-flash for text and glm-4.6v-flash for photos (bill scans). PDFs have no
 * path here, so the gateway skips Z.ai for those. ZAI_MODEL and ZAI_VISION_MODEL replace either,
 * for example with a paid GLM model once the account has credit.
 *
 * Two differences from the other OpenAI-style providers, both handled here:
 *   - Its JSON mode (`json_object`) promises JSON but not this app's shape, so the shape is given
 *     in the instructions and an answer missing a required field is passed over for the next
 *     provider instead of reaching the screen.
 *   - The flash models "think" before answering unless told not to, which is slow and can leave
 *     the answer empty; thinking is switched off.
 *
 * Its business errors arrive inside the body as a code, under an HTTP 429 or 400 (zaiFailureKind).
 */
const ENDPOINT = 'https://api.z.ai/api/paas/v4/chat/completions';

const TEXT_MODEL = () => process.env.ZAI_MODEL || 'glm-4.7-flash';
const VISION_MODEL = () => process.env.ZAI_VISION_MODEL || 'glm-4.6v-flash';

/** How a Z.ai failure is treated by the failover chain, from its HTTP status and body code.
 *
 *  A 400 from here is never allowed to stop the chain as "our fault": the request shape is the
 *  one every other provider accepts, so a 400 says this service cannot do the job, not that
 *  nobody can. */
export function zaiFailureKind(status: number, code: string): AiFailureKind {
  if (code === '1113') return 'quota'; // insufficient balance or no resource package
  if (code === '1302' || code === '1303' || code === '1305') return 'transient'; // rate or concurrency limit, busy
  if (code === '1301') return 'blocked'; // flagged as unsafe content
  if (status === 400 || status === 422) return 'empty';
  return classifyStatus(status);
}

/** The answer without a ```json fence around it, which some models add even in JSON mode. */
export function unfenced(text: string): string {
  const match = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i.exec(text);
  return match ? match[1] : text.trim();
}

/** The top-level fields the schema requires that the answer lacks. */
export function missingFields(text: string, schema: Record<string, unknown>): string[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return [];
  const required = Array.isArray(schema.required) ? (schema.required as string[]) : [];
  return required.filter((field) => !(field in (data as Record<string, unknown>)));
}

type ChatContent = string | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[];

/** How long to wait before asking Z.ai once more after "temporarily overloaded". */
export const ZAI_OVERLOAD_RETRY_MS = 2000;

/** Z.ai's own error code from an error answer ("1305"), or '' when there is none. */
async function zaiErrorCode(response: Response): Promise<string> {
  try {
    const parsed = (await response.json()) as { error?: { code?: unknown } };
    return String(parsed?.error?.code ?? '');
  } catch {
    return '';
  }
}

/** Waits, unless the request is given up on first. */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason ?? new Error('aborted')); return; }
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(timer); reject(signal.reason ?? new Error('aborted')); };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export const zaiProvider: AiProvider = {
  name: 'zai',

  configured: () => Boolean(process.env.ZAI_API_KEY),

  /** Text, and photos through the vision model. A PDF bill has no path here. */
  supports: (request) => (request.attachments ?? []).every((file) => file.mimeType.startsWith('image/')),

  async generateJson(request: AiJsonRequest, signal: AbortSignal): Promise<AiProviderResult> {
    const hasAttachments = Boolean(request.attachments?.length);
    const model = hasAttachments ? VISION_MODEL() : TEXT_MODEL();

    const userContent: ChatContent = hasAttachments
      ? [
          { type: 'text' as const, text: request.prompt },
          ...(request.attachments ?? []).map((file) => ({
            type: 'image_url' as const,
            image_url: { url: `data:${file.mimeType};base64,${file.base64}` },
          })),
        ]
      : request.prompt;

    const shape = `Reply with one JSON object only, no other text, matching this JSON Schema:\n${JSON.stringify(request.schema)}`;
    const system = [request.system ?? '', shape].filter(Boolean).join('\n\n');

    const send = () => fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.ZAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userContent },
        ],
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
        max_tokens: 8192,
        temperature: 0.2,
      }),
      signal,
    });

    let response: Response;
    try {
      response = await send();
      // The free model answers "temporarily overloaded" (1305) at busy times, often only for a
      // moment; on 17 December 2026 it did so within two seconds of a bill scan, leaving Google
      // alone. One more try after a short pause, before giving up on Z.ai for this request.
      if (response.status === 429 && (await zaiErrorCode(response.clone())) === '1305') {
        await pause(ZAI_OVERLOAD_RETRY_MS, signal);
        response = await send();
      }
    } catch (error) {
      // Network drop, or the gateway's own timeout aborting us.
      throw new AiProviderError(error instanceof Error ? error.message : String(error), classifyError(error), 'zai');
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      let detail = body.slice(0, 300);
      let code = '';
      try {
        const parsed = JSON.parse(body);
        detail = parsed?.error?.message || detail;
        code = String(parsed?.error?.code ?? '');
      } catch {
        // Non-JSON error body (a proxy or edge error) — the raw text is the best detail we have.
      }
      throw new AiProviderError(
        `Z.ai ${response.status}${code ? ` (${code})` : ''}: ${detail}`,
        zaiFailureKind(response.status, code),
        'zai',
        response.status
      );
    }

    const payload = (await response.json()) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
    };
    const choice = payload.choices?.[0];
    const text = unfenced(choice?.message?.content ?? '');

    if (choice?.finish_reason === 'length') {
      throw new AiProviderError('Z.ai hit its output limit before finishing the answer.', 'empty', 'zai');
    }
    if (choice?.finish_reason === 'sensitive') {
      throw new AiProviderError('Z.ai stopped the answer as sensitive content.', 'blocked', 'zai');
    }
    if (!text) throw new AiProviderError('Z.ai returned an empty response.', 'empty', 'zai');
    const missing = missingFields(text, request.schema);
    if (missing.length > 0) {
      throw new AiProviderError(`Z.ai's answer is missing ${missing.join(', ')}.`, 'empty', 'zai');
    }

    return { text, model };
  },
};
