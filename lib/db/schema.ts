export type TableSchema = {
  primaryKey: string;
  /** When true, rows belong to a company (company_id column) and reads/writes are scoped to the active company. */
  companyScoped?: boolean;
  /**
   * When true, the browser may create, edit and delete these rows through /api/local/[table].
   *
   * This is an allowlist, and the default is no. Everything the business runs on — invoices and
   * their lines, purchase orders, goods received, stock batches and what consumed them, returns,
   * quotations, payments, write-offs — is a TRANSACTION: writing one row of it correctly means
   * writing several others in the same breath (stock drawn or put back, a balance moved, a
   * document numbered). Those writes go through their own routes, which call one database
   * function that does the whole thing or none of it.
   *
   * Left generic, a single PATCH could mark a purchase order paid without touching the payable,
   * or change an invoice total without the customer's balance following. The rows below are the
   * ones where a plain edit really is the whole change: names, prices, contact details, catalogue
   * copy — master data, not events that already happened.
   */
  writable?: boolean;
  /** Only the owner may read or change these through /api/local/[table]: who works here and what
   *  they may do, and the companies themselves. */
  ownerOnly?: boolean;
};

export const TABLES: Record<string, TableSchema> = {
  companies: { primaryKey: 'id', writable: true, ownerOnly: true },
  products: { primaryKey: 'id', companyScoped: true, writable: true },
  customers: { primaryKey: 'id', companyScoped: true, writable: true },
  suppliers: { primaryKey: 'id', companyScoped: true, writable: true },
  invoices: { primaryKey: 'id', companyScoped: true },
  quotations: { primaryKey: 'id', companyScoped: true },
  purchase_orders: { primaryKey: 'id', companyScoped: true },
  grns: { primaryKey: 'id', companyScoped: true },
  invoice_items: { primaryKey: 'id', companyScoped: true },
  po_items: { primaryKey: 'id', companyScoped: true },
  expenses: { primaryKey: 'id', companyScoped: true },
  users: { primaryKey: 'email', companyScoped: true, writable: true, ownerOnly: true },
  stock_layers: { primaryKey: 'id', companyScoped: true },
  stock_consumptions: { primaryKey: 'id', companyScoped: true },
  catalog_products: { primaryKey: 'id', companyScoped: true, writable: true },
  catalog_leads: { primaryKey: 'id', companyScoped: true, writable: true },
  catalog_events: { primaryKey: 'id', companyScoped: true },
  payments_received: { primaryKey: 'id', companyScoped: true },
  payment_allocations: { primaryKey: 'id', companyScoped: true },
  // Read-only for the Purchases screen's bill-matching worksheet, which has to show what was
  // credited back against each purchase. Writing one goes through jde_record_purchase_return.
  purchase_returns: { primaryKey: 'id', companyScoped: true },
  // Read-only for the Sales screen, so it can grey out Edit on an invoice that already has
  // goods back against it and say why, rather than letting the owner hit a database refusal.
  sales_returns: { primaryKey: 'id', companyScoped: true },
  // Machines in for repair (lib/job-cards.ts). Plain details only: the parts a job takes live on its
  // draft bill, which Sales writes through its own route, so a job card edit moves no stock or money.
  job_cards: { primaryKey: 'id', companyScoped: true, writable: true },
  // Articles for the company website (scripts/blog-posts.sql, lib/blog.ts). Website copy, like a
  // catalogue listing: an edit or a publish moves no stock and no money.
  blog_posts: { primaryKey: 'id', companyScoped: true, writable: true },
  // What each supplier calls a part (scripts/supplier-part-names.sql, lib/import-matching.ts): kept
  // when a bill line is linked by hand, so that supplier's next bill matches it. Moves nothing.
  supplier_part_names: { primaryKey: 'id', companyScoped: true, writable: true },
};

