/**
 * A customer's name and address from their GST number, read from the GST records.
 *
 * The owner (December 2026): "in other ERP I have seen that when the person enters the customer GST
 * no, all the info related to the customer is auto populated in the bill". The GST portal has no
 * public API (its search needs a captcha), so the lookup goes through gstinapi.in, a GST data
 * service: GET https://gstinapi.in/v1/gstin/{gstin} with the key in the x-api-key header
 * (openapi.json, checked December 2026). The owner chose it for its free lookups (up to 75, then
 * prepaid packs from ₹199 for 250). One lookup is one credit; a malformed GSTIN, a failed call or an
 * outage costs nothing. The key is GSTIN_API_KEY in Vercel, set by the owner; without it the forms
 * still work, with the details typed by hand.
 *
 * Only the rules live here (the request, reading the answer, wording a failure); the server route is
 * app/api/gstin/lookup and the form is components/AddCustomerModal.tsx.
 */

import { checkGstin, type GstStatus } from '@/lib/gstin';

export const GSTIN_LOOKUP_URL = 'https://gstinapi.in/v1/gstin/';

/** What the GST records say about a GSTIN, as the customer form uses it. */
export type GstinDetails = {
  gstin: string;
  /** The registered (legal) name: what a tax invoice is addressed to. */
  legalName: string;
  /** The shop or brand name, when it has one different from the legal name. */
  tradeName: string;
  /** Active, suspended or cancelled, when the records say one of those. */
  status: GstStatus | null;
  /** The status in the records' own words ("Active", "Cancelled suo-moto"). */
  statusText: string;
  /** The principal place of business in one line, with state and PIN code, ready for Bill To. */
  address: string;
  stateName: string;
  pincode: string;
  registrationDate: string;
};

/** What the account has left after a lookup, as the provider reports it: its free lookups, and its
 *  credits. The spec does not say whether the credits count includes the free ones, so they are never
 *  added together. */
export type LookupsLeft = { free: number | null; credits: number | null };

/** The lookups left in words: the free ones while there are any, else the credits. */
export function lookupsLeftText(left: LookupsLeft | null | undefined): string {
  if (!left) return '';
  if (left.free !== null && left.free > 0) return `${left.free} free GST ${left.free === 1 ? 'lookup' : 'lookups'} left`;
  if (left.credits !== null) return `${left.credits} GST lookup ${left.credits === 1 ? 'credit' : 'credits'} left`;
  return '';
}

export type GstinLookupFailure = {
  /** What went wrong, for deciding what the form shows. */
  code: 'not_set_up' | 'wrong_gstin' | 'not_found' | 'bad_key' | 'no_credits' | 'busy' | 'failed';
  /** In words for the counter. */
  message: string;
};

export type GstinLookupResult =
  | { ok: true; details: GstinDetails; left: LookupsLeft }
  | ({ ok: false } & GstinLookupFailure);

const text = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

/** The records' status as one of the three the ERP notes, or null for anything else. */
export function gstStatusFrom(value: unknown): GstStatus | null {
  const status = text(value).toLowerCase();
  if (status.startsWith('active')) return 'active';
  if (status.startsWith('suspend')) return 'suspended';
  if (status.startsWith('cancel')) return 'cancelled';
  return null;
}

/** The address in one line: the street address, then its city, state and PIN code where the street
 *  address does not already say them. */
export function oneLineAddress(parts: { address?: unknown; city?: unknown; state?: unknown; pincode?: unknown }): string {
  const out: string[] = [];
  const has = (piece: string) => out.join(', ').toLowerCase().includes(piece.toLowerCase());
  for (const piece of [text(parts.address), text(parts.city), text(parts.state), text(parts.pincode)]) {
    if (piece && !has(piece)) out.push(piece);
  }
  return out.join(', ');
}

/** The GST records' answer (the provider's LookupSuccess body) as the form's details, or null when
 *  it is not a usable answer. The state comes from the GSTIN itself when the answer has none. */
export function detailsFromLookup(body: unknown, gstin: string): GstinDetails | null {
  if (!body || typeof body !== 'object') return null;
  const data = (body as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  const legalName = text(record.legal_name);
  if (!legalName) return null;
  const tradeName = text(record.trade_name);
  const split = (record.address_details && typeof record.address_details === 'object' ? record.address_details : {}) as Record<string, unknown>;
  const checked = checkGstin(text(record.gstin) || gstin);
  const stateName = text(split.state) || (checked.status === 'ok' ? checked.stateName : '');
  const pincode = text(record.pincode) || text(split.pincode);
  return {
    gstin: checked.status === 'ok' ? checked.gstin : gstin,
    legalName,
    tradeName: tradeName && tradeName.toLowerCase() !== legalName.toLowerCase() ? tradeName : '',
    status: gstStatusFrom(record.status),
    statusText: text(record.status),
    address: oneLineAddress({ address: record.address, city: record.city, state: stateName, pincode }),
    stateName,
    pincode,
    registrationDate: text(record.registration_date),
  };
}

/** A failed lookup in words, from the provider's HTTP status (openapi.json: 400, 401, 402, 403, 404,
 *  429, 502). Only a successful lookup is charged. */
export function lookupFailure(status: number): GstinLookupFailure {
  if (status === 400) return { code: 'wrong_gstin', message: 'The GST records say this is not a correct GSTIN. Check the number.' };
  if (status === 404) return { code: 'not_found', message: 'No business is registered with this GSTIN. Check the number with the customer.' };
  if (status === 401 || status === 403) return { code: 'bad_key', message: 'The GST lookup key was not accepted. Check GSTIN_API_KEY in Vercel. Type the details by hand for now.' };
  if (status === 402) return { code: 'no_credits', message: 'The free GST lookups are used up. Buy a pack on gstinapi.in to keep filling details by themselves, or type them by hand.' };
  if (status === 429 || status >= 500) return { code: 'busy', message: 'The GST records are busy right now. Try again in a minute, or type the details by hand.' };
  return { code: 'failed', message: 'The GST details could not be fetched. Type them by hand.' };
}

/** Asks the GST records about one GSTIN. Server only: the key never reaches the browser. baseUrl
 *  replaces the service's address, for a test run against a pretend service. */
export async function lookupGstin(rawGstin: string, apiKey: string | undefined, fetchImpl: typeof fetch = fetch, baseUrl: string = GSTIN_LOOKUP_URL): Promise<GstinLookupResult> {
  const checked = checkGstin(rawGstin);
  if (checked.status !== 'ok') {
    return { ok: false, code: 'wrong_gstin', message: checked.status === 'wrong' ? `Wrong GSTIN. ${checked.problem}` : 'Type the GSTIN first.' };
  }
  if (!apiKey?.trim()) {
    return { ok: false, code: 'not_set_up', message: 'Filling details from the GST number is not set up yet, so type them by hand.' };
  }
  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl || GSTIN_LOOKUP_URL}${checked.gstin}`, {
      headers: { 'x-api-key': apiKey.trim(), Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, ...lookupFailure(502) };
  }
  if (!response.ok) return { ok: false, ...lookupFailure(response.status) };
  const body = await response.json().catch(() => null);
  const details = detailsFromLookup(body, checked.gstin);
  if (!details) return { ok: false, code: 'failed', message: 'The GST records gave no name for this GSTIN. Type the details by hand.' };
  const counts = (body ?? {}) as { credits_remaining?: unknown; free_remaining?: unknown };
  const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  return { ok: true, details, left: { free: count(counts.free_remaining), credits: count(counts.credits_remaining) } };
}
