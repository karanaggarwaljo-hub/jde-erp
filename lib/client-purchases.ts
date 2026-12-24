export type PurchaseItemInput = {
  supplier_unit_cost?: number;
  product_id: string | null;
  part_number: string;
  name: string;
  qty: number;
  unit_cost: number;
  line_total: number;
};

export type SavePurchaseInput = {
  /** Paid by cheque: its details, for the cheque register. */
  money?: import('./money-book').MoneyChoice | null;
  companyId: string;
  supplierId: string | null;
  supplierName: string;
  date: string;
  receivedAt: string;
  items: PurchaseItemInput[];
  total: number;
  paid: number;
  status: string;
  /** SHA-256 hash of the source invoice file — set when this purchase came from a scanned/
   *  imported file, so the server can reject the exact same file being recorded twice. */
  sourceFileHash?: string | null;
  /** The supplier's own number for this bill, as printed on it. Recording it is what lets the same
   *  bill be recognised if it is re-typed or re-photographed — the file hash only catches the
   *  identical file. Blank is allowed: plenty of small bills carry no number at all. */
  supplierInvoiceNo?: string | null;
  supplierInvoiceDate?: string | null;
  /** The GST on the bill, for the GST return: its rate (null when lines differ) and amount. The
   *  item costs and the total already include it (lib/purchase-gst.ts). */
  gstRate?: number | null;
  gstAmount?: number;
};

export type ReceivePurchaseStockInput = {
  companyId: string;
  poId: string;
  supplierName: string;
  receivedAt: string;
  items: Array<{ product_id: string | null; qty: number; unit_cost: number }>;
};

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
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

/** Atomically records a new purchase — PO header, line items, GRN, FIFO stock layers, and
 *  supplier balance — as one database transaction, instead of 5-9+ separate browser-initiated
 *  calls that could leave things half-done on failure. */
export function savePurchase(input: SavePurchaseInput) {
  return postJson<Record<string, unknown>>('/api/purchases/save', input);
}

/** Records a payment against one purchase order. The order's paid amount and the supplier's
 *  outstanding balance are updated together in a single database transaction; how much is still
 *  owing is decided there, not here. */
export function recordPurchasePayment(input: { reference: string; companyId: string; poId: string; amount: number; money?: import('./money-book').MoneyChoice | null }) {
  return postJson<Record<string, unknown>>('/api/purchases/pay', input);
}

/** Atomically marks a pre-existing pending purchase order received — GRN, FIFO stock layers,
 *  and status — as one database transaction. */
export function receivePurchaseStock(input: ReceivePurchaseStockInput) {
  return postJson<Record<string, unknown>>('/api/purchases/receive', input);
}