/**
 * Tables a restore needs that no screen ever reads.
 *
 * TABLES above is the browser-reachable surface — adding a table to it exposes that table
 * through /api/local/[table]. A backup has the opposite requirement: it has to carry everything,
 * whether or not a screen reads it. Sharing one list between the two meant a table could only be
 * backed up by also being published to the browser, so five never were.
 *
 * Every entry here is the detail behind a header that IS in TABLES. Without them a restore brings
 * back quotations and credit notes as headers with no lines, no purchase returns at all, and no
 * record of who was let off what — while reporting success, because the headers all arrived.
 * Found on 9 September 2026 by comparing the live database against a real snapshot; every one of
 * these tables had been missing from every backup ever taken.
 */
export const BACKUP_ONLY_TABLES: Record<string, TableSchema> = {
  quotation_items: { primaryKey: 'id', companyScoped: true },
  sales_return_items: { primaryKey: 'id', companyScoped: true },
  purchase_return_items: { primaryKey: 'id', companyScoped: true },
  // The settlement audit trail: WOFF-#### rows saying how much a customer was let off, when, and
  // why. The invoices themselves carry the amount, but only this says who decided it.
  invoice_writeoffs: { primaryKey: 'id', companyScoped: true },
  // SPAY-#### rows: what was actually paid to a supplier, when, and which purchase orders it was
  // put against. The orders carry their own paid amounts, but only these say that one payment
  // happened and covered them — the same reason the customer side keeps payments_received.
  supplier_payments: { primaryKey: 'id', companyScoped: true },
  supplier_payment_allocations: { primaryKey: 'id', companyScoped: true },
  // Who changed what, and when. Deliberately not in TABLES: the log records what everyone did, so
  // it is read through its own owner-only route rather than published to every logged-in browser.
  // A restore without it loses the evidence of everything that happened before the restore.
  audit_log: { primaryKey: 'id', companyScoped: true },
  // The highest number each kind of document has reached (scripts/start-fresh.sql). Without it a
  // restore after a fresh start would let numbers already given to customers be issued again.
  number_floors: { primaryKey: 'prefix' },
  // scripts/cash-bank.sql. Cash & Bank was removed (2026-10-19); these now hold the owner's banks
  // (which cheque books are for) and the records behind cheques taken or paid inside bills and
  // purchases, which a bounce undoes. Older rows from Cash & Bank stay as history.
  money_accounts: { primaryKey: 'id', companyScoped: true },
  money_entries: { primaryKey: 'id', companyScoped: true },
  // The cheque register and cheque books (scripts/cheques.sql).
  cheques: { primaryKey: 'id', companyScoped: true },
  cheque_books: { primaryKey: 'id', companyScoped: true },
  // Which purchase each kept supplier bill belongs to, and where it is in Google Drive. The files
  // themselves are in the Drive (or the jde-bill-inbox bucket); without these rows a restore would
  // leave every bill in the Drive unreachable from its purchase.
  purchase_bills: { primaryKey: 'id', companyScoped: true },
};

/**
 * jde_ tables deliberately left out of a backup, named so that "not in the list" can never again
 * be indistinguishable from "nobody noticed it". Both rebuild themselves from scratch:
 * ai_cache is stored AI answers, and adaptive_platform_outbox is a queue of events already sent.
 * Restoring either would be restoring stale work, not data.
 *
 * invoice_files is derived the same way: every invoice PDF is drawn again from its invoice. The two
 * Google Drive tables hold the owner's Google client secret and each company's Drive key; a backup
 * is a downloadable file, and those must never be in one. After a restore, Drive is connected again
 * from Settings.
 */
export const NOT_BACKED_UP = ['ai_cache', 'adaptive_platform_outbox', 'invoice_files', 'drive_app', 'drive_connections'] as const;

/** Every table a restore has to put back. The superset the backup job walks. */
export const BACKUP_TABLES: Record<string, TableSchema> = { ...TABLES, ...BACKUP_ONLY_TABLES };

export type TableName = keyof typeof TABLES;

/** Whether /api/local/[table] may create, edit or delete rows of this table. See `writable` above:
 *  anything that is part of a transaction is deliberately absent, and stays read-only there. */
export function isWritableTable(table: TableName): boolean {
  // Defensive on a name that is not in TABLES at all: the routes reject those with a 404 before
  // reaching this, and a table that is only in BACKUP_ONLY_TABLES is not browser-reachable at
  // all, but "unknown" must never read as "writable".
  return Boolean(TABLES[table]?.writable);
}
