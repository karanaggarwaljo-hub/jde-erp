import type { CounterSale } from '@/lib/counter-sale';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { BACKUP_TABLES, TABLES, isWritableTable, type TableName } from './schema';
import { photoExtension, ownPhotoPath, productPhotoPath, type PhotoSource } from '../part-photos';
export { isSupportedCatalogImageType } from '../part-photos';
import { shopDay } from '../logbook';
import { buildChequeForecast, forecastHistory, unregisteredOut, type ChequeForecast, type ForecastRows, type PendingSource } from '../cheque-forecast';
import type { ChequeRow } from '../cheques';
import type { StartFreshCounts } from '../start-fresh';
import { listingFitment, type PartFitmentResult } from '../part-fitment';
import { publicPhotos } from '../blog';
import { formatLabel } from '../blog-formats';
import type { SiteHit, VisitRow } from '../site-visits';
import { searchKeyFor, type ReferencePart, type ReferenceRecord } from '../reference-parts';
import { partType } from '../part-types';

export type { TableName };

/** Supabase/PostgREST errors are plain {message, details, hint, code} objects, not real Error
 *  instances — an `error instanceof Error` check silently swallows the real message. Duck-type
 *  instead so API routes can always return a real message to the client rather than a generic
 *  one (or, if uncaught, a response with no body at all — which crashes callers on `res.json()`
 *  with a raw "Unexpected end of JSON input" instead of anything actionable). */
/** True when Postgres deliberately rejected the operation with `raise exception` — a business
 *  rule the owner can act on ("Return quantity exceeds the remaining quantity for X"), not a
 *  fault. SQLSTATE P0001 is the code Postgres assigns those, which is exactly what separates a
 *  rule from a genuine failure: routes can answer 422 with the real sentence instead of a 500,
 *  which the browser deliberately replaces with "the ERP is temporarily unavailable". */
export function isBusinessRuleError(error: unknown): boolean {
  return Boolean(
    error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'P0001'
  );
}

export function dbErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return fallback;
}

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      throw new Error('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.');
    }
    client = createClient(url, serviceKey, { auth: { persistSession: false } });
  }
  return client;
}

function supaTable(table: TableName): string {
  return `jde_${table}`;
}

export function isKnownTable(name: string): name is TableName {
  return Object.hasOwn(TABLES, name);
}

export function isCompanyScoped(table: TableName): boolean {
  return Boolean(TABLES[table].companyScoped);
}

export { isWritableTable };

/**
 * The installation-wide default company, from `jde_companies.is_active`.
 *
 * NOT the company a logged-in person is working in — that is per person and per browser now; see
 * resolveRequestCompanyId in lib/company-context.ts, which is what routes should call. This is the
 * last resort behind it, and the only thing available to something with no session at all: the
 * nightly backup, the cron job, a server-side import.
 */
export async function getActiveCompanyId(): Promise<string | undefined> {
  const { data, error } = await getClient()
    .from(supaTable('companies'))
    .select('id')
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as { id: string } | null)?.id;
}

/** Server-only existence check; never returns another company's record. */
export async function companyExists(id: string): Promise<boolean> {
  const { data, error } = await getClient().from(supaTable('companies')).select('id').eq('id', id).maybeSingle();
  if (error) throw error;
  return data !== null;
}


/** Which single company's published catalog is shown on the public /catalog pages —
 *  deliberately separate from "active company" (which is which company an admin is
 *  currently working in, and can change while someone works on unrelated data), so
 *  switching companies in the ERP UI never changes what the public site shows. */
export async function setStorefrontCompany(id: string): Promise<Record<string, unknown> | undefined> {
  const { error } = await getClient().rpc('jde_set_storefront_company', { target_id: id });
  if (error) throw error;
  const { data, error: fetchError } = await getClient().from(supaTable('companies')).select('*').eq('id', id).maybeSingle();
  if (fetchError) throw fetchError;
  return (data as Record<string, unknown> | null) ?? undefined;
}

/** Server-only: the company currently flagged as the public storefront, or undefined
 *  if none is (in which case callers must show an honest empty catalog — never fall
 *  back to showing every company's published rows mixed together). */
export async function getStorefrontCompanyId(): Promise<string | undefined> {
  const { data, error } = await getClient()
    .from(supaTable('companies'))
    .select('id')
    .eq('is_storefront', true)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as { id: string } | null)?.id;
}

/** Every row a screen asks for, paged past Supabase's API row cap.
 *
 *  This used to be a single unpaginated `select('*')`, which the API silently truncates at its
 *  "Max rows" setting — 1000 by default. Nothing failed and nothing warned: the screen simply
 *  received the first thousand rows and drew its totals from those. On a Dashboard, that reads as
 *  a smaller business rather than as a missing page of data.
 *
 *  Today the largest per-company table is well under the cap, so this changes no figure now. It
 *  is here because the day it would have started lying is a day of ordinary trading, not an
 *  incident anybody would notice.
 *
 *  The first request asks for the true row count alongside the first page, so a table that fits —
 *  which is all of them at present — still costs exactly one round trip. Ordered by primary key
 *  so page boundaries are stable: without an explicit order Postgres promises nothing about the
 *  sequence two requests see, and a write landing between pages could shuffle a row across a
 *  boundary and have it dropped or counted twice. */
export async function listRows(table: TableName, companyId?: string): Promise<Array<Record<string, unknown>>> {
  const pageSize = 1000;
  const scoped = isCompanyScoped(table) && companyId;
  const primaryKey = TABLES[table].primaryKey;

  const page = (from: number, withCount: boolean) => {
    let query = getClient()
      .from(supaTable(table))
      .select('*', withCount ? { count: 'exact' } : undefined)
      .order(primaryKey, { ascending: true })
      .range(from, from + pageSize - 1);
    if (scoped) query = query.eq('company_id', companyId);
    return query;
  };

  const { data, error, count } = await page(0, true);
  if (error) throw error;
  const rows = (data as Array<Record<string, unknown>>) ?? [];
  // count is what the table really holds; rows.length is what the API was willing to hand over.
  const total = count ?? rows.length;

  while (rows.length < total) {
    const { data: more, error: pageError } = await page(rows.length, false);
    if (pageError) throw pageError;
    const next = (more as Array<Record<string, unknown>>) ?? [];
    // Stop only on a genuinely empty page. A short one is expected whenever the server's own cap
    // is below pageSize, and treating it as the end would hand back a partial table as a whole one.
    if (next.length === 0) break;
    rows.push(...next);
  }

  return rows;
}

/** Every row of a table, across all companies, fetched in pages.
 *
 *  `listRows` above deliberately does a single unpaginated `select('*')`, which is silently
 *  capped by Supabase's API "Max rows" setting (1000 by default) — fine for the screens that
 *  use it, which never approach that, but not fine for a backup: a snapshot that quietly stops
 *  at row 1000 looks complete and isn't. `jde_products` is already at 934 rows, so that cap is
 *  close, not theoretical. Pages explicitly with `.range()` until a short page comes back.
 *
 *  Ordered by primary key so the page boundaries are stable — without an explicit order,
 *  Postgres makes no promise that two `.range()` calls see rows in the same sequence, and a
 *  concurrent write between pages could shuffle a row across a boundary and drop or double it. */
