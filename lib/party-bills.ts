/**
 * One supplier's or one customer's bills, for the window that opens when a name is clicked on the
 * Suppliers or Customers page (components/PartyBillsDialog.tsx). The owner (December 2026): "when I
 * click on the supplier a window opens in which I can see all the bills of that particular supplier",
 * then "add the same window for the customers page also".
 *
 * A supplier's bill is a purchase recorded from them (jde_purchase_orders), with their own bill number
 * when one was typed or scanned; a purchase not yet received owes nothing yet. A customer's bill is a
 * sales bill (jde_invoices); what is still owed follows lib/invoice-balance.ts, so a draft or a cancelled
 * bill owes nothing and an amount let go at settlement is not owed either.
 */

import { purchaseDue } from './purchase-balance';
import { round2 } from '@/lib/money';
import { invoiceBalanceDue, invoiceWrittenOff } from '@/lib/invoice-balance';

export type SupplierPurchase = {
  return_credit?: number;
  id: string;
  supplier: string;
  date: string;
  total: number | string;
  paid: number | string;
  status: string;
  items?: number | string | null;
  supplier_invoice_no?: string | null;
  supplier_invoice_date?: string | null;
  gst_amount?: number | string | null;
};

export type CustomerInvoice = {
  id: string;
  customer: string;
  date: string;
  total: number | string;
  paid: number | string;
  status: string;
  items?: number | string | null;
  gst_amount?: number | string | null;
  settlement_write_off?: number | string | null;
};

export type BillState = 'paid' | 'part' | 'unpaid' | 'not_received' | 'settled' | 'draft' | 'cancelled';

export type PartyBill = {
  id: string;
  date: string;
  /** The supplier's own bill number, '' when none was recorded (always '' for a customer's bill). */
  billNo: string;
  billDate: string;
  items: number;
  total: number;
  paid: number;
  due: number;
  /** Let go when the bill was settled for less (customers only). */
  writtenOff: number;
  gst: number;
  state: BillState;
  /** False for a draft or cancelled sales bill: listed, but left out of the totals. */
  counted: boolean;
};

export const BILL_STATE_LABEL: Record<BillState, string> = {
  paid: 'Paid',
  part: 'Part paid',
  unpaid: 'Unpaid',
  not_received: 'Not received yet',
  settled: 'Settled',
  draft: 'Draft',
  cancelled: 'Cancelled',
};

const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const newestFirst = (a: PartyBill, b: PartyBill) =>
  b.date.localeCompare(a.date) || b.id.localeCompare(a.id, undefined, { numeric: true });

/** The bills of one supplier, newest first (by date, then by purchase number). */
export function supplierBills(purchases: readonly SupplierPurchase[], supplierName: string): PartyBill[] {
  return purchases
    .filter((purchase) => purchase.supplier === supplierName)
    .map((purchase): PartyBill => {
      const total = round2(num(purchase.total));
      const paid = round2(num(purchase.paid));
      const received = purchase.status === 'received';
      const due = purchaseDue(purchase);
      const state: BillState = !received ? 'not_received' : due <= 0.009 ? 'paid' : paid > 0 ? 'part' : 'unpaid';
      return {
        id: purchase.id,
        date: purchase.date ?? '',
        billNo: String(purchase.supplier_invoice_no ?? '').trim(),
        billDate: String(purchase.supplier_invoice_date ?? '').trim(),
        items: num(purchase.items),
        total,
        paid,
        due,
        writtenOff: 0,
        gst: round2(num(purchase.gst_amount)),
        state,
        counted: true,
      };
    })
    .sort(newestFirst);
}

/** The sales bills of one customer, newest first (by date, then by bill number). */
export function customerBills(invoices: readonly CustomerInvoice[], customerName: string): PartyBill[] {
  return invoices
    .filter((invoice) => invoice.customer === customerName)
    .map((invoice): PartyBill => {
      const total = round2(num(invoice.total));
      const paid = round2(num(invoice.paid));
      const due = round2(invoiceBalanceDue(invoice));
      const writtenOff = round2(invoiceWrittenOff(invoice));
      const counted = invoice.status !== 'draft' && invoice.status !== 'cancelled';
      const state: BillState = invoice.status === 'draft' ? 'draft'
        : invoice.status === 'cancelled' ? 'cancelled'
        : due > 0.009 ? (paid > 0 ? 'part' : 'unpaid')
        : writtenOff > 0.009 ? 'settled' : 'paid';
      return {
        id: invoice.id,
        date: invoice.date ?? '',
        billNo: '',
        billDate: '',
        items: num(invoice.items),
        total,
        paid,
        due,
        writtenOff,
        gst: round2(num(invoice.gst_amount)),
        state,
        counted,
      };
    })
    .sort(newestFirst);
}

/** What the bills come to together. Drafts and cancelled sales bills are listed but not added in. */
export function billTotals(bills: readonly PartyBill[]): { count: number; total: number; paid: number; due: number; unpaid: number } {
  const counted = bills.filter((bill) => bill.counted);
  return {
    count: counted.length,
    total: round2(counted.reduce((sum, bill) => sum + bill.total, 0)),
    paid: round2(counted.reduce((sum, bill) => sum + bill.paid, 0)),
    due: round2(counted.reduce((sum, bill) => sum + bill.due, 0)),
    unpaid: counted.filter((bill) => bill.due > 0.009).length,
  };
}
