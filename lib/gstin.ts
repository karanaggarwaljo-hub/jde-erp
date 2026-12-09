/**
 * Checking a party's GST number (December 2026, at the owner's request).
 *
 * Two different questions, answered two ways:
 *
 *   1. Is it a real GSTIN at all? Answered here, instantly and offline. A GSTIN is 15 characters:
 *      a state code, the holder's PAN, an entity number, "Z", and a check character worked out
 *      from the other fourteen. One wrong letter, a swapped pair or a made-up number fails the
 *      check, which is how most wrong GST numbers on bills happen.
 *   2. Is it active, or suspended or cancelled? Only the GST department knows that, today, so the
 *      ERP opens its public "Search Taxpayer" page with the number copied (gstPortalSearch), where
 *      the status, legal name and registration date are shown.
 *
 * Pure, so the rules can be tested on their own.
 */
import { GST_STATES } from './gst-supply';

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** The GST department's public taxpayer search, where a GSTIN's status is shown. */
export const GST_PORTAL_SEARCH_URL = 'https://services.gst.gov.in/services/searchtp';

/** As compared and saved: capitals, no spaces or dashes. */
export function cleanGstin(raw: unknown): string {
  return String(raw ?? '').toUpperCase().replace(/[\s-]/g, '');
}

/** The check character a GSTIN's first fourteen characters call for. */
export function gstinCheckCharacter(first14: string): string {
  let sum = 0;
  for (let index = 0; index < 14; index += 1) {
    const value = CHARS.indexOf(first14[index]);
    const product = value * (index % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36];
}

export type GstinCheck =
  | { status: 'empty' }
  | { status: 'ok'; gstin: string; stateCode: string; stateName: string; pan: string }
  | { status: 'wrong'; gstin: string; problem: string };

/** Whether a GST number is a real GSTIN, and if not, why not, in words for the counter. */
export function checkGstin(raw: unknown): GstinCheck {
  const gstin = cleanGstin(raw);
  if (!gstin) return { status: 'empty' };
  if (gstin.length !== 15) return { status: 'wrong', gstin, problem: `A GSTIN has 15 characters; this has ${gstin.length}.` };
  if (!/^[0-9A-Z]{15}$/.test(gstin)) return { status: 'wrong', gstin, problem: 'A GSTIN has only letters and numbers.' };
  const stateCode = gstin.slice(0, 2);
  const stateName = GST_STATES[stateCode];
  if (!/^\d{2}$/.test(stateCode) || !stateName) return { status: 'wrong', gstin, problem: `It starts with ${stateCode}, which is not a state code.` };
  const pan = gstin.slice(2, 12);
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) return { status: 'wrong', gstin, problem: `Characters 3 to 12 should be a PAN (5 letters, 4 numbers, 1 letter), but they are ${pan}.` };
  if (!/^[1-9A-Z]$/.test(gstin[12])) return { status: 'wrong', gstin, problem: 'The 13th character cannot be 0.' };
  if (gstin[13] !== 'Z') return { status: 'wrong', gstin, problem: `The 14th character should be Z, not ${gstin[13]}.` };
  const expected = gstinCheckCharacter(gstin.slice(0, 14));
  if (gstin[14] !== expected) {
    return { status: 'wrong', gstin, problem: 'The last character does not match the rest, so a letter or number is mistyped, or the GSTIN is not genuine.' };
  }
  return { status: 'ok', gstin, stateCode, stateName, pan };
}

/** Copies the GSTIN so it can be pasted on the portal, which asks for it with a captcha. Never
 *  waits: it runs inside the click on the Check status link, which opens the portal itself, so no
 *  browser treats the page as an unwanted pop-up. Browser only. */
export function copyGstin(gstin: string): void {
  const value = cleanGstin(gstin);
  try {
    void navigator.clipboard?.writeText(value).catch(() => copyByHand(value));
  } catch {
    copyByHand(value);
  }
}

/** The old way of copying, for browsers without the clipboard API or without permission. */
function copyByHand(value: string): void {
  try {
    const box = document.createElement('textarea');
    box.value = value;
    box.setAttribute('readonly', '');
    box.style.position = 'fixed';
    box.style.opacity = '0';
    document.body.appendChild(box);
    box.select();
    document.execCommand('copy');
    box.remove();
  } catch {
    // Nothing more to try: the number is on screen to type in.
  }
}

/** What the GST portal showed for a GSTIN, noted on the customer after Check status. Blank (null)
 *  means it has not been checked. */
export type GstStatus = 'active' | 'suspended' | 'cancelled';

export const GST_STATUS_OPTIONS: ReadonlyArray<{ value: GstStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function isGstStatus(value: unknown): value is GstStatus {
  return value === 'active' || value === 'suspended' || value === 'cancelled';
}

/** "9 Dec 2026" from 2026-12-09; blank when there is no date. */
export function checkedOnLabel(isoDate: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate ?? ''));
  if (!match) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(match[3])} ${months[Number(match[2]) - 1]} ${match[1]}`;
}

/** The warning a bill gives before billing a customer whose GSTIN was marked suspended or
 *  cancelled, or null when there is nothing to warn about. */
export function gstStatusWarning(customer: { name: string; gstin?: string | null; gst_status?: string | null; gst_checked_on?: string | null } | null | undefined): string | null {
  if (!customer || !cleanGstin(customer.gstin) || !isGstStatus(customer.gst_status) || customer.gst_status === 'active') return null;
  const when = checkedOnLabel(customer.gst_checked_on);
  const status = customer.gst_status === 'cancelled' ? 'cancelled' : 'suspended';
  return `${customer.name}'s GSTIN ${cleanGstin(customer.gstin)} was marked ${status} on the GST portal${when ? ` (checked ${when})` : ''}. `
    + (status === 'cancelled'
      ? 'They cannot claim GST credit on this bill. Bill them without the GSTIN (edit the customer and clear it), or check it again if it has been restored.'
      : 'They may not be able to claim GST credit. Check it again on the GST portal before billing, or ask your CA.');
}
