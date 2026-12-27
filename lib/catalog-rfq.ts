/**
 * The rules for a "Request a quote" sent to /api/catalog-rfq, from the ERP's own catalogue page
 * (app/catalog/RfqForm.tsx) or from the company website (its worker.mjs quoteResponse). They are
 * the same rules the website checks before it sends one on, so a request that is refused there is
 * refused here too, and anyone posting straight to this public address gets no more room:
 *
 *  - a name of 1 to 80 characters, an Indian mobile number (10 digits starting 6 to 9, with an
 *    optional +91 or 0 in front), a whole quantity from 1 to 9999 (1 if none is given), an optional
 *    machine model of up to 60 characters and an optional message of up to 500;
 *  - the part must be one the catalogue publishes: its title and part number are read from the
 *    catalogue by the route, never taken from the request;
 *  - a small limit on how often requests can arrive (RFQ_LIMITS), against spam.
 *
 * Everything here is pure, so what is accepted is tested directly (test/catalog-rfq.test.ts).
 */

export const RFQ_MAX_BODY = 4096;

export const RFQ_LIMITS = {
  /** Requests from one mobile number in an hour. */
  perPhonePerHour: 3,
  /** Requests from everyone together in ten minutes: a flood, not customers. */
  allPerTenMinutes: 30,
} as const;

export type RfqRequest = {
  catalogProductId: string;
  customerName: string;
  customerPhone: string;
  quantity: number;
  machineModel: string | null;
  message: string | null;
};

export type RfqCheck = { ok: true; value: RfqRequest } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INDIAN_MOBILE = /^(?:\+91|0)?[6-9]\d{9}$/;

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The number as it is stored: spaces, dashes and brackets taken out, so "98765 43210" and
 *  "98765-43210" are the same customer. '' if it is not an Indian mobile number. */
export function normalizeMobile(value: unknown): string {
  const digits = text(value).replace(/[\s()-]/g, '');
  return INDIAN_MOBILE.test(digits) ? digits : '';
}

/** What was sent, checked and tidied, or the one thing to tell the customer is wrong. */
export function checkRfqRequest(body: unknown): RfqCheck {
  const data = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const catalogProductId = text(data.catalogProductId);
  if (!UUID.test(catalogProductId)) return { ok: false, error: 'This part could not be found. Please open it from the catalogue again.' };
  const customerName = text(data.customerName);
  if (!customerName || customerName.length > 80) return { ok: false, error: 'Please enter your name (up to 80 characters).' };
  const customerPhone = normalizeMobile(data.customerPhone);
  if (!customerPhone) return { ok: false, error: 'Please enter a 10-digit mobile number, for example 98765 43210.' };
  const rawQuantity = data.quantity === undefined || data.quantity === null || data.quantity === '' ? 1 : Number(data.quantity);
  if (!Number.isInteger(rawQuantity) || rawQuantity < 1 || rawQuantity > 9999) return { ok: false, error: 'Please enter a quantity from 1 to 9999.' };
  const machineModel = text(data.machineModel);
  if (machineModel.length > 60) return { ok: false, error: 'Please keep the machine model under 60 characters.' };
  const message = text(data.message);
  if (message.length > 500) return { ok: false, error: 'Please keep the message under 500 characters.' };
  return {
    ok: true,
    value: { catalogProductId, customerName, customerPhone, quantity: rawQuantity, machineModel: machineModel || null, message: message || null },
  };
}

/** Whether a new request must wait, from how many arrived recently. */
export function rfqLimitReached(recent: { samePhoneLastHour: number; allLastTenMinutes: number }): boolean {
  return recent.samePhoneLastHour >= RFQ_LIMITS.perPhonePerHour || recent.allLastTenMinutes >= RFQ_LIMITS.allPerTenMinutes;
}
