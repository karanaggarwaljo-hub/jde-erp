import type { InvoiceCost } from '@/lib/invoice-profit';

export type SalesInvoiceItemInput = {
  product_id: string | null;
  part_number: string;
  name: string;
  qty: number;
  unit_price: number;
  line_total: number;
};

export type SaveSalesInvoiceInput = {
  /** Paid by cheque: its details, for the cheque register. */
  money?: import('./money-book').MoneyChoice | null;
  companyId: string;
  /** Only meaningful (and required) when isEdit is true — omit/pass null on create, since the
   *  database generates the real id itself (globally unique across every company, not something
   *  the client can safely guess from its own company-scoped view of existing invoices). */
  invoiceId: string | null;
  /** A new bill only: the number typed on it, or null/blank for the next number. */
  invoiceNumber?: string | null;
  isEdit: boolean;
  customerLabel: string;
  oldCustomerId: string | null;
  newCustomerId: string | null;
  oldOutstanding: number;
  newOutstanding: number;
  date: string;
  items: SalesInvoiceItemInput[];
  total: number;
  paid: number;
  status: string;
  mode: string;
  discountPercent: number;
  discountAmount: number;
  /** The tax split, recorded by the same transaction that saves the invoice. It used to be sent
   *  afterwards as a separate edit, which could fail on its own and leave a saved invoice unable
   *  to print its own tax correctly. */
  gstPercent: number;
  gstAmount: number;
  gstMode: 'inclusive' | 'exclusive';
  /** Where the goods are supplied to, as a GST state code (lib/gst-supply.ts): decides IGST. */
  placeOfSupply?: string | null;
  /** Dispatch details printed beside the invoice number (lib/invoice-dispatch.ts). */
  dispatch?: import('./invoice-dispatch').InvoiceDispatch;
};

async function sendJson<T>(method: 'POST' | 'DELETE', url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const text = await res.text();
  let parsed: unknown;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      // Non-JSON body (e.g. an HTML error page) — fall through to the generic/status-based message.
    }
  }
  if (!res.ok) {
    const message = parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error: unknown }).error === 'string'
      ? (parsed as { error: string }).error
      : `${url} failed (${res.status})`;
    throw new Error(message);
  }
  return parsed as T;
}

function postJson<T>(url: string, body: unknown): Promise<T> {
  return sendJson<T>('POST', url, body);
}

function deleteJson<T>(url: string, body: unknown): Promise<T> {
  return sendJson<T>('DELETE', url, body);
}

/** Atomically creates or edits a sales invoice — header, line items, FIFO stock
 *  consumption/restoration, and customer balance — as one database transaction, instead of
 *  6-10 separate browser-initiated calls that could leave things half-done on failure. */
export function saveSalesInvoice(input: SaveSalesInvoiceInput) {
  return postJson<Record<string, unknown>>('/api/sales/save-invoice', input);
}

/** Atomically deletes a sales invoice — restores FIFO stock, reverses the customer balance, and
 *  removes the invoice and its items — as one database transaction. */
export function deleteSalesInvoice(companyId: string, invoiceId: string, customerId: string | null) {
  return postJson<{ ok: true }>('/api/sales/delete-invoice', { companyId, invoiceId, customerId });
}

/** Cancels an issued invoice: it keeps its number and is marked cancelled; its stock comes back and
 *  the customer stops owing it. */
export function cancelSalesInvoice(companyId: string, invoiceId: string, customerId: string | null, reason: string) {
  return postJson<{ ok: true }>('/api/sales/cancel-invoice', { companyId, invoiceId, customerId, reason });
}

export type PaymentAllocationInput = { invoiceId: string; amount: number };

export type ReceiveCustomerPaymentInput = {
  /** Paid by cheque: its details, for the cheque register. */
  money?: import('./money-book').MoneyChoice | null;
  companyId: string;
  customerId: string;
  date: string;
  amount: number;
  note: string;
  allocations: PaymentAllocationInput[];
};

/** Atomically records a customer payment and applies it across the invoices the owner chose —
 *  the payment, its allocations, each invoice's paid/status, and the customer balance all land
 *  together, so a customer who bought across several days on credit can pay the running total
 *  in one visit with a real receipt for it, instead of each invoice being hand-edited. */
export function receiveCustomerPayment(input: ReceiveCustomerPaymentInput) {
  return postJson<{ payment_id: string; applied_total: number }>('/api/sales/payments', input);
}

export type WriteOffInvoiceInput = {
  companyId: string;
  invoiceId: string;
  amount: number;
  reason: string;
  /** Blank means today — the database decides, rather than trusting the browser's clock. */
  date?: string;
};

/** Closes what a customer still owes on an invoice they settled by paying less. The invoice keeps
 *  its issued total and its recorded payments; the shortfall is written off separately, with a
 *  reason, and comes off the customer's balance. */
export function writeOffInvoiceBalance(input: WriteOffInvoiceInput) {
  return postJson<{ write_off_id: string; written_off: number; remaining_due: number; customer_balance: number | null }>(
    '/api/sales/write-off',
    input
  );
}

/** Atomically reverses a recorded payment — restores every invoice it touched to its prior paid
 *  amount and status and corrects the customer balance — for a payment entered wrong. */
export function deleteCustomerPayment(companyId: string, paymentId: string) {
  return deleteJson<{ ok: true }>('/api/sales/payments', { companyId, paymentId });
}

/** What the goods on one invoice cost, so the settle dialog can show what the sale made instead
 *  of only what was let go. Answers `cost_known: false` when any line has no recorded cost — the
 *  caller must then show no profit at all rather than treat the missing cost as zero. */
export function getInvoiceCost(companyId: string, invoiceId: string) {
  const params = new URLSearchParams({ companyId, invoiceId });
  return fetch(`/api/sales/invoice-cost?${params.toString()}`).then(async (res) => {
    if (!res.ok) throw new Error(`invoice-cost failed (${res.status})`);
    return (await res.json()) as InvoiceCost;
  });
}

/** Puts the e-way bill number the government's site gave back on a bill (blank takes it off). The
 *  vehicle goes in "Dispatched through" when that is empty. */
export function saveEwayBillNo(companyId: string, invoiceId: string, ewayBillNo: string, vehicleNo: string) {
  return postJson<{ ok: true; ewayBillNo: string | null; dispatchedThrough: string | null }>('/api/sales/eway-bill', { companyId, invoiceId, ewayBillNo, vehicleNo });
}