export async function listAllRows(table: TableName): Promise<Array<Record<string, unknown>>> {
  const pageSize = 1000;
  const rows: Array<Record<string, unknown>> = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await getClient()
      .from(supaTable(table))
      .select('*')
      // BACKUP_TABLES, not TABLES: this is the function the backup job walks, and it has to page
      // tables that no screen reads. BACKUP_TABLES is a superset, so every table already handled
      // here resolves to exactly the same key it did before.
      .order(BACKUP_TABLES[table].primaryKey, { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = (data as Array<Record<string, unknown>>) ?? [];
    rows.push(...page);
    // Advance by what actually came back, and stop only on a genuinely empty page — never on a
    // short one. The server is free to return fewer rows than asked for (that "Max rows" setting
    // again, which an owner can lower), and treating a short page as the last page would end the
    // loop early and hand back a partial table that looks whole.
    if (page.length === 0) return rows;
    offset += page.length;
  }
}

export async function insertRow(table: TableName, row: Record<string, unknown>): Promise<Record<string, unknown>> {
  const def = TABLES[table];
  const primaryKeyValue = row[def.primaryKey] ?? randomUUID();
  let fullRow: Record<string, unknown> = { ...row, [def.primaryKey]: primaryKeyValue };

  if (def.companyScoped && !fullRow.company_id) {
    fullRow = { ...fullRow, company_id: (await getActiveCompanyId()) ?? null };
  }

  const { data, error } = await getClient().from(supaTable(table)).insert(fullRow).select().single();
  if (error) throw error;
  return data as Record<string, unknown>;
}

/**
 * Bulk import uses one PostgREST insert instead of one browser/API/auth/database round trip per
 * row. This is intentionally server-side only; callers still go through a protected API route.
 */
/** Parts imported from a file with a stock figure get that stock as an opening batch at their own
 *  cost (jde_open_import_layers), as a part added by hand does. Without it the stock had nothing
 *  behind it, so cost of goods, stock value and returns to a supplier went wrong. Returns how many
 *  batches were opened. */
/** Sets a part's stock to a counted figure, the difference worked out under a lock against the stock
 *  as it is now (jde_set_product_stock). Returns the change made. */
export async function setProductStock(companyId: string, productId: string, target: number, unitCost: number): Promise<number> {
  const { data, error } = await getClient().rpc('jde_set_product_stock', { p_company_id: companyId, p_product_id: productId, p_target: target, p_unit_cost: unitCost });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function openImportLayers(companyId: string, productIds: string[]): Promise<number> {
  if (productIds.length === 0) return 0;
  const { data, error } = await getClient().rpc('jde_open_import_layers', { p_company_id: companyId, p_product_ids: productIds });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function insertRows(table: TableName, rows: Record<string, unknown>[]): Promise<Record<string, unknown>[]> {
  if (rows.length === 0) return [];
  const def = TABLES[table];
  const fallbackCompanyId = def.companyScoped && rows.some((row) => !row.company_id)
    ? await getActiveCompanyId()
    : undefined;
  const fullRows = rows.map((row) => ({
    ...row,
    [def.primaryKey]: row[def.primaryKey] ?? randomUUID(),
    ...(def.companyScoped && !row.company_id ? { company_id: fallbackCompanyId ?? null } : {}),
  }));
  const { data, error } = await getClient().from(supaTable(table)).insert(fullRows).select();
  if (error) throw error;
  return (data as Record<string, unknown>[]) ?? [];
}

export async function updateRow(table: TableName, id: string, patch: Record<string, unknown>): Promise<Record<string, unknown> | undefined> {
  const def = TABLES[table];
  const safePatch = { ...patch };
  delete safePatch[def.primaryKey];

  if (Object.keys(safePatch).length > 0) {
    const { error } = await getClient().from(supaTable(table)).update(safePatch).eq(def.primaryKey, id);
    if (error) throw error;
  }
  const { data, error: fetchError } = await getClient().from(supaTable(table)).select('*').eq(def.primaryKey, id).maybeSingle();
  if (fetchError) throw fetchError;
  return (data as Record<string, unknown> | null) ?? undefined;
}

export async function deleteRow(table: TableName, id: string): Promise<void> {
  const def = TABLES[table];
  const { error } = await getClient().from(supaTable(table)).delete().eq(def.primaryKey, id);
  if (error) throw error;
}

/** Which company a specific row belongs to — the one thing a client-supplied id can't be trusted
 *  to say about itself. Used to check a caller's own company against a row they're trying to
 *  read/write by id, for the many endpoints (generic table PATCH/DELETE, stock adjust, FIFO)
 *  that take only a row id and never carried a company_id of their own to check against. */
/** One row by its primary key, or undefined. Used where a route has to know what a record looked
 *  like before it changes it — an audit entry that cannot say what a total WAS is half an entry. */
export async function getRow(table: TableName, id: string): Promise<Record<string, unknown> | undefined> {
  const { data, error } = await getClient()
    .from(supaTable(table)).select('*').eq(TABLES[table].primaryKey, id).maybeSingle();
  if (error) throw error;
  return (data as Record<string, unknown> | null) ?? undefined;
}

export async function getRowCompanyId(table: TableName, id: string): Promise<string | undefined> {
  const def = TABLES[table];
  if (!def.companyScoped) return undefined;
  const { data, error } = await getClient().from(supaTable(table)).select('company_id').eq(def.primaryKey, id).maybeSingle();
  if (error) throw error;
  return (data as { company_id: string } | null)?.company_id ?? undefined;
}

/** Opens a new FIFO cost batch for a product. When adjustStock is true (purchases, manual
 *  stock increases) this also atomically bumps current_stock; pass false when current_stock
 *  was already set some other way (new product with opening stock, historical backfill) so
 *  it isn't double-counted. */
export async function addStockLayer(
  productId: string, qty: number, unitCost: number, sourcePoId: string | null, adjustStock: boolean
): Promise<Record<string, unknown>> {
  const { data, error } = await getClient()
    .rpc('jde_add_stock_layer', { p_product_id: productId, p_qty: qty, p_unit_cost: unitCost, p_source_po_id: sourcePoId, p_adjust_stock: adjustStock })
    .single();
  if (error) throw error;
  return data as Record<string, unknown>;
}

/** Decrements current_stock and draws `qty` from the oldest open FIFO batches first. Pass
 *  invoiceItemId to record exactly what was drawn from where (so it can be reversed later via
 *  restoreStockForInvoiceItem); pass null for one-off manual adjustments with nothing to reverse. */
export async function consumeStockFifo(
  productId: string, qty: number, invoiceItemId: string | null
): Promise<Array<Record<string, unknown>>> {
  const { data, error } = await getClient()
    .rpc('jde_consume_stock_fifo', { p_product_id: productId, p_qty: qty, p_invoice_item_id: invoiceItemId });
  if (error) throw error;
  return (data as Array<Record<string, unknown>>) ?? [];
}

/** Reverses a prior consumeStockFifo call for one invoice line: hands the quantity back to the
 *  exact batches it was drawn from, restores current_stock, and clears the consumption records. */
export async function restoreStockForInvoiceItem(invoiceItemId: string): Promise<number> {
  const { data, error } = await getClient()
    .rpc('jde_restore_stock_layers_for_invoice_item', { p_invoice_item_id: invoiceItemId })
    .single();
  if (error) throw error;
  return Number((data as { restored_qty: number }).restored_qty);
}

/** Corrects the cost of the batch a product's displayed cost/margin is currently reading from —
 *  for editing the Cost Price field on its own, with no stock quantity change (which is why
 *  addStockLayer/consumeStockFifo wouldn't otherwise touch it). Returns null if the product has
 *  no open batch to correct (nothing to do; the static cost_price field is already the source of
 *  truth in that case, and gets updated by the normal product PATCH regardless). */
export async function correctOldestLayerCost(productId: string, newCost: number): Promise<Record<string, unknown> | null> {
  const { data, error } = await getClient()
    .rpc('jde_correct_oldest_layer_cost', { p_product_id: productId, p_new_cost: newCost })
    .maybeSingle();
  if (error) throw error;
  return (data as Record<string, unknown> | null) ?? null;
}

export type SalesInvoiceItemInput = {
  product_id: string | null;
  part_number: string;
  name: string;
  qty: number;
  unit_price: number;
  line_total: number;
};

export type SaveSalesInvoiceInput = {
  companyId: string;
  /** Only meaningful (and required) when isEdit is true — a create ignores this and the database
   *  generates the real id itself, since a client-guessed id can't safely account for every other
   *  company's existing invoices (the id column is globally unique, not scoped per company). */
  invoiceId: string | null;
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
};

/** Records a sale with no bill given, or changes one, in one transaction (jde_save_counter_sale,
 *  scripts/counter-sales.sql). The database gives a new one its CS- number. */
export async function saveCounterSale(companyId: string, saleId: string | null, sale: CounterSale): Promise<Record<string, unknown>> {
  const { data, error } = await getClient().rpc('jde_save_counter_sale', {
    p_company_id: companyId, p_sale_id: saleId, p_customer_id: sale.customerId, p_date: sale.date, p_items: sale.items,
    p_total: sale.total, p_paid: sale.paid, p_status: sale.status, p_mode: sale.mode,
    p_gst_percent: sale.gstPercent, p_gst_amount: sale.gstAmount,
  }).single();
  if (error) throw error;
  return data as Record<string, unknown>;
}

/** Changes a customer's name on the customer and on every bill, receipt, quotation and other record
 *  that carries it, in one transaction (jde_rename_customer, scripts/rename-customer.sql). */
export async function renameCustomer(companyId: string, customerId: string, name: string): Promise<{ name: string; bills: number; payments: number; quotations: number }> {
  const { data, error } = await getClient().rpc('jde_rename_customer', { p_company_id: companyId, p_customer_id: customerId, p_name: name });
  if (error) throw error;
  const moved = (data ?? {}) as Record<string, unknown>;
  return { name: String(moved.name ?? name), bills: Number(moved.bills) || 0, payments: Number(moved.payments) || 0, quotations: Number(moved.quotations) || 0 };
}

/** Atomically creates or edits a sales invoice — header, line items, FIFO stock
 *  consumption/restoration, and customer balance — as one database transaction (jde_save_sales_invoice),
 *  instead of the 6-10 separate browser-initiated calls the Sales page used to make, which could leave
 *  stock/balances/the invoice itself out of sync if one step failed partway through. */
/** Changes a saved bill's number, moving everything linked to it (jde_rename_invoice). Returns the
 *  number it now has. */
export async function renameSalesInvoice(companyId: string, invoiceId: string, newNumber: string): Promise<string> {
  const { data, error } = await getClient().rpc('jde_rename_invoice', { p_company_id: companyId, p_old_id: invoiceId, p_new_id: newNumber });
  if (error) throw error;
  return String(data);
}

export async function saveSalesInvoice(input: SaveSalesInvoiceInput): Promise<Record<string, unknown>> {
  const { data, error } = await getClient()
    .rpc('jde_save_sales_invoice', {
      p_company_id: input.companyId,
      p_invoice_id: input.invoiceId,
      p_is_edit: input.isEdit,
      p_customer_label: input.customerLabel,
      p_old_customer_id: input.oldCustomerId,
      p_new_customer_id: input.newCustomerId,
      p_old_outstanding: input.oldOutstanding,
      p_new_outstanding: input.newOutstanding,
      p_date: input.date,
      p_items: input.items,
      p_total: input.total,
      p_paid: input.paid,
      p_status: input.status,
      p_mode: input.mode,
      p_discount_percent: input.discountPercent,
      p_discount_amount: input.discountAmount,
      p_gst_percent: input.gstPercent,
      p_gst_amount: input.gstAmount,
      p_gst_mode: input.gstMode,
    })
    .single();
  if (error) throw error;
  return data as Record<string, unknown>;
}

/** Atomically deletes a sales invoice — restores FIFO stock for every line item, reverses the
 *  customer balance, then removes the items and the invoice — as one database transaction.
 *  jde_delete_sales_invoice itself refuses this once a payment has been recorded against the
 *  invoice (see scripts/customer-payments.sql) — delete/edit that payment first. Deliberately
 *  takes no `outstanding` amount: the function computes the real due amount from the invoice's
 *  own stored total/paid itself, rather than trusting a number a caller supplies — a client-
 *  controlled figure applied to a customer's balance was the actual, wrong prior design. */
export async function deleteSalesInvoice(companyId: string, invoiceId: string, customerId: string | null): Promise<void> {
  const { error } = await getClient().rpc('jde_delete_sales_invoice', {
    p_company_id: companyId,
    p_invoice_id: invoiceId,
    p_customer_id: customerId,
  });
  if (error) throw error;
}

/** Cancels a sales invoice through jde_cancel_sales_invoice (scripts/cancel-sales-invoice.sql): it keeps
 *  its number, marked cancelled with a copy of itself, while its stock comes back and the customer
 *  stops owing it — one transaction. */
export async function cancelSalesInvoice(companyId: string, invoiceId: string, customerId: string | null, reason: string): Promise<void> {
  const { error } = await getClient().rpc('jde_cancel_sales_invoice', {
    p_company_id: companyId,
    p_invoice_id: invoiceId,
    p_customer_id: customerId,
    p_reason: reason,
  });
  if (error) throw error;
}

export type PaymentAllocationInput = { invoiceId: string; amount: number };

export type ReceiveCustomerPaymentInput = {
  companyId: string;
  customerId: string;
  date: string;
  amount: number;
  note: string;
  /** Which invoices this payment settles, and how much of it goes to each. Must sum to exactly
   *  `amount` — jde_receive_customer_payment enforces this, so every rupee entered is always
   *  accounted for against a real invoice, never left floating as an unexplained credit. */
  allocations: PaymentAllocationInput[];
};

/** Atomically records one payment against a customer and applies it across the invoices the
 *  owner chose — the payment row, its per-invoice allocations, each invoice's paid/status, and
 *  the customer's running balance all land together (jde_receive_customer_payment), instead of
 *  hand-editing each invoice's paid amount separately with no record that the payment itself
 *  ever happened. This is what lets a customer who bought across several days on credit pay the
 *  running total in one visit, with a receipt to show for it. */
export async function receiveCustomerPayment(input: ReceiveCustomerPaymentInput): Promise<{ payment_id: string; applied_total: number }> {
  const { data, error } = await getClient()
    .rpc('jde_receive_customer_payment', {
      p_company_id: input.companyId,
      p_customer_id: input.customerId,
      p_date: input.date,
      p_amount: input.amount,
      p_note: input.note,
      p_allocations: input.allocations.map((line) => ({ invoice_id: line.invoiceId, amount: line.amount })),
    })
    .single();
  if (error) throw error;
  return data as { payment_id: string; applied_total: number };
}

export type CreateProductInput = {
  companyId: string;
  /** Every field the part carries. A blank `part_number` means "give it one" — the database picks
   *  the next free code for this company, which is the only place that can see them all. */
  product: Record<string, unknown>;
  openingQty: number;
  openingCost: number;
};

/** Atomically creates a part and its opening stock batch (jde_create_product).
 *
 *  These were two calls from the browser — insert the part, then open its batch — and a failure
 *  between them left a part whose stock count had no purchase history behind it, so every FIFO
 *  figure for it was guesswork. The part number is generated inside the same transaction from the
 *  true maximum, not from the length of whatever list the browser happened to have loaded: that
 *  was how five different parts came to share the code SP-239. */
export async function createProduct(input: CreateProductInput): Promise<Record<string, unknown>> {
  const { data, error } = await getClient()
    .rpc('jde_create_product', {
      p_company_id: input.companyId,
      p_product: input.product,
      p_opening_qty: input.openingQty,
      p_opening_cost: input.openingCost,
    })
    .single();
  if (error) throw error;
  return data as Record<string, unknown>;
}

/** Writes one audit entry. Deliberately a plain insert with no business logic of its own: the
 *  caller has already decided what happened and how to describe it. See lib/audit-log.ts for why
 *  this runs after the action rather than inside its transaction. */
export async function insertAuditRow(row: Record<string, unknown>): Promise<void> {
  const { error } = await getClient().from('jde_audit_log').insert(row);
  if (error) throw error;
}

export type PaySupplierInput = {
  companyId: string;
  supplierId: string;
  /** The day the money actually left, not the day it was typed in. */
  date: string;
  amount: number;
  note: string;
  /** One submission's own id, generated by the browser before the request goes out and reused on
   *  every retry of that same submission. The database returns the payment already recorded
   *  rather than recording a second one, so a double-click or a lost response cannot pay twice. */
  reference: string;
};

export type PaySupplierResult = { payment_id: string; applied_total: number; orders_paid: number };

/** Atomically records one payment to a supplier and spreads it across their unpaid purchase
 *  orders, oldest first — the payment row, its per-order allocations, each order's paid amount,
 *  and the supplier's running balance all land together (jde_pay_supplier).
 *
 *  The Suppliers screen used to do this from the browser: one PATCH per purchase order through
 *  the generic table route, then a separate balance adjustment. A connection failure partway
 *  through left orders marked paid while the payable was untouched, and there was no record of
 *  the payment itself — only its effects on other documents. This is the supplier-side mirror of
 *  receiveCustomerPayment above, which has always worked this way. */
export async function paySupplier(input: PaySupplierInput): Promise<PaySupplierResult> {
  const { data, error } = await getClient()
    .rpc('jde_pay_supplier', {
      p_company_id: input.companyId,
      p_supplier_id: input.supplierId,
      p_date: input.date,
      p_amount: input.amount,
      p_note: input.note,
      p_reference: input.reference,
    })
    .single();
  if (error) throw error;
  return data as PaySupplierResult;
}

/** One cheque's share of a payment made with several (jde_pay_supplier_in_parts). */
export type PaySupplierPart = PaySupplierResult & { part: number };

/** Records a payment made with several cheques: one supplier payment per cheque, all in one
 *  transaction, so either every cheque's payment is kept or none is. Part i carries the reference
 *  `<reference>:<i>`, so a retry returns the payments already recorded. */
export async function paySupplierInParts(input: Omit<PaySupplierInput, 'amount'> & { amounts: number[] }): Promise<PaySupplierPart[]> {
  const { data, error } = await getClient().rpc('jde_pay_supplier_in_parts', {
    p_company_id: input.companyId,
    p_supplier_id: input.supplierId,
    p_date: input.date,
    p_amounts: input.amounts,
    p_note: input.note,
    p_reference: input.reference,
  });
  if (error) throw error;
  return (data as PaySupplierPart[]) ?? [];
}

export type WriteOffInvoiceBalanceInput = {
  companyId: string;
  invoiceId: string;
  /** How much of what is still owing to forgive. The database refuses anything larger. */
  amount: number;
  reason: string;
  /** Blank means today in India — the database fills it in rather than trusting a browser clock. */
  date: string;
};

export type WriteOffResult = {
  write_off_id: string;
  written_off: number;
  remaining_due: number;
  customer_balance: number | null;
};

/** Atomically closes part or all of what a customer still owes on an invoice they settled by
 *  paying less than it was for. The invoice keeps the total it was issued for and its `paid`
 *  amount is left alone — only real money belongs there — while the shortfall is recorded in its
 *  own column, written to an audit row with its reason, and taken off the customer's balance
 *  (jde_write_off_invoice_balance). Splitting it out this way is what stops forgiven debt from
 *  being counted as cash received in every report and digest that reads `paid`. */
export async function writeOffInvoiceBalance(input: WriteOffInvoiceBalanceInput): Promise<WriteOffResult> {
  const { data, error } = await getClient()
    .rpc('jde_write_off_invoice_balance', {
      p_company_id: input.companyId,
      p_invoice_id: input.invoiceId,
      p_amount: input.amount,
      p_reason: input.reason,
      p_date: input.date,
    })
    .single();
  if (error) throw error;
  return data as WriteOffResult;
}

export type InvoiceCostRows = {
  items: Array<{ id: string }>;
  consumptions: Array<{ invoice_item_id: string; qty: number; unit_cost: number }>;
};

/** The lines of one invoice and the FIFO draws recorded against them — the raw material for
 *  working out what a sale actually made (lib/invoice-profit.ts).
 *
 *  Fetched per invoice rather than by handing the browser the whole jde_stock_consumptions
 *  table: that table gains a row for every line of every sale ever made, so loading it into a
 *  screen to answer a question about one invoice gets slower every month the business trades.
 *  Both reads are pinned to the company, so an invoice id guessed from another company's
 *  numbering returns nothing rather than its costs. */
export async function getInvoiceCostRows(companyId: string, invoiceId: string): Promise<InvoiceCostRows> {
  const client = getClient();
  const { data: items, error: itemsError } = await client
    .from(supaTable('invoice_items'))
    .select('id')
    .eq('company_id', companyId)
    .eq('invoice_id', invoiceId);
  if (itemsError) throw itemsError;

  const rows = (items as Array<{ id: string }> | null) ?? [];
  if (rows.length === 0) return { items: [], consumptions: [] };

  const { data: consumptions, error: consumptionsError } = await client
    .from(supaTable('stock_consumptions'))
    .select('invoice_item_id, qty, unit_cost')
    .eq('company_id', companyId)
    .in('invoice_item_id', rows.map((row) => row.id));
  if (consumptionsError) throw consumptionsError;

  return {
    items: rows,
    consumptions: (consumptions as InvoiceCostRows['consumptions'] | null) ?? [],
  };
}

/** Atomically reverses a recorded payment — puts every invoice it was applied to back to its
 *  prior paid amount and status, corrects the customer's balance by the same total, then removes
 *  the payment and its allocations. Used when a payment was entered wrong, not for a genuine
 *  refund (which is a business decision belonging to a real transaction, not an undo button). */
export async function deleteCustomerPayment(companyId: string, paymentId: string): Promise<void> {
  const { error } = await getClient().rpc('jde_delete_customer_payment', {
    p_company_id: companyId,
    p_payment_id: paymentId,
  });
  if (error) throw error;
}

export type PurchaseItemInput = {
  product_id: string | null;
  part_number: string;
  name: string;
  qty: number;
  unit_cost: number;
  line_total: number;
};

export type SavePurchaseInput = {
  companyId: string;
  supplierId: string | null;
  supplierName: string;
  date: string;
  receivedAt: string;
  items: PurchaseItemInput[];
  total: number;
  paid: number;
  status: string;
  /** SHA-256 hash of the source invoice file, when this purchase came from a scanned/imported
   *  file — null for manual entry. jde_save_purchase rejects a second purchase with the same
   *  (company, hash) pair, so the exact same invoice file can never be recorded twice. */
  sourceFileHash?: string | null;
  /** The supplier's own number for this bill, as printed on it. Recording it is what lets the same
   *  bill be recognised if it is re-typed or re-photographed — the file hash only catches the
   *  identical file. Blank is allowed: plenty of small bills carry no number at all. */
  supplierInvoiceNo?: string | null;
  supplierInvoiceDate?: string | null;
};

/** Atomically records a new purchase — PO header, line items, GRN, FIFO stock layers, and
 *  supplier balance — as one database transaction (jde_save_purchase), instead of the 5-9+
 *  separate browser-initiated calls the Purchases page used to make. The PO/GRN ids are generated
 *  inside the function itself (from the true max across every company, not just the caller's
 *  possibly-stale/company-scoped view) — the caller reads the real id off the returned row rather
 *  than guessing one, since the id column is globally unique across all companies. */
export async function savePurchase(input: SavePurchaseInput): Promise<Record<string, unknown>> {
  const { data, error } = await getClient()
    .rpc('jde_save_purchase', {
      p_company_id: input.companyId,
      p_supplier_id: input.supplierId,
      p_supplier_name: input.supplierName,
      p_date: input.date,
      p_received_at: input.receivedAt,
      p_items: input.items,
      p_total: input.total,
      p_paid: input.paid,
      p_status: input.status,
      p_source_file_hash: input.sourceFileHash ?? null,
      p_supplier_invoice_no: input.supplierInvoiceNo ?? null,
      p_supplier_invoice_date: input.supplierInvoiceDate ?? null,
    })
    .single();
  if (error) throw error;
  return data as Record<string, unknown>;
}

/** Records the GST on a purchase (its rate and amount), for the GST return. Kept out of
 *  jde_save_purchase so that function's signature stays as it is: the total and the stock costs,
 *  which are what money and stock depend on, are already saved by then, and already include it. */
export async function setPurchaseGst(companyId: string, poId: string, gstRate: number | null, gstAmount: number): Promise<void> {
  const { error } = await getClient()
    .from('jde_purchase_orders')
    .update({ gst_rate: gstRate, gst_amount: gstAmount })
    .eq('company_id', companyId)
    .eq('id', poId);
  if (error) throw error;
}

export type RecordPurchasePaymentInput = {
  companyId: string;
  poId: string;
  amount: number;
};

/** Atomically records a payment against one purchase order: the amount paid on the order and the
 *  supplier's outstanding payable move together inside jde_record_purchase_payment, so they can
 *  never disagree. The database is the sole judge of how much is still owing — it locks the order
 *  and rejects a payment larger than the balance, an amount of zero or less, and an order that is
 *  already settled, rather than trusting whatever the browser calculated. */
export async function recordPurchasePayment(input: RecordPurchasePaymentInput): Promise<Record<string, unknown>> {
  const { data, error } = await getClient()
    .rpc('jde_record_purchase_payment', {
      p_company_id: input.companyId,
      p_po_id: input.poId,
      p_amount: input.amount,
    })
    .single();
  if (error) throw error;
  return data as Record<string, unknown>;
}

/** Server-only: the id of the purchase already recorded from this exact invoice file, if any —
 *  used to reject a re-scan of a file that's already been recorded before spending an AI call on
 *  it, not just at final save time. Returns undefined when this file hasn't been recorded yet. */
export async function findPurchaseByFileHash(companyId: string, fileHash: string): Promise<string | undefined> {
  const { data, error } = await getClient()
    .from(supaTable('purchase_orders'))
    .select('id')
    .eq('company_id', companyId)
    .eq('source_file_hash', fileHash)
    .maybeSingle();
  if (error) throw error;
  return (data as { id: string } | null)?.id;
}

export type ReceivePurchaseStockInput = {
  companyId: string;
  poId: string;
  supplierName: string;
  receivedAt: string;
  items: Array<{ product_id: string | null; qty: number; unit_cost: number }>;
};

/** Atomically marks a pre-existing pending purchase order received — GRN, FIFO stock layers, and
 *  status — as one database transaction. For purchases created through this app's own "Record
 *  Purchase" / file-import flows (which use savePurchase above and are already 'received'
 *  immediately); this path exists for older/externally-created pending POs. The GRN id is
 *  generated inside the function itself, same reasoning as savePurchase above. */
export async function receivePurchaseStock(input: ReceivePurchaseStockInput): Promise<Record<string, unknown>> {
  const { data, error } = await getClient()
    .rpc('jde_receive_purchase_stock', {
      p_company_id: input.companyId,
      p_po_id: input.poId,
      p_supplier_name: input.supplierName,
      p_received_at: input.receivedAt,
      p_items: input.items,
    })
    .single();
  if (error) throw error;
  return data as Record<string, unknown>;
}

export type CreateExpenseInput = {
  companyId: string;
  category: string;
  description: string;
  amount: number;
  date: string;
  paidBy: string;
  mode: string;
};

/** Records a new expense with a server-generated id (jde_create_expense) — same reasoning as
 *  savePurchase/saveSalesInvoice above: the id is globally unique across every company, so it's
 *  generated from the true full-table state inside the function, not guessed client-side from
 *  whichever company's rows happen to already be loaded in the browser. */
export async function createExpense(input: CreateExpenseInput): Promise<Record<string, unknown>> {
  const { data, error } = await getClient()
    .rpc('jde_create_expense', {
      p_company_id: input.companyId,
      p_category: input.category,
      p_description: input.description,
      p_amount: input.amount,
      p_date: input.date,
      p_paid_by: input.paidBy,
      p_mode: input.mode,
    })
    .single();
  if (error) throw error;
  return data as Record<string, unknown>;
}

/** `currentCompanyId` is the company the person asking is working in right now. Deleting that one
 *  is refused: every screen they have open is reading it, and they would be left pointed at a
 *  company that no longer exists. This used to test the installation-wide `is_active` flag, which
 *  answered the same question only while everyone shared one company. */
export async function deleteCompany(id: string, currentCompanyId?: string): Promise<{ error: string } | { ok: true }> {
  const companies = (await listRows('companies')) as Array<{ id: string }>;
  const target = companies.find((c) => c.id === id);
  if (!target) return { error: 'Company not found.' };
  if (companies.length <= 1) return { error: 'At least one company must remain.' };
  if (id === currentCompanyId) return { error: 'Switch to another company before deleting this one.' };

  const { error } = await getClient().rpc('jde_delete_company', { target_id: id });
  if (error) throw error;
  return { ok: true };
}

export type StaffUserRecord = { email: string; company_id: string | null; name: string | null; role: string; status: string };

/** Server-only, looked up by email alone — jde_users' primary key IS the email column (see
 *  lib/db/schema.ts), not an (email, company_id) composite, so this must never filter by the
 *  currently-active company (an unrelated, shared, mutable global — see activateCompany above).
 *  This is the authorization half of login: a valid Supabase Auth identity is necessary but not
 *  sufficient to use this ERP — it must also have a row here with status 'active'. */
export async function getUserRecord(email: string): Promise<StaffUserRecord | undefined> {
  const { data, error } = await getClient()
    .from(supaTable('users'))
    .select('*')
    .eq('email', email)
    .maybeSingle();
  if (error) throw error;
  return (data as StaffUserRecord | null) ?? undefined;
}

/** Sends a real Supabase Auth invite email (service-role/admin action, so it lives here
 *  alongside this file's one Supabase client rather than a separate ad hoc one) so a new
 *  teammate can set their own password. The jde_users row itself (status: 'invited') is
 *  created separately by the caller once this succeeds — matching the existing Settings
 *  "Invite User" flow, just now backed by a real credential instead of a bare row. */
export async function inviteStaffUser(email: string, name: string, redirectTo: string): Promise<void> {
  const { error } = await getClient().auth.admin.inviteUserByEmail(email, {
    data: { full_name: name },
    redirectTo,
  });
  if (error) throw error;
}

/** Columns safe to show a public website visitor — never cost price, stock, supplier data,
 *  internal notes, or any draft/review-workflow field, regardless of what gets added to
 *  jde_catalog_products later for the admin workflow. */
const PUBLIC_CATALOG_COLUMNS =
  'id, title, description, category, brand, part_number, oem_number, compatibility, price, availability, image_url, published_at';

/** Server-only: every published catalog row for the storefront company, safe columns only. Used
 *  exclusively by the public /catalog pages — never by the admin UI, which reads catalog_products
 *  via the generic /api/local table route instead (and so sees every column, as an authenticated
 *  admin should). Scoped to whichever company is flagged is_storefront: this app's Supabase
 *  project holds more than one company's data, and without this filter every company's published
 *  listings would show mixed together on the one public, JD-Enterprises-branded site. No company
 *  flagged → an honest empty catalog, never a fallback to showing everything. */
export async function listPublishedCatalogProducts(): Promise<Array<Record<string, unknown>>> {
  const companyId = await getStorefrontCompanyId();
  if (!companyId) return [];
  const { data, error } = await getClient()
    .from(supaTable('catalog_products'))
    .select(`${PUBLIC_CATALOG_COLUMNS}, erp_product_id`)
    .eq('publication_status', 'published')
    .eq('company_id', companyId)
    .order('published_at', { ascending: false });
  if (error) throw error;
  return withPartNumbers(companyId, (data as Array<Record<string, unknown>>) ?? []);
}

/**
 * Each listing with the other numbers its part in Stock is known by (lib/part-numbers.ts), read live
 * so the website can never disagree with Stock, and so a customer searching any of them finds it.
 * Numbers printed on a box are public; the part's id used to look them up is taken back out.
 */
async function withPartNumbers(companyId: string, rows: Array<Record<string, unknown>>): Promise<Array<Record<string, unknown>>> {
  const ids = Array.from(new Set(rows.map((row) => String(row.erp_product_id ?? '')).filter(Boolean)));
  const numbers = new Map<string, string[]>();
  if (ids.length > 0) {
    const { data, error } = await getClient()
      .from(supaTable('products'))
      .select('id, other_numbers')
      .eq('company_id', companyId)
      .in('id', ids);
    if (error) throw error;
    for (const part of (data as Array<{ id: string; other_numbers: string[] | null }>) ?? []) {
      numbers.set(part.id, part.other_numbers ?? []);
    }
  }
  return rows.map(({ erp_product_id: productId, ...row }) => ({ ...row, other_numbers: numbers.get(String(productId ?? '')) ?? [] }));
}

/** What anyone on the internet may see of a blog post. Drafts, the owner's "check before
 *  publishing" notes, the topic and which AI wrote it never leave the ERP. image_prompts is read
 *  only to be turned into its uploaded photos (lib/blog.ts publicPhotos) and is never returned:
 *  the photo prompts themselves stay in the ERP. */
const PUBLIC_BLOG_LIST_COLUMNS = 'slug, title, summary, machine, format, tags, published_at, updated_at';
const PUBLIC_BLOG_POST_COLUMNS = `${PUBLIC_BLOG_LIST_COLUMNS}, body, faq`;

/** A post row with its photo slots replaced by the photos the public may see, and the name of its
 *  format (lib/blog-formats.ts) for the website to show: "Checklist", "Myths and facts". */
function withPublicPhotos(row: Record<string, unknown>, { inline }: { inline: boolean }): Record<string, unknown> {
  const { image_prompts: slots, ...rest } = row;
  const { cover, photos } = publicPhotos(slots);
  const shown = { ...rest, format_label: formatLabel(rest.format) };
  return inline ? { ...shown, cover, photos } : { ...shown, cover };
}

/** Server-only: every live blog post of the storefront company (published, and its go-live time
 *  passed), newest first, without the article text. Scoped like listPublishedCatalogProducts: the
 *  storefront company only. */
export async function listPublishedBlogPosts(): Promise<Array<Record<string, unknown>>> {
  const companyId = await getStorefrontCompanyId();
  if (!companyId) return [];
  const { data, error } = await getClient()
    .from(supaTable('blog_posts'))
    .select(`${PUBLIC_BLOG_LIST_COLUMNS}, image_prompts`)
    .eq('company_id', companyId)
    .eq('status', 'published')
    // A post scheduled for later (lib/blog.ts postState) stays out until its time comes.
    .lte('published_at', new Date().toISOString())
    .order('published_at', { ascending: false });
  if (error) throw error;
  return ((data as Array<Record<string, unknown>>) ?? []).map((row) => withPublicPhotos(row, { inline: false }));
}

/** Server-only: one published post of the storefront company by its web address, with its text. */
export async function getPublishedBlogPost(slug: string): Promise<Record<string, unknown> | undefined> {
  const companyId = await getStorefrontCompanyId();
  if (!companyId || !slug) return undefined;
  const { data, error } = await getClient()
    .from(supaTable('blog_posts'))
    .select(`${PUBLIC_BLOG_POST_COLUMNS}, image_prompts`)
    .eq('company_id', companyId)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return data ? withPublicPhotos(data as Record<string, unknown>, { inline: true }) : undefined;
}

/** Server-only: a single published catalog row, safe columns only, plus company_id — the detail
 *  page (a Server Component) uses company_id to look up that company's quote-request contact
 *  info via getCompanyPublicContact, but never renders the id itself into the page. Scoped to the
 *  storefront company for the same reason as listPublishedCatalogProducts — a product id alone
 *  isn't enough to guarantee it belongs to the company whose site is being browsed. */
export async function getPublishedCatalogProduct(id: string): Promise<Record<string, unknown> | undefined> {
  const companyId = await getStorefrontCompanyId();
  if (!companyId) return undefined;
  const { data, error } = await getClient()
    .from(supaTable('catalog_products'))
    .select(`${PUBLIC_CATALOG_COLUMNS}, company_id, erp_product_id`)
    .eq('id', id)
    .eq('publication_status', 'published')
    .eq('company_id', companyId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return undefined;
  const [row] = await withPartNumbers(companyId, [data as Record<string, unknown>]);
  return row;
}

export type CatalogLeadInput = {
  catalogProductId: string;
  partTitle: string;
  partNumber: string;
  customerName: string;
  customerPhone: string;
  quantity?: number | null;
  machineModel?: string | null;
  message?: string | null;
};

/** Server-only, insert-only: records a Request-a-Quote submission from the public catalog.
 *  Deliberately not the generic /api/local admin CRUD layer (that route has no auth at all, so
 *  routing public writes through it would let anyone list every company's leads by guessing a
 *  company_id — a strictly worse information-disclosure surface than exists today). company_id
 *  always comes from the storefront flag, never from the caller, since an anonymous request body
 *  is not a trustworthy source for which company's data it should land under. */
export async function insertCatalogLead(input: CatalogLeadInput): Promise<void> {
  const companyId = await getStorefrontCompanyId();
  if (!companyId) throw new Error('No public catalog is configured right now.');
  const { error } = await getClient().from(supaTable('catalog_leads')).insert({
    company_id: companyId,
    catalog_product_id: input.catalogProductId,
    part_title: input.partTitle,
    part_number: input.partNumber,
    customer_name: input.customerName,
    customer_phone: input.customerPhone,
    quantity: input.quantity ?? null,
    machine_model: input.machineModel ?? null,
    message: input.message ?? null,
    source: 'catalog_website',
    status: 'new',
  });
  if (error) throw error;
}

/** Server-only: how many quote requests reached the storefront company recently, from this
 *  mobile number in the last hour and from everyone in the last ten minutes, for the spam limit in
 *  lib/catalog-rfq.ts. Counts only, never the rows. */
export async function countRecentCatalogLeads(customerPhone: string, now: number = Date.now()): Promise<{ samePhoneLastHour: number; allLastTenMinutes: number }> {
  const companyId = await getStorefrontCompanyId();
  if (!companyId) return { samePhoneLastHour: 0, allLastTenMinutes: 0 };
  const table = supaTable('catalog_leads');
  const since = (minutes: number) => new Date(now - minutes * 60 * 1000).toISOString();
  const [phone, all] = await Promise.all([
    getClient().from(table).select('id', { count: 'exact', head: true }).eq('company_id', companyId).eq('customer_phone', customerPhone).gte('created_at', since(60)),
    getClient().from(table).select('id', { count: 'exact', head: true }).eq('company_id', companyId).gte('created_at', since(10)),
  ]);
  if (phone.error) throw phone.error;
  if (all.error) throw all.error;
  return { samePhoneLastHour: phone.count ?? 0, allLastTenMinutes: all.count ?? 0 };
}

/** Server-only: how many catalogue events were noted in the last hour, for the limit in
 *  lib/catalog-event.ts. A count only. */
export async function countRecentCatalogEvents(now: number = Date.now()): Promise<number> {
  const companyId = await getStorefrontCompanyId();
  if (!companyId) return 0;
  const { count, error } = await getClient().from(supaTable('catalog_events')).select('id', { count: 'exact', head: true })
    .eq('company_id', companyId).gte('created_at', new Date(now - 60 * 60 * 1000).toISOString());
  if (error) throw error;
  return count ?? 0;
}

export type CatalogEventInput = {
  eventType: 'search' | 'view';
  catalogProductId?: string | null;
  query?: string | null;
  zeroResults?: boolean | null;
};

/** Server-only, insert-only, fire-and-forget from the caller's perspective: basic catalog usage
 *  analytics (search terms incl. zero-result, product views). Same "never trust a client-supplied
 *  company_id" rule as insertCatalogLead. RFQ counts are derived from catalog_leads directly
 *  rather than logged here too, so there's one write and one source of truth per customer action. */
export async function logCatalogEvent(input: CatalogEventInput): Promise<void> {
  const companyId = await getStorefrontCompanyId();
  if (!companyId) return;
  const { error } = await getClient().from(supaTable('catalog_events')).insert({
    company_id: companyId,
    event_type: input.eventType,
    catalog_product_id: input.catalogProductId ?? null,
    query: input.query ?? null,
    zero_results: input.zeroResults ?? null,
  });
  if (error) throw error;
}

/* ---------------------------------------------------------------------------------------------
 * Website visits (lib/site-visits.ts, scripts/site-visits.sql)
 * ------------------------------------------------------------------------------------------- */

/** The most different rows of visit counts kept for one day; the busiest real day so far had 29. */
const SITE_ROWS_PER_DAY = 2000;

/** Server-only: adds one to a page's count for the day, for the storefront company, the one the
 *  website shows. Like logCatalogEvent, the company is never taken from the request. */
export async function recordSiteHit(hit: SiteHit, day: string): Promise<void> {
  const companyId = await getStorefrontCompanyId();
  if (!companyId) return;
  // Each page, kind and source is one row a day, so a real day is a few hundred rows at most. Past
  // that it is somebody making up addresses, and the counting stops until tomorrow.
  const { count, error: countError } = await getClient().from('jde_site_visits').select('path', { count: 'exact', head: true }).eq('company_id', companyId).eq('day', day);
  if (countError) throw countError;
  if ((count ?? 0) >= SITE_ROWS_PER_DAY) return;
  const { error } = await getClient().rpc('jde_site_hit', { p_company: companyId, p_day: day, p_path: hit.path, p_kind: hit.kind, p_source: hit.source });
  if (error) throw error;
}

/** Server-only: a company's visit counts from `from` to `to` (India days, inclusive), every row,
 *  paged past the API's 1,000-row cap in a stable order. */
export async function listSiteVisits(companyId: string, from: string, to: string): Promise<VisitRow[]> {
  const pageSize = 1000;
  const rows: VisitRow[] = [];
  for (;;) {
    const { data, error } = await getClient()
      .from('jde_site_visits')
      .select('day, path, kind, source, count')
      .eq('company_id', companyId)
      .gte('day', from)
      .lte('day', to)
      .order('day').order('path').order('kind').order('source')
      .range(rows.length, rows.length + pageSize - 1);
    if (error) throw error;
    const page = (data as VisitRow[]) ?? [];
    rows.push(...page);
    // Only an empty page ends it: the server may cap a page below pageSize (see listRows).
    if (page.length === 0) return rows;
  }
}

/** Server-only: the names to show beside visit counts: blog post titles by web address, and the
 *  website's product names by the id in their address (jde_catalog_products, which the website's
 *  catalogue feed is read from). */
export async function siteVisitNames(companyId: string): Promise<{ postTitles: Map<string, string>; productTitles: Map<string, string> }> {
  const [posts, products] = await Promise.all([
    getClient().from(supaTable('blog_posts')).select('slug, title').eq('company_id', companyId),
    getClient().from(supaTable('catalog_products')).select('id, title').eq('company_id', companyId),
  ]);
  if (posts.error) throw posts.error;
  if (products.error) throw products.error;
  return {
    postTitles: new Map(((posts.data as Array<{ slug: string; title: string }>) ?? []).map((row) => [row.slug, row.title])),
    productTitles: new Map(((products.data as Array<{ id: string; title: string }>) ?? []).map((row) => [String(row.id), row.title])),
  };
}

/** Server-only: the minimal public contact info for one company, for the website's "Request a
 *  Quote" link. Returns undefined fields rather than throwing when a company has none set. */
export async function getCompanyPublicContact(companyId: string): Promise<{ contact_email: string | null; contact_phone: string | null } | undefined> {
  const { data, error } = await getClient()
    .from(supaTable('companies'))
    .select('contact_email, contact_phone')
    .eq('id', companyId)
    .maybeSingle();
  if (error) throw error;
  return (data as { contact_email: string | null; contact_phone: string | null } | null) ?? undefined;
}

const CATALOG_IMAGE_BUCKET = 'jde-catalog-images';

/** Store first, then switch the database pointer. A failed save cannot
 * overwrite the picture already shown on the website. */
export async function uploadProductPhoto(source: PhotoSource, base64: string, mimeType: string) {
  const path = productPhotoPath(source, mimeType);
  const bucket = getClient().storage.from(CATALOG_IMAGE_BUCKET);
  const { error } = await bucket.upload(path, Buffer.from(base64, 'base64'), { contentType: mimeType, upsert: false });
  if (error) throw error;
  return { url: bucket.getPublicUrl(path).data.publicUrl, path };
}

/** Where daily database snapshots live. Deliberately a PRIVATE bucket, unlike jde-catalog-images
 *  next to it — a snapshot is every row of every table, so a public URL would be the whole
 *  business readable by anyone who guessed a filename. Nothing here is ever served directly;
 *  downloads go through a short-lived signed URL minted for an owner who already authenticated. */
const BACKUP_BUCKET = 'jde-backups';

/** `created_at` is whatever Storage recorded, which its own types allow to be null — callers
 *  decide what to do about that rather than having a made-up timestamp handed to them. */
export type StoredBackup = { name: string; size_bytes: number; created_at: string | null };

export async function listBackupObjects(): Promise<StoredBackup[]> {
  const { data, error } = await getClient()
    .storage.from(BACKUP_BUCKET)
    .list('', { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });
  if (error) throw error;
  return (data ?? [])
    // Supabase returns a zero-byte `.emptyFolderPlaceholder` entry for an empty bucket, and any
    // sub-prefix would appear as a metadata-less row — both are filtered out by this check.
    .filter((object) => object.name.endsWith('.json') && object.metadata)
    .map((object) => ({
      name: object.name,
      size_bytes: Number(object.metadata?.size ?? 0),
      created_at: object.created_at,
    }));
}

export async function uploadBackupObject(name: string, contents: string): Promise<void> {
  const { error } = await getClient()
    .storage.from(BACKUP_BUCKET)
    .upload(name, contents, { contentType: 'application/json', upsert: true });
  if (error) throw error;
}

export async function removeBackupObjects(names: string[]): Promise<void> {
  if (names.length === 0) return;
  const { error } = await getClient().storage.from(BACKUP_BUCKET).remove(names);
  if (error) throw error;
}

/** A one-off URL the browser can download a snapshot from, valid for `expiresInSeconds`.
 *  Short-lived on purpose: the URL itself is the only credential once it exists, so it should
 *  outlive the click that created it by as little as possible. */
export async function createBackupSignedUrl(name: string, expiresInSeconds: number): Promise<string> {
  const { data, error } = await getClient()
    .storage.from(BACKUP_BUCKET)
    .createSignedUrl(name, expiresInSeconds, { download: name });
  if (error) throw error;
  return data.signedUrl;
}

/* ---------------------------------------------------------------------------------------------
 * AI result cache
 *
 * Deliberately NOT registered in lib/db/schema.ts's TABLES map. That map drives the generic
 * /api/local/[table] CRUD routes the browser talks to; this table is server-internal bookkeeping
 * and has no business being reachable from a page.
 * ------------------------------------------------------------------------------------------- */

export type AiCacheRow = {
  payload: unknown;
  fingerprint: string;
  generated_at: string;
  day_ist: string;
  runs_on_day: number;
};

/** The business day in Asia/Kolkata, as YYYY-MM-DD. The daily allowance resets on the owner's
 *  own day, not on UTC midnight — which in India falls at 5:30am, mid-morning. */
export function businessDayIst(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export async function readAiCache(companyId: string, feature: string, variant = ''): Promise<AiCacheRow | undefined> {
  const { data, error } = await getClient()
    .from('jde_ai_cache')
    .select('payload, fingerprint, generated_at, day_ist, runs_on_day')
    .eq('company_id', companyId)
    .eq('feature', feature)
    .eq('variant', variant)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as AiCacheRow | null) ?? undefined;
}

/** Records a freshly generated result and counts it against today's allowance. Called only after
 *  a generation actually succeeded, so a failed or unreachable AI never burns an attempt. */
export async function writeAiCache(
  companyId: string,
  feature: string,
  variant: string,
  fingerprint: string,
  payload: unknown
): Promise<AiCacheRow> {
  const today = businessDayIst();
  const existing = await readAiCache(companyId, feature, variant);
  const runsOnDay = existing && existing.day_ist === today ? existing.runs_on_day + 1 : 1;

  const { data, error } = await getClient()
    .from('jde_ai_cache')
    .upsert(
      {
        company_id: companyId,
        feature,
        variant,
        fingerprint,
        payload,
        generated_at: new Date().toISOString(),
        day_ist: today,
        runs_on_day: runsOnDay,
      },
      { onConflict: 'company_id,feature,variant' }
    )
    .select('payload, fingerprint, generated_at, day_ist, runs_on_day')
    .single();
  if (error) throw new Error(error.message);
  return data as AiCacheRow;
}

/**
 * Every transaction row the day book needs, for one company over one date range.
 *
 * Read here rather than through listRows because half of these tables are deliberately not in
 * TABLES — supplier payments, their allocations and the settlement audit trail are not published
 * to the browser at all (see lib/db/schema.ts), and listRows would not know their primary key.
 * The day book still has to show them, so it asks the server, which is also what keeps ten table
 * reads down to one round trip from the screen.
 *
 * Ranges are inclusive at both ends. Returns carry only a created_at, so those are widened by a
 * day on each side and the exact Indian calendar date is settled in lib/daybook.ts — a credit note
 * written at 8pm IST is stored as the next day in UTC, and filtering the raw timestamp would drop
 * it from the day it belongs to.
 */
export type DayBookRowSets = {
  invoices: Array<Record<string, unknown>>;
  paymentAllocations: Array<Record<string, unknown>>;
  receipts: Array<Record<string, unknown>>;
  purchases: Array<Record<string, unknown>>;
  supplierPaymentAllocations: Array<Record<string, unknown>>;
  supplierPayments: Array<Record<string, unknown>>;
  expenses: Array<Record<string, unknown>>;
  salesReturns: Array<Record<string, unknown>>;
  purchaseReturns: Array<Record<string, unknown>>;
  settlements: Array<Record<string, unknown>>;
};

function shiftDays(isoDate: string, days: number): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Date(parsed.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

export async function getDayBookRows(companyId: string, from: string, to: string): Promise<DayBookRowSets> {
  const client = getClient();
  const byDate = (table: string, column = 'date') => {
    let query = client.from(table).select('*').eq('company_id', companyId);
    if (from) query = query.gte(column, from);
    if (to) query = query.lte(column, to);
    return query;
  };
  // A day either side, then narrowed exactly once the timestamp is read in Indian time.
  const byCreatedAt = (table: string) => {
    let query = client.from(table).select('*').eq('company_id', companyId);
    if (from) query = query.gte('created_at', `${shiftDays(from, -1)}T00:00:00Z`);
    if (to) query = query.lte('created_at', `${shiftDays(to, 1)}T23:59:59Z`);
    return query;
  };

  const [
    invoices, receipts, purchases, supplierPayments, expenses, salesReturns, purchaseReturns, settlements,
  ] = await Promise.all([
    byDate('jde_invoices'),
    byDate('jde_payments_received'),
    byDate('jde_purchase_orders'),
    byDate('jde_supplier_payments'),
    byDate('jde_expenses'),
    byCreatedAt('jde_sales_returns'),
    byCreatedAt('jde_purchase_returns'),
    byDate('jde_invoice_writeoffs'),
  ]);

  for (const result of [invoices, receipts, purchases, supplierPayments, expenses, salesReturns, purchaseReturns, settlements]) {
    if (result.error) throw result.error;
  }

  // Allocations are not filtered by date on purpose: working out what a sale took at the counter
  // means subtracting everything ever allocated to it, including payments made after the range.
  const invoiceIds = (invoices.data ?? []).map((row) => (row as { id: string }).id);
  const purchaseIds = (purchases.data ?? []).map((row) => (row as { id: string }).id);

  const [paymentAllocations, supplierPaymentAllocations] = await Promise.all([
    invoiceIds.length
      ? client.from('jde_payment_allocations').select('invoice_id, amount').eq('company_id', companyId).in('invoice_id', invoiceIds)
      : Promise.resolve({ data: [], error: null }),
    purchaseIds.length
      ? client.from('jde_supplier_payment_allocations').select('po_id, amount').eq('company_id', companyId).in('po_id', purchaseIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (paymentAllocations.error) throw paymentAllocations.error;
  if (supplierPaymentAllocations.error) throw supplierPaymentAllocations.error;

  const rows = (result: { data: unknown }) => (result.data as Array<Record<string, unknown>>) ?? [];
  return {
    invoices: rows(invoices),
    paymentAllocations: rows(paymentAllocations),
    receipts: rows(receipts),
    purchases: rows(purchases),
    supplierPaymentAllocations: rows(supplierPaymentAllocations),
    supplierPayments: rows(supplierPayments),
    expenses: rows(expenses),
    salesReturns: rows(salesReturns),
    purchaseReturns: rows(purchaseReturns),
    settlements: rows(settlements),
  };
}

export type DeleteSalesReturnResult = { id: string; credit_total: number; invoice_restored: boolean };

/** Undoes a credit note through jde_delete_sales_return, which does the whole thing in one
 *  transaction: takes the goods back off the shelf newest-layer-first, and restores the invoice
 *  total, its paid amount and the customer's balance — but only when the credit note's lines
 *  still point at invoice lines that exist. An invoice rebuilt by an edit since has already had
 *  those figures overwritten, so adding the credit back there would invent money nobody owed. */
export async function deleteSalesReturn(companyId: string, returnId: string): Promise<DeleteSalesReturnResult> {
  const { data, error } = await getClient()
    .rpc('jde_delete_sales_return', { p_company_id: companyId, p_return_id: returnId })
    .single();
  if (error) throw error;
  return data as DeleteSalesReturnResult;
}

export type MergeProductsResult = {
  id: string;
  part_number: string;
  name: string;
  current_stock: number;
  moved_lines: number;
  recosted_units: number;
};

/** Merges a part that was entered twice through jde_merge_products, in one transaction: every
 *  sale, purchase, quotation, return, batch and FIFO consumption of the duplicate moves to the
 *  kept part, the stock counts add up, blank details are filled from the duplicate, sales made
 *  while stock showed below zero are re-costed from the batches really on the shelf, and the
 *  duplicate is deleted. The kept part keeps its name; its part number is `partNumber`, which must
 *  be one of the two parts' own. */
export async function mergeProducts(companyId: string, keepId: string, removeId: string, partNumber: string): Promise<MergeProductsResult> {
  const { data, error } = await getClient()
    .rpc('jde_merge_products', { p_company_id: companyId, p_keep_id: keepId, p_remove_id: removeId, p_part_number: partNumber })
    .single();
  if (error) throw error;
  return data as MergeProductsResult;
}

type PartRow = Record<string, unknown>;

/** Everything behind one part: the part itself, the whole catalogue (the alternates are worked
 *  out from it), its stock batches, and every sale, purchase and credit note that names it.
 *  Two round trips rather than one per table — the documents can only be fetched once their
 *  lines say which ones to ask for. */
export async function getPartOverviewRows(companyId: string, productId: string): Promise<{
  product: PartRow | undefined;
  products: PartRow[];
  layers: PartRow[];
  invoiceItems: PartRow[];
  invoices: PartRow[];
  poItems: PartRow[];
  purchaseOrders: PartRow[];
  returnItems: PartRow[];
  returns: PartRow[];
  catalogRows: PartRow[];
}> {
  const client = getClient();
  const lines = client.from('jde_invoice_items').select('*').eq('company_id', companyId).eq('product_id', productId);
  const [product, products, layers, invoiceItems, poItems, returnItems, catalogRows] = await Promise.all([
    client.from('jde_products').select('*').eq('company_id', companyId).eq('id', productId).maybeSingle(),
    client.from('jde_products').select('id, part_number, other_numbers, oem_number, name, brand, category, compatibility, current_stock, sale_price').eq('company_id', companyId),
    client.from('jde_stock_layers').select('*').eq('company_id', companyId).eq('product_id', productId),
    lines,
    client.from('jde_po_items').select('*').eq('company_id', companyId).eq('product_id', productId),
    client.from('jde_sales_return_items').select('*').eq('company_id', companyId).eq('product_id', productId),
    client.from('jde_catalog_products').select('id, erp_product_id, image_url, image_status, publication_status, updated_at, compatibility').eq('company_id', companyId).eq('erp_product_id', productId),
  ]);
  for (const result of [product, products, layers, invoiceItems, poItems, returnItems, catalogRows]) {
    if (result.error) throw result.error;
  }

  const rowsOf = (result: { data: unknown }) => (result.data as PartRow[] | null) ?? [];
  const idsIn = (rows: PartRow[], key: string) =>
    [...new Set(rows.map((row) => String(row[key] ?? '')).filter(Boolean))];

  const invoiceIds = idsIn(rowsOf(invoiceItems), 'invoice_id');
  const orderIds = idsIn(rowsOf(poItems), 'po_id');
  const returnIds = idsIn(rowsOf(returnItems), 'sales_return_id');
  const none = Promise.resolve({ data: [] as PartRow[], error: null });

  const [invoices, purchaseOrders, returns] = await Promise.all([
    invoiceIds.length ? client.from('jde_invoices').select('id, date, customer, total').eq('company_id', companyId).in('id', invoiceIds) : none,
    orderIds.length ? client.from('jde_purchase_orders').select('id, date, supplier, status').eq('company_id', companyId).in('id', orderIds) : none,
    returnIds.length ? client.from('jde_sales_returns').select('id, created_at, invoice_id, reason').eq('company_id', companyId).in('id', returnIds) : none,
  ]);
  for (const result of [invoices, purchaseOrders, returns]) {
    if (result.error) throw result.error;
  }

  return {
    product: (product.data as PartRow | null) ?? undefined,
    products: rowsOf(products),
    layers: rowsOf(layers),
    invoiceItems: rowsOf(invoiceItems),
    invoices: rowsOf(invoices),
    poItems: rowsOf(poItems),
    purchaseOrders: rowsOf(purchaseOrders),
    returnItems: rowsOf(returnItems),
    returns: rowsOf(returns),
    catalogRows: rowsOf(catalogRows),
  };
}

/** Stores a photo for a blog post in the catalog's public bucket, under blog-photos/<company>/, and
 *  returns its public address. A new file every time, so a browser that cached an earlier photo
 *  never keeps showing it. The post is not changed here: the Blog screen saves the address into
 *  the post's photo slot, as an ordinary audited edit. */
export async function uploadBlogPhoto(companyId: string, postId: string, base64: string, mimeType: string): Promise<string> {
  const ext = photoExtension(mimeType);
  const safe = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `blog-photos/${safe(companyId)}/${safe(postId)}-${Date.now()}.${ext}`;
  const { error } = await getClient()
    .storage.from(CATALOG_IMAGE_BUCKET)
    .upload(path, Buffer.from(base64, 'base64'), { contentType: mimeType, upsert: false });
  if (error) throw error;
  return getClient().storage.from(CATALOG_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** One transaction switches the part and its linked, already published pictures.
 * A missing part or a company mismatch changes nothing. */
export async function setPartPhoto(companyId: string, productId: string, url: string | null) {
  const { data, error } = await getClient().rpc('jde_save_part_photo', {
    p_company_id: companyId, p_product_id: productId, p_image_url: url,
  });
  if (error) throw error;
  return data as { row: Record<string, unknown>; previous: string | null; listings: number } | null;
}

/** Removing a Stock photo may leave a website listing still using it.
 * If checking references fails, keep the file. */
export async function tidyPartPhoto(url: string | null): Promise<boolean> {
  const path = ownPhotoPath(url);
  if (!url || !path) return false;
  try {
    if (await isPictureInUse(url)) return false;
    return await removeStoredPartPhoto(path);
  } catch (error) {
    console.error('Could not tidy up a part photo:', error);
    return false;
  }
}

/** Deletes a stored part photo's file. Best effort: the part no longer points at it either way,
 *  and a leftover file costs a little space and nothing else. Says whether it went. */
export async function removeStoredPartPhoto(path: string): Promise<boolean> {
  const { error } = await getClient().storage.from(CATALOG_IMAGE_BUCKET).remove([path]);
  if (error) console.error('Could not remove an old part photo:', path, error);
  return !error;
}

/** The owner's own photo a part points at, or null. Read before a merge, because the duplicate
 *  it belongs to no longer exists afterwards. */
export async function getPartPhotoUrl(companyId: string, productId: string): Promise<string | null> {
  const { data, error } = await getClient()
    .from('jde_products').select('image_url').eq('company_id', companyId).eq('id', productId).maybeSingle();
  if (error) throw error;
  return (data as { image_url: string | null } | null)?.image_url ?? null;
}

/** Sets which machines a part fits, and its Website Catalog listing's copy with it when that copy
 *  is still the part's old wording or empty — see lib/part-fitment.ts. Null when the part is not
 *  in this company. */
export async function savePartFitment(companyId: string, productId: string, compatibility: string): Promise<PartFitmentResult | null> {
  const client = getClient();
  const { data: product, error } = await client
    .from('jde_products').select('id, compatibility').eq('company_id', companyId).eq('id', productId).maybeSingle();
  if (error) throw error;
  if (!product) return null;
  const before = String((product as { compatibility: string | null }).compatibility ?? '');

  const { error: updateError } = await client
    .from('jde_products').update({ compatibility }).eq('company_id', companyId).eq('id', productId);
  if (updateError) throw updateError;

  const { data: listings, error: listingError } = await client
    .from('jde_catalog_products').select('id, compatibility').eq('company_id', companyId).eq('erp_product_id', productId);
  if (listingError) throw listingError;

  let listingFollowed = false;
  let listingKept: string | null = null;
  for (const listing of (listings ?? []) as Array<{ id: string; compatibility: string | null }>) {
    const decision = listingFitment(listing.compatibility, before, compatibility);
    if (decision === 'keep') {
      listingKept = String(listing.compatibility ?? '').trim();
    } else if (decision === 'follow') {
      const { error: followError } = await client
        .from('jde_catalog_products')
        .update({ compatibility, updated_at: new Date().toISOString() })
        .eq('company_id', companyId).eq('id', listing.id);
      if (followError) throw followError;
      listingFollowed = true;
    }
  }
  return { before, after: compatibility, listingFollowed, listingKept };
}

/** Whether any part or catalogue entry, in any company, still shows this picture — checked before
 *  a file is deleted, so tidying up can never take away a picture something still uses. */
export async function isPictureInUse(url: string): Promise<boolean> {
  const client = getClient();
  const [parts, catalog] = await Promise.all([
    client.from('jde_products').select('id', { count: 'exact', head: true }).eq('image_url', url),
    client.from('jde_catalog_products').select('id', { count: 'exact', head: true }).eq('image_url', url),
  ]);
  for (const result of [parts, catalog]) {
    if (result.error) throw result.error;
  }
  return (parts.count ?? 0) + (catalog.count ?? 0) > 0;
}

/** Live counts behind the Start fresh card: each one something jde_reset_company_data would
 *  clear or delete for this company, or keep. Head-only counts, so no rows cross the wire. */
export async function getStartFreshCounts(companyId: string): Promise<StartFreshCounts> {
  const client = getClient();
  const head = (table: string) => client.from(table).select('*', { count: 'exact', head: true }).eq('company_id', companyId);
  const results = await Promise.all([
    head('jde_products'),
    head('jde_products').neq('current_stock', 0),
    head('jde_products').or('cost_price.gt.0,sale_price.gt.0,mrp.gt.0'),
    head('jde_invoices'),
    head('jde_quotations'),
    head('jde_sales_returns'),
    head('jde_payments_received'),
    head('jde_invoice_writeoffs'),
    head('jde_purchase_orders'),
    head('jde_purchase_returns'),
    head('jde_supplier_payments'),
    head('jde_expenses'),
    head('jde_customers'),
    head('jde_suppliers'),
    head('jde_catalog_products').eq('publication_status', 'published'),
    head('jde_job_cards'),
    head('jde_cheques'),
  ]);
  for (const result of results) {
    if (result.error) throw result.error;
  }
  const [
    parts, partsWithStock, partsWithPrices, invoices, quotations, salesReturns, paymentsReceived, writeOffs,
    purchases, purchaseReturns, supplierPayments, expenses, customers, suppliers, liveOnWebsite, jobCards, cheques,
  ] = results.map((result) => result.count ?? 0);
  return {
    parts, partsWithStock, partsWithPrices, invoices, quotations, salesReturns, paymentsReceived, writeOffs,
    purchases, purchaseReturns, supplierPayments, expenses, customers, suppliers, liveOnWebsite, jobCards, cheques,
  };
}

/** Starts a company fresh through jde_reset_company_data, which does all of it in one transaction
 *  or none of it, and refuses unless `confirmName` is the company's own name. Returns how many of
 *  each thing it cleared or deleted. Callers take a backup first. */
export async function resetCompanyData(companyId: string, confirmName: string): Promise<Record<string, number>> {
  const { data, error } = await getClient().rpc('jde_reset_company_data', { p_company_id: companyId, p_confirm_name: confirmName });
  if (error) throw error;
  return (data ?? {}) as Record<string, number>;
}

// ── Saved invoice PDFs (see lib/invoice-archive.ts and scripts/invoice-pdfs.sql) ─────────────────

/** Private, unlike jde-catalog-images: an invoice names a customer and what they paid. */
const INVOICE_BUCKET = 'jde-invoices';

export type InvoiceFileRecord = {
  invoice_id: string;
  company_id: string;
  path: string;
  fingerprint: string;
  size_bytes: number;
  saved_at: string;
  /** Where the same PDF sits in the company's Google Drive, and which version of it is there. */
  drive_file_id?: string | null;
  drive_fingerprint?: string | null;
  drive_saved_at?: string | null;
};

/** One file per invoice, replaced in place, so the archive never holds more than one copy. */
export function invoicePdfPath(companyId: string, invoiceId: string): string {
  // A typed invoice number may hold "/" (JDE/25-26/001): it becomes "_", which no invoice number
  // can contain, so two numbers never share a file and none makes a folder.
  const safe = (value: string) => value.replace(/\//g, '_').replace(/[^A-Za-z0-9_-]/g, '');
  return `${safe(companyId)}/${safe(invoiceId)}.pdf`;
}

/** Everything an invoice's PDF prints: the invoice, its lines in the order the invoice page lists
 *  them, the company's letterhead and the customer's details. Undefined-free; null when the
 *  invoice is not in this company. */
export async function getInvoicePdfSource(companyId: string, invoiceId: string) {
  const client = getClient();
  const [invoice, items, company, returns] = await Promise.all([
    client.from('jde_invoices').select('*').eq('company_id', companyId).eq('id', invoiceId).maybeSingle(),
    client.from('jde_invoice_items').select('*').eq('company_id', companyId).eq('invoice_id', invoiceId).order('id', { ascending: true }),
    client.from('jde_companies').select('name, gstin, state_code, address, contact_phone, contact_email, invoice_declaration, udyam_no, website, iec_code, bill_part_numbers, bank_name, bank_account_no, bank_ifsc, bank_branch').eq('id', companyId).maybeSingle(),
    client.from('jde_sales_returns').select('id, subtotal').eq('company_id', companyId).eq('invoice_id', invoiceId).order('created_at', { ascending: true }),
  ]);
  for (const result of [invoice, items, company, returns]) {
    if (result.error) throw result.error;
  }
  const row = invoice.data as Record<string, unknown> | null;
  if (!row) return null;
  const customer = await client
    .from('jde_customers').select('address, shipping_address, phone, gstin')
    .eq('company_id', companyId).eq('name', String(row.customer ?? '')).limit(1).maybeSingle();
  if (customer.error) throw customer.error;
  // A cancelled invoice prints as it was issued, stamped cancelled (lib/tally-invoice.ts asIssued).
  const { asIssued } = await import('../tally-invoice');
  const issued = asIssued(row, ((items.data as Array<Record<string, unknown>>) ?? []));
  // Each line's HSN code comes from its part, as the Tally-style invoice prints it.
  const lineRows = issued.items;
  const productIds = [...new Set(lineRows.map((line) => line.product_id).filter((id): id is string => typeof id === 'string' && id.length > 0))];
  const hsnOf = new Map<string, string>();
  if (productIds.length > 0) {
    const parts = await client.from('jde_products').select('id, hsn_code').eq('company_id', companyId).in('id', productIds);
    if (parts.error) throw parts.error;
    for (const part of (parts.data as Array<{ id: string; hsn_code: string | null }>) ?? []) hsnOf.set(part.id, part.hsn_code ?? '');
  }
  return {
    invoice: issued.invoice as unknown as import('../tally-invoice').TallyInvoiceInput,
    items: lineRows.map((line) => ({ ...line, hsn: hsnOf.get(String(line.product_id ?? '')) ?? '' })) as unknown as import('../tally-invoice').TallyItemInput[],
    company: ((company.data as Record<string, unknown> | null) ?? { name: '' }) as unknown as import('../tally-invoice').TallyCompany,
    customer: (customer.data as import('../tally-invoice').TallyCustomer) ?? null,
    returns: ((returns.data as unknown[]) ?? []) as import('../invoice-figures').FigureReturn[],
  };
}

/** Records where a sale's goods go, as a GST state code (lib/gst-supply.ts), or none. */
export async function setInvoicePlaceOfSupply(companyId: string, invoiceId: string, code: string | null): Promise<void> {
  const { error } = await getClient().from('jde_invoices').update({ place_of_supply: code }).eq('company_id', companyId).eq('id', invoiceId);
  if (error) throw error;
}

/** Records a sale's dispatch details (lib/invoice-dispatch.ts), already cleaned. */
export async function setInvoiceDispatch(companyId: string, invoiceId: string, dispatch: Record<string, string | null>): Promise<void> {
  const { error } = await getClient().from('jde_invoices').update(dispatch).eq('company_id', companyId).eq('id', invoiceId);
  if (error) throw error;
}

export async function getInvoiceFileRecord(invoiceId: string): Promise<InvoiceFileRecord | undefined> {
  const { data, error } = await getClient().from('jde_invoice_files').select('*').eq('invoice_id', invoiceId).maybeSingle();
  if (error) throw error;
  return (data as InvoiceFileRecord | null) ?? undefined;
}

/** Stores an invoice's PDF over any earlier one and records it. */
export async function saveInvoiceFile(input: { companyId: string; invoiceId: string; bytes: Uint8Array; fingerprint: string }): Promise<InvoiceFileRecord> {
  const client = getClient();
  const path = invoicePdfPath(input.companyId, input.invoiceId);
  const { error: uploadError } = await client.storage
    .from(INVOICE_BUCKET)
    .upload(path, Buffer.from(input.bytes), { contentType: 'application/pdf', upsert: true });
  if (uploadError) throw uploadError;
  const { data, error } = await client
    .from('jde_invoice_files')
    .upsert({
      invoice_id: input.invoiceId,
      company_id: input.companyId,
      path,
      fingerprint: input.fingerprint,
      size_bytes: input.bytes.byteLength,
      saved_at: new Date().toISOString(),
    }, { onConflict: 'invoice_id' })
    .select('*')
    .single();
  if (error) throw error;
  return data as InvoiceFileRecord;
}

/** A saved PDF's bytes, or null when the file is missing — the caller then draws it again. */
export async function readInvoiceFile(path: string): Promise<Uint8Array | null> {
  const { data, error } = await getClient().storage.from(INVOICE_BUCKET).download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

/** Deletes an invoice's PDF and its record. */
export async function removeInvoiceFile(companyId: string, invoiceId: string): Promise<void> {
  const client = getClient();
  const record = await getInvoiceFileRecord(invoiceId);
  const path = record?.path ?? invoicePdfPath(companyId, invoiceId);
  const { error: removeError } = await client.storage.from(INVOICE_BUCKET).remove([path]);
  if (removeError) console.error('Could not remove an invoice PDF:', path, removeError);
  const { error } = await client.from('jde_invoice_files').delete().eq('invoice_id', invoiceId);
  if (error) throw error;
}

/** Every invoice that should have a PDF, and every saved PDF whose invoice no longer exists. */
export async function listInvoicePdfSyncState(): Promise<{
  invoices: Array<{ id: string; company_id: string }>;
  orphans: Array<{ invoice_id: string; company_id: string }>;
}> {
  const invoices = (await listAllRows('invoices')).map((row) => ({ id: String(row.id), company_id: String(row.company_id) }));
  const { data, error } = await getClient().from('jde_invoice_files').select('invoice_id, company_id');
  if (error) throw error;
  const existing = new Set(invoices.map((invoice) => invoice.id));
  const orphans = ((data as Array<{ invoice_id: string; company_id: string }>) ?? []).filter((file) => !existing.has(file.invoice_id));
  // Newest first, so a night that runs out of time has saved the invoices most likely to be opened.
  invoices.sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  return { invoices, orphans };
}

// ── The Log Book ────────────────────────────────────────────────────────────────────────────────

export type AuditPageQuery = {
  companyId: string;
  /** Instants, inclusive. */
  start?: string | null;
  end?: string | null;
  /** Only entries strictly older than this instant — the "Show older" cursor. */
  before?: string | null;
  /** action LIKE '<subject>.%' for any of these. */
  subjects?: string[] | null;
  actorEmail?: string | null;
  /** Already made safe by searchTerm() in lib/logbook.ts. */
  search?: string | null;
  limit: number;
};

/** One page of a company's Log Book, newest first, with the installation-wide entries (sign-ins)
 *  that belong in every company's book. */
export async function listAuditPage(query: AuditPageQuery): Promise<Array<Record<string, unknown>>> {
  let request = getClient()
    .from('jde_audit_log')
    .select('*')
    .in('company_id', [query.companyId, '*']);
  if (query.start) request = request.gte('at', query.start);
  if (query.end) request = request.lte('at', query.end);
  if (query.before) request = request.lt('at', query.before);
  if (query.actorEmail) request = request.eq('actor_email', query.actorEmail);
  if (query.subjects?.length) request = request.or(query.subjects.map((subject) => `action.like.${subject}.*`).join(','));
  if (query.search) {
    const term = `*${query.search}*`;
    request = request.or([`summary.ilike.${term}`, `actor_name.ilike.${term}`, `actor_email.ilike.${term}`, `entity_id.ilike.${term}`].join(','));
  }
  const { data, error } = await request.order('at', { ascending: false }).limit(query.limit);
  if (error) throw error;
  return (data as Array<Record<string, unknown>>) ?? [];
}

/** Everyone who appears in a company's Log Book, for its "Who" filter: the staff list, plus anyone
 *  in recent entries who is no longer on it. Names come from the staff list where there is one. */
export async function listAuditPeople(companyId: string): Promise<Array<{ email: string; name: string }>> {
  const client = getClient();
  const [users, recent] = await Promise.all([
    client.from('jde_users').select('email, name'),
    client.from('jde_audit_log').select('actor_email, actor_name').in('company_id', [companyId, '*']).order('at', { ascending: false }).limit(1000),
  ]);
  if (users.error) throw users.error;
  if (recent.error) throw recent.error;
  const people = new Map<string, string>();
  for (const row of (recent.data as Array<{ actor_email: string; actor_name: string }>) ?? []) {
    if (!people.has(row.actor_email)) people.set(row.actor_email, row.actor_name ?? '');
  }
  for (const user of (users.data as Array<{ email: string; name: string }>) ?? []) {
    people.set(user.email, user.name || people.get(user.email) || '');
  }
  return [...people.entries()]
    .map(([email, name]) => ({ email, name }))
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
}

// ── Google Drive ────────────────────────────────────────────────────────────────────────────────

export type DriveAppRow = { client_id: string; client_secret_enc: string; updated_at: string; updated_by: string };
export type DriveConnectionRow = {
  company_id: string;
  google_email: string;
  refresh_token_enc: string;
  root_folder_id: string | null;
  folders: Record<string, string>;
  connected_at: string;
  connected_by: string;
  last_error: string | null;
  last_error_at: string | null;
};

export async function getDriveAppRow(): Promise<DriveAppRow | null> {
  const { data, error } = await getClient().from('jde_drive_app').select('*').eq('id', 'default').maybeSingle();
  if (error) throw error;
  return (data as DriveAppRow | null) ?? null;
}

export async function saveDriveAppRow(row: { client_id: string; client_secret_enc: string; updated_by: string }): Promise<void> {
  const { error } = await getClient().from('jde_drive_app').upsert({ id: 'default', ...row, updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) throw error;
}

export async function getDriveConnectionRow(companyId: string): Promise<DriveConnectionRow | null> {
  const { data, error } = await getClient().from('jde_drive_connections').select('*').eq('company_id', companyId).maybeSingle();
  if (error) throw error;
  return (data as DriveConnectionRow | null) ?? null;
}

export async function listDriveConnectionRows(): Promise<DriveConnectionRow[]> {
  const { data, error } = await getClient().from('jde_drive_connections').select('*');
  if (error) throw error;
  return (data as DriveConnectionRow[]) ?? [];
}

export async function saveDriveConnectionRow(row: Omit<DriveConnectionRow, 'last_error' | 'last_error_at'>): Promise<void> {
  const { error } = await getClient().from('jde_drive_connections').upsert({ ...row, last_error: null, last_error_at: null }, { onConflict: 'company_id' });
  if (error) throw error;
}

export async function updateDriveConnectionRow(companyId: string, patch: Partial<DriveConnectionRow>): Promise<void> {
  const { error } = await getClient().from('jde_drive_connections').update(patch).eq('company_id', companyId);
  if (error) throw error;
}

export async function deleteDriveConnectionRow(companyId: string): Promise<void> {
  const { error } = await getClient().from('jde_drive_connections').delete().eq('company_id', companyId);
  if (error) throw error;
}

export async function getCompanyName(companyId: string): Promise<string> {
  const { data, error } = await getClient().from('jde_companies').select('name').eq('id', companyId).maybeSingle();
  if (error) throw error;
  return String((data as { name?: string } | null)?.name ?? '');
}

export async function updateInvoiceFileDrive(invoiceId: string, patch: { drive_file_id: string; drive_fingerprint: string; drive_saved_at: string }): Promise<void> {
  const { error } = await getClient().from('jde_invoice_files').update(patch).eq('invoice_id', invoiceId);
  if (error) throw error;
}

/** Saved invoice PDFs whose newest version is not yet in the company's Google Drive, newest first. */
export async function listInvoiceFilesBehindDrive(companyId: string): Promise<InvoiceFileRecord[]> {
  const { data, error } = await getClient().from('jde_invoice_files').select('*').eq('company_id', companyId).order('invoice_id', { ascending: false });
  if (error) throw error;
  return ((data as InvoiceFileRecord[]) ?? []).filter((row) => row.drive_fingerprint !== row.fingerprint);
}

export async function countInvoiceFiles(companyId: string): Promise<{ saved: number; inDrive: number }> {
  const { data, error } = await getClient().from('jde_invoice_files').select('fingerprint, drive_fingerprint').eq('company_id', companyId);
  if (error) throw error;
  const rows = (data as Array<{ fingerprint: string; drive_fingerprint: string | null }>) ?? [];
  return { saved: rows.length, inDrive: rows.filter((row) => row.drive_fingerprint === row.fingerprint).length };
}

// ── Supplier bills ──────────────────────────────────────────────────────────────────────────────

/** Private: where an uploaded supplier bill waits until it is in Google Drive. */
const BILL_INBOX_BUCKET = 'jde-bill-inbox';

export type PurchaseBillRow = {
  id: string;
  company_id: string;
  file_hash: string;
  purchase_id: string | null;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  inbox_path: string | null;
  drive_file_id: string | null;
  drive_link: string | null;
  uploaded_at: string;
  uploaded_by: string;
  drive_saved_at: string | null;
  last_error: string | null;
};

export async function getPurchaseBillByHash(companyId: string, fileHash: string): Promise<PurchaseBillRow | null> {
  const { data, error } = await getClient().from('jde_purchase_bills').select('*').eq('company_id', companyId).eq('file_hash', fileHash).maybeSingle();
  if (error) throw error;
  return (data as PurchaseBillRow | null) ?? null;
}

export async function getPurchaseBillForPurchase(companyId: string, purchaseId: string): Promise<PurchaseBillRow | null> {
  const { data, error } = await getClient().from('jde_purchase_bills').select('*').eq('company_id', companyId).eq('purchase_id', purchaseId)
    .order('uploaded_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return (data as PurchaseBillRow | null) ?? null;
}

export async function listPurchaseBillRows(companyId: string): Promise<PurchaseBillRow[]> {
  const { data, error } = await getClient().from('jde_purchase_bills').select('*').eq('company_id', companyId).not('purchase_id', 'is', null);
  if (error) throw error;
  return (data as PurchaseBillRow[]) ?? [];
}

/** Bills attached to a purchase and still waiting to go to Google Drive, oldest first. */
export async function listBillsAwaitingDrive(companyId: string): Promise<PurchaseBillRow[]> {
  const { data, error } = await getClient().from('jde_purchase_bills').select('*')
    .eq('company_id', companyId).not('purchase_id', 'is', null).is('drive_file_id', null).not('inbox_path', 'is', null)
    .order('uploaded_at', { ascending: true });
  if (error) throw error;
  return (data as PurchaseBillRow[]) ?? [];
}

/** Bills read by the AI but never recorded as a purchase, uploaded before the given instant. */
export async function listUnusedInboxBills(olderThan: string): Promise<PurchaseBillRow[]> {
  const { data, error } = await getClient().from('jde_purchase_bills').select('*').is('purchase_id', null).lt('uploaded_at', olderThan);
  if (error) throw error;
  return (data as PurchaseBillRow[]) ?? [];
}

export async function insertPurchaseBillRow(row: Pick<PurchaseBillRow, 'company_id' | 'file_hash' | 'purchase_id' | 'file_name' | 'mime_type' | 'size_bytes' | 'inbox_path' | 'uploaded_by'>): Promise<PurchaseBillRow> {
  const { data, error } = await getClient().from('jde_purchase_bills').insert(row).select('*').single();
  if (error) throw error;
  return data as PurchaseBillRow;
}

export async function updatePurchaseBillRow(id: string, patch: Partial<PurchaseBillRow>): Promise<void> {
  const { error } = await getClient().from('jde_purchase_bills').update(patch).eq('id', id);
  if (error) throw error;
}

/** Attaches a bill to its purchase, only if it is not attached to one already. True when it did. */
export async function linkPurchaseBillRow(companyId: string, fileHash: string, purchaseId: string): Promise<boolean> {
  const { data, error } = await getClient().from('jde_purchase_bills').update({ purchase_id: purchaseId })
    .eq('company_id', companyId).eq('file_hash', fileHash).is('purchase_id', null).select('id');
  if (error) throw error;
  return ((data as unknown[]) ?? []).length > 0;
}

export async function deletePurchaseBillRow(id: string): Promise<void> {
  const { error } = await getClient().from('jde_purchase_bills').delete().eq('id', id);
  if (error) throw error;
}

export async function putInboxFile(path: string, bytes: Uint8Array, mimeType: string): Promise<void> {
  const { error } = await getClient().storage.from(BILL_INBOX_BUCKET).upload(path, Buffer.from(bytes), { contentType: mimeType, upsert: true });
  if (error) throw error;
}

export async function readInboxFile(path: string): Promise<Uint8Array | null> {
  const { data, error } = await getClient().storage.from(BILL_INBOX_BUCKET).download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

export async function removeInboxFile(path: string): Promise<void> {
  const { error } = await getClient().storage.from(BILL_INBOX_BUCKET).remove([path]);
  if (error) throw error;
}

/** What a supplier bill's file name in Drive is made from. */
export async function getPurchaseForBill(companyId: string, purchaseId: string): Promise<{ id: string; supplier: string; date: string; supplier_invoice_no: string | null } | null> {
  const { data, error } = await getClient().from(supaTable('purchase_orders')).select('id, supplier, date, supplier_invoice_no')
    .eq('company_id', companyId).eq('id', purchaseId).maybeSingle();
  if (error) throw error;
  return (data as { id: string; supplier: string; date: string; supplier_invoice_no: string | null } | null) ?? null;
}

// ── Profit and part cost history ──────────────────────────────────────────────────────────────────

type Page<T> = { data: T[] | null; error: unknown };

/** Every row of a filtered query, page by page (PostgREST hands back at most 1,000 at a time). The
 *  query must be ordered on something unique so pages do not overlap. */
async function allPages<T>(page: (from: number, to: number) => PromiseLike<Page<T>>): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; ) {
    const { data, error } = await page(offset, offset + 999);
    if (error) throw error;
    const got = data ?? [];
    if (got.length === 0) return rows;
    rows.push(...got);
    offset += got.length;
  }
}

/** `column IN (...)` over any number of values, a slice at a time so the URL stays short. */
async function inChunks<T>(values: string[], fetchChunk: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  const unique = [...new Set(values.filter(Boolean))];
  for (let index = 0; index < unique.length; index += 150) out.push(...await fetchChunk(unique.slice(index, index + 150)));
  return out;
}

/** Which supplier each stock batch came from, through the purchase that created it. */
async function batchSuppliersFor(companyId: string, layerIds: string[]): Promise<Record<string, string>> {
  const client = getClient();
  const layers = await inChunks(layerIds, async (chunk) => {
    const { data, error } = await client.from('jde_stock_layers').select('id, source_po_id').eq('company_id', companyId).in('id', chunk);
    if (error) throw error;
    return (data as Array<{ id: string; source_po_id: string | null }>) ?? [];
  });
  const purchases = await inChunks(layers.map((layer) => layer.source_po_id ?? ''), async (chunk) => {
    const { data, error } = await client.from(supaTable('purchase_orders')).select('id, supplier').eq('company_id', companyId).in('id', chunk);
    if (error) throw error;
    return (data as Array<{ id: string; supplier: string }>) ?? [];
  });
  const supplierOf = new Map(purchases.map((purchase) => [purchase.id, purchase.supplier]));
  const out: Record<string, string> = {};
  for (const layer of layers) {
    const supplier = layer.source_po_id ? supplierOf.get(layer.source_po_id) : undefined;
    if (supplier) out[layer.id] = supplier;
  }
  return out;
}

/** The lines of a set of invoices, what came back against them, and the batches they drew on. */
async function salesDetailFor(companyId: string, invoiceIds: string[], productId?: string) {
  const client = getClient();
  const items = await inChunks(invoiceIds, async (chunk) => {
    let query = client.from('jde_invoice_items')
      .select('id, invoice_id, product_id, part_number, name, qty, line_total, discount_percent, discount_amount')
      .eq('company_id', companyId).in('invoice_id', chunk);
    if (productId) query = query.eq('product_id', productId);
    const { data, error } = await query;
    if (error) throw error;
    return (data as import('../part-profit').ProfitItem[]) ?? [];
  });
  // The bill's other lines are needed too when a single part is asked for: a whole-bill discount is
  // shared across every line, so this part's share depends on the rest of the bill.
  const allItems = productId
    ? await inChunks([...new Set(items.map((item) => item.invoice_id))], async (chunk) => {
      const { data, error } = await client.from('jde_invoice_items')
        .select('id, invoice_id, product_id, part_number, name, qty, line_total, discount_percent, discount_amount')
        .eq('company_id', companyId).in('invoice_id', chunk);
      if (error) throw error;
      return (data as import('../part-profit').ProfitItem[]) ?? [];
    })
    : items;
  const itemIds = items.map((item) => item.id);
  const [returnItems, consumptions] = await Promise.all([
    inChunks(itemIds, async (chunk) => {
      const { data, error } = await client.from('jde_sales_return_items').select('invoice_item_id, qty').eq('company_id', companyId).in('invoice_item_id', chunk);
      if (error) throw error;
      return (data as import('../part-profit').ProfitReturnItem[]) ?? [];
    }),
    inChunks(itemIds, async (chunk) => {
      const { data, error } = await client.from('jde_stock_consumptions').select('invoice_item_id, layer_id, qty, unit_cost').eq('company_id', companyId).in('invoice_item_id', chunk);
      if (error) throw error;
      return (data as import('../part-profit').ProfitConsumption[]) ?? [];
    }),
  ]);
  return { items: allItems, returnItems, consumptions };
}

/** Everything the Profit report needs for one company and period (inclusive YYYY-MM-DD days;
 *  null means open-ended). */
export async function getProfitSource(companyId: string, period: { start: string | null; end: string | null }) {
  const client = getClient();
  const invoices = await allPages<import('../part-profit').ProfitInvoice>((from, to) => {
    let query = client.from(supaTable('invoices')).select('id, date, customer, total, discount_amount, gst_amount, gst_mode').eq('company_id', companyId);
    if (period.start) query = query.gte('date', period.start);
    if (period.end) query = query.lte('date', period.end);
    return query.order('id', { ascending: true }).range(from, to);
  });
  const { items, returnItems, consumptions } = await salesDetailFor(companyId, invoices.map((invoice) => invoice.id));
  const [parts, batchSuppliers] = await Promise.all([
    allPages<import('../part-profit').ProfitPart>((from, to) => client.from(supaTable('products'))
      .select('id, part_number, name, category, brand, cost_price').eq('company_id', companyId).order('id', { ascending: true }).range(from, to)),
    batchSuppliersFor(companyId, consumptions.map((draw) => draw.layer_id ?? '')),
  ]);
  return { invoices, items, returnItems, consumptions, parts, batchSuppliers };
}

/** One part's batches and the purchases behind them, and every sale of it — for the part window. */
export async function getPartCostSource(companyId: string, productId: string) {
  const client = getClient();
  const { data: part, error: partError } = await client.from(supaTable('products'))
    .select('id, part_number, name, category, brand, cost_price').eq('company_id', companyId).eq('id', productId).maybeSingle();
  if (partError) throw partError;
  if (!part) return null;

  const batches = await allPages<import('../part-cost-history').CostBatch>((from, to) => client.from('jde_stock_layers')
    .select('id, unit_cost, qty_original, qty_remaining, created_at, source_po_id')
    .eq('company_id', companyId).eq('product_id', productId).order('id', { ascending: true }).range(from, to));
  const purchases = await inChunks(batches.map((batch) => batch.source_po_id ?? ''), async (chunk) => {
    const { data, error } = await client.from(supaTable('purchase_orders')).select('id, supplier, date, supplier_invoice_no').eq('company_id', companyId).in('id', chunk);
    if (error) throw error;
    return (data as import('../part-cost-history').CostPurchase[]) ?? [];
  });

  // Every bill this part is on, then those bills in full (see salesDetailFor).
  const soldOn = await allPages<{ id: string; invoice_id: string }>((from, to) => client.from('jde_invoice_items')
    .select('id, invoice_id').eq('company_id', companyId).eq('product_id', productId).order('id', { ascending: true }).range(from, to));
  const invoices = await inChunks(soldOn.map((line) => line.invoice_id), async (chunk) => {
    const { data, error } = await client.from(supaTable('invoices')).select('id, date, customer, total, discount_amount, gst_amount, gst_mode').eq('company_id', companyId).in('id', chunk);
    if (error) throw error;
    return (data as import('../part-profit').ProfitInvoice[]) ?? [];
  });
  const { items, returnItems, consumptions } = await salesDetailFor(companyId, invoices.map((invoice) => invoice.id), productId);
  const batchSuppliers = await batchSuppliersFor(companyId, consumptions.map((draw) => draw.layer_id ?? ''));
  return {
    part: part as import('../part-profit').ProfitPart,
    batches,
    purchases,
    sales: { invoices, items, returnItems, consumptions, batchSuppliers },
  };
}

// ── Banks & cheque records (Cash & Bank was removed 2026-10-19) ──────────────────────────────

export type MoneyAccountRow = import('../money-book').MoneyAccount & { company_id: string; created_at: string };

export async function listMoneyAccounts(companyId: string): Promise<MoneyAccountRow[]> {
  const { data, error } = await getClient().from('jde_money_accounts').select('*').eq('company_id', companyId).order('created_at', { ascending: true });
  if (error) throw error;
  return (data as MoneyAccountRow[]) ?? [];
}

export async function insertMoneyAccount(row: { company_id: string; name: string; kind: 'cash' | 'bank'; opening_balance: number; opening_date: string }): Promise<MoneyAccountRow> {
  const { data, error } = await getClient().from('jde_money_accounts').insert(row).select('*').single();
  if (error) throw error;
  return data as MoneyAccountRow;
}

export type MoneyEntryInsert = {
  company_id: string;
  date: string;
  kind: import('../money-book').MoneyEntryKind;
  account_id: string | null;
  to_account_id?: string | null;
  amount: number;
  method?: string | null;
  cheque_no?: string | null;
  cheque_date?: string | null;
  cheque_status?: 'pending' | 'cleared' | 'bounced' | null;
  source_type?: string | null;
  source_id?: string | null;
  party?: string | null;
  note?: string | null;
  created_by?: string;
};

export async function insertMoneyEntry(row: MoneyEntryInsert): Promise<{ id: string }> {
  const { data, error } = await getClient().from('jde_money_entries').insert(row).select('id').single();
  if (error) throw error;
  return data as { id: string };
}

/** Removes the cheque records a deleted document made (a cheque at the counter, a refund by
 *  cheque), so a deleted document leaves nothing behind. */
export async function deleteMoneyEntriesFor(companyId: string, sourceType: string, sourceId: string): Promise<number> {
  const { data, error } = await getClient().from('jde_money_entries').delete()
    .eq('company_id', companyId).eq('source_type', sourceType).eq('source_id', sourceId).select('id');
  if (error) throw error;
  const ids = ((data as Array<{ id: string }>) ?? []).map((row) => row.id);
  // A cheque that paid one of them is no longer paying anything.
  await retireChequesFor(companyId, 'money_entries', ids, `${sourceId} was deleted`);
  return ids.length;
}

/** Marks cheques still waiting to clear as cancelled when the payment, expense or entry they paid
 *  is deleted, so the register never shows a cheque paying something that no longer exists. */
export async function retireChequesFor(companyId: string, sourceTable: string, sourceIds: string[], why: string): Promise<void> {
  if (sourceIds.length === 0) return;
  // The shop's day (India time): the UTC date is still yesterday until 5:30 am.
  const today = shopDay(new Date());
  const { error } = await getClient().from('jde_cheques').update({ status: 'cancelled', status_on: today, note: why })
    .eq('company_id', companyId).eq('source_table', sourceTable).in('source_id', sourceIds).eq('status', 'pending');
  if (error) throw error;
}

export async function deleteMoneyEntry(companyId: string, id: string): Promise<boolean> {
  const { data, error } = await getClient().from('jde_money_entries').delete().eq('company_id', companyId).eq('id', id).select('id');
  if (error) throw error;
  return ((data as unknown[]) ?? []).length > 0;
}
/** The tables whose own rows carry where their money went. */
export type MoneySourceTable = 'payments_received' | 'supplier_payments' | 'expenses' | 'money_entries';
const MONEY_SOURCE_TABLE: Record<MoneySourceTable, string> = {
  payments_received: 'jde_payments_received',
  supplier_payments: 'jde_supplier_payments',
  expenses: 'jde_expenses',
  money_entries: 'jde_money_entries',
};

/** Records a payment, expense or entry's cheque, or changes its state. */
export async function setMoneyFields(companyId: string, table: MoneySourceTable, id: string, patch: {
  account_id?: string | null;
  method?: string | null;
  cheque_no?: string | null;
  cheque_date?: string | null;
  cheque_status?: 'pending' | 'cleared' | 'bounced' | null;
  cleared_on?: string | null;
}): Promise<boolean> {
  // Expenses keep their method in the older `mode` column.
  const row: Record<string, unknown> = { ...patch };
  if (table === 'expenses' && 'method' in row) {
    row.mode = row.method;
    delete row.method;
  }
  const { data, error } = await getClient().from(MONEY_SOURCE_TABLE[table]).update(row).eq('company_id', companyId).eq('id', id).select('id');
  if (error) throw error;
  return ((data as unknown[]) ?? []).length > 0;
}

/** A bill's paid figure and customer, for working out what changed hands when it is saved. */
export async function getInvoiceMoneyState(companyId: string, invoiceId: string): Promise<{ paid: number; total: number; customer: string } | null> {
  const { data, error } = await getClient().from(supaTable('invoices')).select('paid, total, customer').eq('company_id', companyId).eq('id', invoiceId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as { paid: unknown; total: unknown; customer: unknown };
  return { paid: Number(row.paid) || 0, total: Number(row.total) || 0, customer: String(row.customer ?? '') };
}

export async function getPurchaseParty(companyId: string, poId: string): Promise<string> {
  const { data, error } = await getClient().from(supaTable('purchase_orders')).select('supplier').eq('company_id', companyId).eq('id', poId).maybeSingle();
  if (error) throw error;
  return String((data as { supplier?: unknown } | null)?.supplier ?? '');
}

// ── Cheques ────────────────────────────────────────────────────────────────────────────────────

export type ChequeInsert = {
  company_id: string;
  direction: 'out' | 'in';
  account_id: string | null;
  bank_name?: string | null;
  cheque_no: string | null;
  cheque_date?: string | null;
  issued_on: string;
  party: string;
  party_type?: 'supplier' | 'customer' | 'other' | null;
  amount: number;
  purpose?: 'payment' | 'security' | 'advance' | 'other';
  status?: 'pending' | 'cleared' | 'bounced' | 'cancelled' | 'returned';
  status_on?: string | null;
  source_table?: string | null;
  source_id?: string | null;
  note?: string | null;
  created_by?: string;
};

export async function listCheques(companyId: string): Promise<import('../cheques').ChequeRow[]> {
  return allPages<import('../cheques').ChequeRow>((from, to) => getClient().from('jde_cheques').select('*')
    .eq('company_id', companyId).order('id', { ascending: true }).range(from, to) as unknown as PromiseLike<Page<import('../cheques').ChequeRow>>);
}

/** One company's completed shop days and open supplier bills. Keep old orders and returns:
 *  an unpaid order can predate the forecast window by months. Only the totals and due amounts
 *  leave the server. A failed query must stop the estimate, never become zero payments. */
export async function getChequeForecast(companyId: string, today: string, cheques: ChequeRow[]): Promise<ChequeForecast> {
  const client = getClient();
  const { from } = forecastHistory(today);
  const company = (table: string, columns: string) => client.from(table).select(columns).eq('company_id', companyId);
  const recent = (table: string, columns: string) => company(table, columns).gte('date', from).lt('date', today);
  const read = <K extends keyof ForecastRows>(query: () => ReturnType<typeof company>) =>
    allPages<ForecastRows[K][number]>((start, end) =>
      query().order('id').range(start, end) as unknown as PromiseLike<Page<ForecastRows[K][number]>>);

  const [receipts, payments, expenses, invoices, purchases, suppliers, returns, refunds, entries] = await Promise.all([
    read<'receipts'>(() => recent('jde_payments_received', 'date, amount, method')),
    read<'payments'>(() => recent('jde_supplier_payments', 'date, amount, method')),
    read<'expenses'>(() => recent('jde_expenses', 'date, amount, mode')),
    read<'invoices'>(() => recent('jde_invoices', 'id, date, paid, status')),
    read<'purchases'>(() => company('jde_purchase_orders', 'id, date, supplier, supplier_invoice_date, total, paid, status')),
    read<'suppliers'>(() => company('jde_suppliers', 'name, terms, balance')),
    read<'returns'>(() => company('jde_purchase_returns', 'purchase_order_id, total')),
    // Today's refunds also reduce the paid figure on earlier invoices. Restore that
    // figure before limiting the actual refund outflows to completed days.
    read<'refunds'>(() => company('jde_sales_returns', 'id, invoice_id, created_at, refund_or_credit_amount')
      .gt('refund_or_credit_amount', 0).gte('created_at', `${from}T00:00:00+05:30`)),
    read<'entries'>(() => company('jde_money_entries', 'kind, source_id, amount').eq('method', 'cheque')
      .in('kind', ['sale_counter', 'sale_refund', 'purchase_paid', 'purchase_payment'])),
  ]);

  // Deduct all allocations to these documents, even one paid after the history window.
  const purchaseIds = purchases.filter(row => row.date >= from && row.date < today).map(row => row.id);
  const pending = (table: string) => allPages<PendingSource>((start, end) => {
    const query = company(table, 'id, amount').eq('cheque_status', 'pending');
    if (table === 'jde_money_entries') query.lt('amount', 0);
    return query.order('id').range(start, end) as unknown as PromiseLike<Page<PendingSource>>;
  });
  const [allocations, supplierAllocations, supplier_payments, pendingExpenses, money_entries] = await Promise.all([
    inChunks(invoices.map(row => row.id), ids => read<'allocations'>(() =>
      company('jde_payment_allocations', 'invoice_id, amount').in('invoice_id', ids))),
    inChunks(purchaseIds, ids => read<'supplierAllocations'>(() =>
      company('jde_supplier_payment_allocations', 'po_id, amount').in('po_id', ids))),
    pending('jde_supplier_payments'), pending('jde_expenses'), pending('jde_money_entries'),
  ]);
  const forecast = buildChequeForecast(today, cheques, {
    receipts, payments, expenses, invoices, purchases, suppliers, returns, refunds, entries, allocations, supplierAllocations,
  });
  forecast.unregisteredOut = unregisteredOut(cheques, { supplier_payments, expenses: pendingExpenses, money_entries });
  return forecast;
}

export async function listChequeBooks(companyId: string): Promise<import('../cheques').ChequeBook[]> {
  const { data, error } = await getClient().from('jde_cheque_books').select('*').eq('company_id', companyId).order('received_on', { ascending: true });
  if (error) throw error;
  return (data as import('../cheques').ChequeBook[]) ?? [];
}

export async function insertCheque(row: ChequeInsert): Promise<import('../cheques').ChequeRow> {
  const { data, error } = await getClient().from('jde_cheques').insert(row).select('*').single();
  if (error) throw error;
  return data as import('../cheques').ChequeRow;
}

export async function getCheque(companyId: string, id: string): Promise<import('../cheques').ChequeRow | null> {
  const { data, error } = await getClient().from('jde_cheques').select('*').eq('company_id', companyId).eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as import('../cheques').ChequeRow | null) ?? null;
}

export async function getChequeForSource(companyId: string, sourceTable: string, sourceId: string): Promise<import('../cheques').ChequeRow | null> {
  const { data, error } = await getClient().from('jde_cheques').select('*').eq('company_id', companyId)
    .eq('source_table', sourceTable).eq('source_id', sourceId).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return (data as import('../cheques').ChequeRow | null) ?? null;
}

export async function updateCheque(companyId: string, id: string, patch: Partial<Omit<ChequeInsert, 'company_id'>> & { reversed?: boolean }): Promise<void> {
  const { error } = await getClient().from('jde_cheques').update(patch).eq('company_id', companyId).eq('id', id);
  if (error) throw error;
}

export async function insertChequeBook(row: { company_id: string; account_id: string; first_no: string; last_no: string; received_on: string; note?: string | null }): Promise<import('../cheques').ChequeBook> {
  const { data, error } = await getClient().from('jde_cheque_books').insert(row).select('*').single();
  if (error) throw error;
  return data as import('../cheques').ChequeBook;
}

export async function deleteChequeBook(companyId: string, id: string): Promise<boolean> {
  const { data, error } = await getClient().from('jde_cheque_books').delete().eq('company_id', companyId).eq('id', id).select('id');
  if (error) throw error;
  return ((data as unknown[]) ?? []).length > 0;
}

/** What a cheque was written for, read from the payment, expense or entry it paid. */
export async function getMoneySourceRow(companyId: string, table: MoneySourceTable, id: string): Promise<{ date: string; amount: number; party: string; partyType: 'supplier' | 'customer' | 'other' } | null> {
  const columns: Record<MoneySourceTable, string> = {
    payments_received: 'date, amount, customer',
    supplier_payments: 'date, amount, supplier',
    expenses: 'date, amount, category, description',
    money_entries: 'date, amount, party, kind',
  };
  const { data, error } = await getClient().from(MONEY_SOURCE_TABLE[table]).select(columns[table]).eq('company_id', companyId).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as Record<string, unknown>;
  const party = table === 'payments_received' ? row.customer : table === 'supplier_payments' ? row.supplier : table === 'expenses' ? (row.description || row.category) : row.party;
  const partyType = table === 'payments_received' ? 'customer' : table === 'supplier_payments' ? 'supplier'
    : table === 'money_entries' && String(row.kind ?? '').startsWith('purchase') ? 'supplier'
      : table === 'money_entries' && String(row.kind ?? '').startsWith('sale') ? 'customer' : 'other';
  return { date: String(row.date ?? ''), amount: Math.abs(Number(row.amount) || 0), party: String(party ?? ''), partyType };
}

export async function reverseSupplierPayment(companyId: string, paymentId: string): Promise<{ reversed_amount: number; orders_touched: number }> {
  const { data, error } = await getClient().rpc('jde_reverse_supplier_payment', { p_company_id: companyId, p_payment_id: paymentId }).single();
  if (error) throw error;
  return data as { reversed_amount: number; orders_touched: number };
}

export async function unpayPurchase(companyId: string, poId: string, amount: number): Promise<number> {
  const { data, error } = await getClient().rpc('jde_unpay_purchase', { p_company_id: companyId, p_po_id: poId, p_amount: amount });
  if (error) throw error;
  return Number(data) || 0;
}

export async function unpayInvoice(companyId: string, invoiceId: string, amount: number): Promise<number> {
  const { data, error } = await getClient().rpc('jde_unpay_invoice', { p_company_id: companyId, p_invoice_id: invoiceId, p_amount: amount });
  if (error) throw error;
  return Number(data) || 0;
}

export async function getMoneyEntry(companyId: string, id: string): Promise<import('../money-book').MoneyEntryRow | null> {
  const { data, error } = await getClient().from('jde_money_entries').select('*').eq('company_id', companyId).eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as import('../money-book').MoneyEntryRow | null) ?? null;
}

// ─── Parts Lookup: a supplier's price list kept as a reference, never stock ──────────────────────
// (scripts/reference-price-lists.sql, lib/reference-parts.ts)

export type ReferenceList = { id: string; name: string; file_name: string; row_count: number; created_at: string; brand: string };

const REFERENCE_COLUMNS = 'part_number, description, dealer_price, retail_price, mrp, hsn_code, gst_percent, cat1, cat2, part_type, machine, fits_3dx';

/** The company's price list in use: the newest one whose upload finished. */
export async function activeReferenceList(companyId: string): Promise<ReferenceList | null> {
  const { data, error } = await getClient()
    .from('jde_reference_lists')
    .select('id, name, file_name, row_count, created_at, brand')
    .eq('company_id', companyId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as ReferenceList | null) ?? null;
}

export type ReferenceSearch = {
  /** Every word must be in the part number and description (lib/reference-parts.ts searchWords). */
  words: string[];
  partType?: string;
  /** A machine name; "Backhoe loader" also finds "Backhoe loader (3DX)". */
  machine?: string;
  fits?: string;
  offset: number;
  limit: number;
};

/** One page of a price list's parts that match a search, and how many match in all. */
export async function searchReferenceParts(listId: string, search: ReferenceSearch): Promise<{ rows: ReferencePart[]; total: number }> {
  let query = getClient().from('jde_reference_parts').select(REFERENCE_COLUMNS, { count: 'exact' }).eq('list_id', listId);
  for (const word of search.words) query = query.ilike('search_key', `%${word}%`);
  if (search.partType) query = query.eq('part_type', search.partType);
  if (search.machine) query = query.ilike('machine', `${search.machine}%`);
  if (search.fits) query = query.eq('fits_3dx', search.fits);
  const { data, error, count } = await query.order('part_key').range(search.offset, search.offset + search.limit - 1);
  if (error) throw error;
  return { rows: (data ?? []) as unknown as ReferencePart[], total: count ?? 0 };
}

/** The parts whose part number is exactly this one (letters and digits only), for the top of a search. */
export async function referencePartsByKey(listId: string, key: string): Promise<ReferencePart[]> {
  const { data, error } = await getClient().from('jde_reference_parts').select(REFERENCE_COLUMNS).eq('list_id', listId).eq('part_key', key).limit(5);
  if (error) throw error;
  return (data ?? []) as unknown as ReferencePart[];
}

/** Reclassify an existing list without reimporting it. A stable id cursor visits every row,
 * including rows outside the current search/page. Only derived part_type is changed; prices,
 * machine tags, local names and stock are untouched. Retrying a batch is safe. */
export async function refreshReferenceCategories(companyId: string, listId: string, afterId: number = 0): Promise<{
  scanned: number; changed: number; nextCursor: number | null;
}> {
  if (!Number.isSafeInteger(afterId) || afterId < 0) throw new Error('Invalid category refresh cursor.');
  const batchSize = 500;
  const client = getClient();
  const { data, error } = await client.from('jde_reference_parts')
    .select('id, description, part_type').eq('company_id', companyId).eq('list_id', listId)
    .gt('id', afterId).order('id').limit(batchSize);
  if (error) throw error;
  const rows = (data ?? []) as { id: number; description: string; part_type: string }[];
  const updates = new Map<string, number[]>();
  for (const row of rows) {
    if (!Number.isSafeInteger(row.id) || row.id <= afterId) throw new Error('Invalid reference part id.');
    const category = partType(row.description);
    if (category !== row.part_type) updates.set(category, [...(updates.get(category) ?? []), row.id]);
  }
  let changed = 0;
  for (const [category, ids] of updates) {
    const { error: updateError } = await client.from('jde_reference_parts').update({ part_type: category })
      .eq('company_id', companyId).eq('list_id', listId).in('id', ids);
    if (updateError) throw updateError;
    changed += ids.length;
  }
  return { scanned: rows.length, changed, nextCursor: rows.length === batchSize ? rows[rows.length - 1].id : null };
}

// ─── Parts Lookup: the shop's own (local) names for a part (scripts/part-local-names.sql) ─────────

export type LocalName = { part_key: string; name: string };

/** The local names of these parts (by part key), oldest first. */
export async function localNamesFor(companyId: string, keys: string[]): Promise<Map<string, string[]>> {
  const names = new Map<string, string[]>();
  const wanted = Array.from(new Set(keys.filter(Boolean)));
  if (wanted.length === 0) return names;
  const { data, error } = await getClient()
    .from('jde_part_local_names')
    .select('part_key, name')
    .eq('company_id', companyId)
    .in('part_key', wanted)
    .order('created_at');
  if (error) throw error;
  for (const row of (data ?? []) as LocalName[]) names.set(row.part_key, [...(names.get(row.part_key) ?? []), row.name]);
  return names;
}

/** Every local name the company has given, by part key, for writing into a price list as it loads. */
export async function allLocalNames(companyId: string): Promise<Map<string, string[]>> {
  const names = new Map<string, string[]>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await getClient()
      .from('jde_part_local_names')
      .select('part_key, name')
      .eq('company_id', companyId)
      .order('created_at')
      .order('id')
      .range(from, from + 999);
    if (error) throw error;
    const rows = (data ?? []) as LocalName[];
    for (const row of rows) names.set(row.part_key, [...(names.get(row.part_key) ?? []), row.name]);
    if (rows.length < 1000) return names;
  }
}

/** Saves a local name for a part. False when the part already has that name. */
export async function addLocalName(companyId: string, entry: { partKey: string; partNumber: string; name: string; nameKey: string; addedBy: string }): Promise<boolean> {
  const { error } = await getClient().from('jde_part_local_names').insert({
    company_id: companyId, part_key: entry.partKey, part_number: entry.partNumber, name: entry.name, name_key: entry.nameKey, added_by: entry.addedBy,
  });
  if (error && error.code === '23505') return false;
  if (error) throw error;
  return true;
}

/** Takes a local name off a part. False when it did not have it. */
export async function removeLocalName(companyId: string, partKey: string, nameKey: string): Promise<boolean> {
  const { data, error } = await getClient()
    .from('jde_part_local_names')
    .delete()
    .eq('company_id', companyId)
    .eq('part_key', partKey)
    .eq('name_key', nameKey)
    .select('id');
  if (error) throw error;
  return (data ?? []).length > 0;
}

/** Writes a part's local names into the search key of its lines in the company's price lists (the one
 *  in use and any still loading), so the Lookup search finds it by them. */
export async function refreshReferenceSearchKeys(companyId: string, partKey: string, localNames: readonly string[]): Promise<void> {
  const client = getClient();
  const { data: lists, error: listError } = await client.from('jde_reference_lists').select('id').eq('company_id', companyId);
  if (listError) throw listError;
  const listIds = ((lists ?? []) as Array<{ id: string }>).map((list) => list.id);
  if (listIds.length === 0) return;
  const { data, error } = await client
    .from('jde_reference_parts')
    .select('id, part_number, description, search_key')
    .in('list_id', listIds)
    .eq('part_key', partKey)
    .limit(50);
  if (error) throw error;
  for (const line of (data ?? []) as Array<{ id: number; part_number: string; description: string; search_key: string }>) {
    const searchKey = searchKeyFor(line, localNames);
    if (searchKey === line.search_key) continue;
    const { error: updateError } = await client.from('jde_reference_parts').update({ search_key: searchKey }).eq('id', line.id);
    if (updateError) throw updateError;
  }
}

/** Starts loading a new price list. It is not used until finishReferenceList swaps it in. */
export async function createReferenceList(companyId: string, name: string, fileName: string, uploadedBy: string, brand = 'JCB'): Promise<string> {
  const { data, error } = await getClient()
    .from('jde_reference_lists')
    .insert({ company_id: companyId, name, file_name: fileName, uploaded_by: uploadedBy, status: 'loading', brand })
    .select('id')
    .single();
  if (error) throw error;
  return String((data as { id: string }).id);
}

/** Sets whose price list the company's list in use is (scripts/reference-list-brand.sql). Returns
 *  the list as it now is, or null when the company has no list in use. */
export async function setReferenceListBrand(companyId: string, brand: string): Promise<ReferenceList | null> {
  const list = await activeReferenceList(companyId);
  if (!list) return null;
  const { error } = await getClient().from('jde_reference_lists').update({ brand }).eq('company_id', companyId).eq('id', list.id);
  if (error) throw error;
  return { ...list, brand };
}

/** A list that is still loading, when it belongs to this company. */
export async function loadingReferenceList(companyId: string, listId: string): Promise<{ id: string; name: string } | null> {
  const { data, error } = await getClient()
    .from('jde_reference_lists')
    .select('id, name')
    .eq('company_id', companyId)
    .eq('id', listId)
    .eq('status', 'loading')
    .maybeSingle();
  if (error) throw error;
  return (data as { id: string; name: string } | null) ?? null;
}

/** Adds lines to a list that is loading, a thousand at a time. */
export async function insertReferenceParts(companyId: string, listId: string, records: ReferenceRecord[]): Promise<void> {
  for (let at = 0; at < records.length; at += 1000) {
    const batch = records.slice(at, at + 1000).map((record) => ({ ...record, list_id: listId, company_id: companyId }));
    const { error } = await getClient().from('jde_reference_parts').insert(batch);
    if (error) throw error;
  }
}

/** Swaps a fully loaded list in for the company's old one, which is deleted with its parts (and so
 *  is any earlier upload that never finished). Returns how many parts the new list holds. */
export async function finishReferenceList(companyId: string, listId: string): Promise<number> {
  const client = getClient();
  const { count, error: countError } = await client.from('jde_reference_parts').select('id', { count: 'exact', head: true }).eq('list_id', listId);
  if (countError) throw countError;
  const rowCount = count ?? 0;
  const { error: updateError } = await client
    .from('jde_reference_lists')
    .update({ status: 'active', row_count: rowCount })
    .eq('company_id', companyId)
    .eq('id', listId);
  if (updateError) throw updateError;
  const { error: deleteError } = await client.from('jde_reference_lists').delete().eq('company_id', companyId).neq('id', listId);
  if (deleteError) throw deleteError;
  return rowCount;
}

/** Check a supplier payment before it changes the purchases. The register keeps stopped,
 *  bounced and spoiled leaves too. Only a retry can refer to a leaf already in the book. */
export async function supplierChequeHistory(companyId: string, accountId: string | null, numbers: string[], references: string[]): Promise<import('../supplier-cheques').SupplierChequeHistory> {
  const client = getClient();
  const [previous, leaves] = await Promise.all([
    client.from('jde_supplier_payments').select('id, reference, supplier_id, date, amount')
      .eq('company_id', companyId).in('reference', references),
    accountId && numbers.length
      ? client.from('jde_cheques').select('cheque_no, source_table, source_id')
        .eq('company_id', companyId).eq('direction', 'out').eq('account_id', accountId).in('cheque_no', numbers)
      : { data: [], error: null },
  ]);
  if (previous.error) throw previous.error;
  if (leaves.error) throw leaves.error;
  const payments = previous.data ?? [];
  const used = leaves.data ?? [];
  if (!payments.length) return { payments, used, registered: [] };
  const { data, error } = await client.from('jde_cheques').select('account_id, cheque_no, cheque_date, source_id')
    .eq('company_id', companyId).eq('source_table', 'supplier_payments').in('source_id', payments.map((row) => row.id));
  if (error) throw error;
  return { payments, used, registered: data ?? [] };
}
