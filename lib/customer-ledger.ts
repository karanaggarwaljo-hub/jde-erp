/**
 * Merges one customer's invoices and payments into a single chronological timeline with a
 * running balance — the view that answers "this customer bought across three separate days on
 * credit, then paid the running total in one visit" in one place, instead of three invoices with
 * no record connecting them.
 *
 * Kept out of the Sales page as a pure, dependency-free function (like lib/import-matching.ts)
 * so it can be exercised directly by scripts/customer-ledger-check.ts — a wrong sort order or
 * sign here would show the owner an incorrect running balance without ever raising an error.
 *
 * Generic over the caller's own row shapes (constrained to the minimal fields this file actually
 * reads) rather than fixed types: the Sales page needs the *real* Invoice/Payment objects back
 * out of the ledger — to open the existing View Invoice modal or the existing delete-payment
 * confirmation — not a trimmed-down copy missing the fields those already expect.
 */

import { round2 } from './money';
import { istDate } from './daybook';

type Credit = { id: string; invoice_id: string; credit_total: number; refund_or_credit_amount: number; created_at: string };
export type LedgerInvoice = {
  status?: string; paid?: number | string; settlement_write_off?: number | string;
  writeoffs?: Array<{ date: string; amount: number }>; id: string; customer: string; date: string; total: number };
export type LedgerPayment = { id: string; customer: string; date: string; amount: number; created_at: string };
export type LedgerAllocation = { payment_id: string; invoice_id: string; amount: number };

export type LedgerEntry<Invoice extends LedgerInvoice, Payment extends LedgerPayment> =
  | { kind: 'invoice'; date: string; sortKey: string; invoice: Invoice; billed: number; direct: number }
  | { kind: 'adjustment'; date: string; sortKey: string; label: string; credit: number; refunded: number }
  | { kind: 'payment'; date: string; sortKey: string; payment: Payment; appliedTo: { invoiceId: string; amount: number }[] };

export function buildCustomerLedger<Invoice extends LedgerInvoice, Payment extends LedgerPayment>(
  customerName: string,
  invoices: Invoice[],
  payments: Payment[],
  allocations: LedgerAllocation[],
  credits: Credit[] = []
): LedgerEntry<Invoice, Payment>[] {
  const invoiceEntries: LedgerEntry<Invoice, Payment>[] = invoices
    .filter(i => i.customer === customerName && i.status !== 'draft' && i.status !== 'cancelled')
    .flatMap((invoice): LedgerEntry<Invoice, Payment>[] => {
      const { id, date } = invoice;
      const additions: LedgerEntry<Invoice, Payment>[] = [];
      const allocated = allocations.reduce((n, a) => n + (a.invoice_id === id ? Number(a.amount) : 0), 0);
      let billed = Number(invoice.total);
      let direct = Number(invoice.paid ?? 0) - allocated;
      // Invoice totals and paid are already net of returns. Reconstruct the issue event.
      for (const c of credits.filter(c => c.invoice_id === id)) {
        const day = istDate(c.created_at);
        const credit = Number(c.credit_total), refunded = Number(c.refund_or_credit_amount);
        billed += credit;
        direct += refunded;
        additions.push({kind: 'adjustment', date: day, sortKey: day + 'T23:59:59 R' + c.id,
          label: 'Return ' + c.id + ' on ' + id, credit, refunded});
      }
      let remaining = Number(invoice.settlement_write_off ?? 0);
      for (const [index, w] of (invoice.writeoffs ?? [{ date, amount: remaining }]).entries()) {
        const credit = Math.min(remaining, Number(w.amount));
        if (credit > 0) additions.push({kind: 'adjustment', date: w.date, sortKey: w.date + 'T23:59:59 W' + id + '-' + index,
          label: 'Written off on ' + id, credit, refunded: 0});
        remaining = round2(remaining - credit);
      }
      return [{ kind: 'invoice', date, sortKey: date + 'T00:00 ' + id, invoice,
        billed: round2(billed), direct: Math.max(0, round2(direct)) }, ...additions];
    });

  const paymentEntries: LedgerEntry<Invoice, Payment>[] = payments
    .filter((payment) => payment.customer === customerName)
    .map((payment) => ({
      kind: 'payment',
      date: payment.date,
      // created_at breaks same-day ties in the order they actually happened — a plain date
      // string alone can't, since it carries no time. A payment with no usable timestamp sorts
      // last on its date rather than first, so it never looks like it happened before the
      // invoice it was actually applied to. Checked by length rather than a bare `?? fallback`:
      // created_at is `''` (falls past `??`, which only catches null/undefined) for a row with
      // no real timestamp, and slicing that would silently sort the payment first instead.
      sortKey: `${payment.date}T${payment.created_at && payment.created_at.length >= 19 ? payment.created_at.slice(11, 19) : '23:59:59'} ${payment.id}`,
      payment,
      appliedTo: allocations
        .filter((allocation) => allocation.payment_id === payment.id)
        .map((allocation) => ({ invoiceId: allocation.invoice_id, amount: Number(allocation.amount) })),
    }));

  return [...invoiceEntries, ...paymentEntries].sort((a, b) => a.sortKey.localeCompare(b.sortKey));
}

/** Convenience for callers that just want the final running balance, not the full timeline —
 *  e.g. a check script confirming it agrees with the customer's own `balance` column. */
export function runningBalanceAfter<Invoice extends LedgerInvoice, Payment extends LedgerPayment>(
  entries: LedgerEntry<Invoice, Payment>[]
): number {
  return entries.reduce((balance, entry) => round2(balance + ledgerMovement(entry)), 0);
}

export function ledgerMovement(entry: LedgerEntry<LedgerInvoice, LedgerPayment>): number {
  if (entry.kind === 'invoice') return round2(entry.billed - entry.direct);
  if (entry.kind === 'adjustment') return round2(entry.refunded - entry.credit);
  return -Number(entry.payment.amount);
}
