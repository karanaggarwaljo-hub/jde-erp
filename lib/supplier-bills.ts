/**
 * One supplier's bills, for the window that opens when a supplier is clicked on the Suppliers page
 * (components/suppliers/SupplierBillsDialog.tsx). The owner (December 2026): "when I click on the
 * supplier a window opens in which I can see all the bills of that particular supplier".
 *
 * A bill here is a purchase recorded from that supplier (jde_purchase_orders), with the supplier's own
 * bill number when one was typed or scanned. What is still owed on each is its total less what has
 * been paid against it; a purchase not yet received owes nothing yet.
 */

import { round2 } from '@/lib/money';

export type SupplierPurchase = {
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

export type BillState = 'paid' | 'part' | 'unpaid' | 'not_received';

export type SupplierBill = {
  id: string;
  date: string;
  /** The supplier's own bill number, '' when none was recorded. */
  billNo: string;
  billDate: string;
  items: number;
  total: number;
  paid: number;
  due: number;
  gst: number;
  state: BillState;
};

export const BILL_STATE_LABEL: Record<BillState, string> = {
  paid: 'Paid',
  part: 'Part paid',
  unpaid: 'Unpaid',
  not_received: 'Not received yet',
};

const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** The bills of one supplier, newest first (by date, then by purchase number). */
export function supplierBills(purchases: readonly SupplierPurchase[], supplierName: string): SupplierBill[] {
  return purchases
    .filter((purchase) => purchase.supplier === supplierName)
    .map((purchase): SupplierBill => {
      const total = round2(num(purchase.total));
      const paid = round2(num(purchase.paid));
      const received = purchase.status === 'received';
      const due = received ? Math.max(0, round2(total - paid)) : 0;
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
        gst: round2(num(purchase.gst_amount)),
        state,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, undefined, { numeric: true }));
}

/** What the bills come to together. */
export function billTotals(bills: readonly SupplierBill[]): { count: number; total: number; paid: number; due: number; unpaid: number } {
  return {
    count: bills.length,
    total: round2(bills.reduce((sum, bill) => sum + bill.total, 0)),
    paid: round2(bills.reduce((sum, bill) => sum + bill.paid, 0)),
    due: round2(bills.reduce((sum, bill) => sum + bill.due, 0)),
    unpaid: bills.filter((bill) => bill.due > 0.009).length,
  };
}
