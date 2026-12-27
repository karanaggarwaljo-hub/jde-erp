import Anthropic from '@anthropic-ai/sdk';
import { AiProviderError, classifyStatus, type AiFailureKind } from '../errors';
import { toStrictJsonSchema } from '../schema';
import type { AiJsonRequest, AiProvider, AiProviderResult } from '../types';

/**
 * Claude, from Anthropic: the paid provider the ERP leads with when ANTHROPIC_API_KEY is set
 * (December 2026). Every other provider here is on a free tier with a daily allowance, and when
 * those ran out every AI feature stopped together; the owner chose to pay for one dependable
 * service rather than keep juggling free ones. Claude Haiku 5.5 is the cheapest Claude model and
 * reads photos and PDFs, so it does bill scans as well as writing. The free providers stay
 * behind it as backups, and Gemini still makes the photos (Claude does not draw).
 *
 * ANTHROPIC_MODEL overrides the model.
 */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-haiku-5-5';

/** What Claude reads alongside a prompt: photos, and PDFs as documents. */
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const PDF_TYPE = 'application/pdf';

export function anthropicReads(mimeType: string): boolean {
  return IMAGE_TYPES.has(mimeType) || mimeType === PDF_TYPE;
}

/** The request's files and prompt as one user turn: files first, then the words. */
export function anthropicContent(request: AiJsonRequest): Anthropic.ContentBlockParam[] {
  const files: Anthropic.ContentBlockParam[] = (request.attachments ?? []).map((file) => (
    file.mimeType === PDF_TYPE
      ? { type: 'document', source: { type: 'base64', media_type: PDF_TYPE, data: file.base64 } }
      : { type: 'image', source: { type: 'base64', media_type: file.mimeType as Anthropic.Base64ImageSource['media_type'], data: file.base64 } }
  ));
  return [...files, { type: 'text', text: request.prompt }];
}

/** How a failed call is treated by the failover chain (lib/ai/errors.ts), from the SDK's own
 *  error classes. A refused or malformed request moves on to the next provider rather than
 *  stopping the chain: the schema is translated for Claude here, so a 400 says nothing about
 *  whether Gemini can do the job. An account out of credit counts as a quota problem. */
export function anthropicFailureKind(error: unknown): AiFailureKind {
  if (error instanceof Anthropic.APIUserAbortError || error instanceof Anthropic.APIConnectionError) return 'transient';
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return 'auth';
  if (error instanceof Anthropic.RateLimitError || error instanceof Anthropic.PaymentRequiredError) return 'quota';
  if (error instanceof Anthropic.NotFoundError) return 'model_missing';
  if (error instanceof Anthropic.BadRequestError || error instanceof Anthropic.UnprocessableEntityError) return 'empty';
  if (error instanceof Anthropic.APIError && typeof error.status === 'number') return classifyStatus(error.status);
  return 'unknown';
}

export const anthropicProvider: AiProvider = {
  name: 'anthropic',
  leads: true,

  configured: () => Boolean(process.env.ANTHROPIC_API_KEY),

  // Photos and PDFs; anything else (a spreadsheet) goes to another provider.
  supports: (request) => (request.attachments ?? []).every((file) => anthropicReads(file.mimeType)),

  async generateJson(request: AiJsonRequest, signal: AbortSignal): Promise<AiProviderResult> {
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_ANTHROPIC_MODEL;
    // One retry at most: the failover chain, not the SDK, is what moves a stuck request along.
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1 });

    let response: Anthropic.Message;
    try {
      response = await client.messages.create(
        {
          model,
          max_tokens: 16000,
          ...(request.system ? { system: request.system } : {}),
          messages: [{ role: 'user', content: anthropicContent(request) }],
          // The answer is constrained to the route's schema, translated to the strict subset.
          output_config: { format: { type: 'json_schema', schema: toStrictJsonSchema(request.schema) } },
        },
        { signal },
      );
    } catch (error) {
      throw new AiProviderError(
        error instanceof Error ? error.message : String(error),
        anthropicFailureKind(error),
        'anthropic',
        error instanceof Anthropic.APIError && typeof error.status === 'number' ? error.status : undefined,
      );
    }

    if (response.stop_reason === 'refusal') {
      throw new AiProviderError(`Claude declined this request${response.stop_details?.category ? ` (${response.stop_details.category})` : ''}.`, 'blocked', 'anthropic');
    }
    if (response.stop_reason === 'max_tokens') {
      throw new AiProviderError('Claude ran out of room before finishing the answer.', 'empty', 'anthropic');
    }

    // What this call used, in the server log (Vercel → Logs, search "[ai] anthropic"), so the
    // token figures can be checked against the estimate per feature. Billing is on Anthropic's
    // own Usage page; this only says which feature used what.
    console.info(`[ai] anthropic ${request.schemaName ?? 'request'}: ${response.usage.input_tokens} in, ${response.usage.output_tokens} out${request.attachments?.length ? `, ${request.attachments.length} file(s)` : ''}`);

    const text = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');
    if (!text.trim()) throw new AiProviderError('Claude returned an empty response.', 'empty', 'anthropic');

    return { text, model };
  },
};
