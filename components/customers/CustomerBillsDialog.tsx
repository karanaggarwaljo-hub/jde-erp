'use client';

/**
 * Every bill of one customer, opened by clicking the customer on the Customers page (the window
 * itself: components/PartyBillsDialog.tsx). A bill's parts come from its bill lines, and View opens
 * the bill to see or print it, in a new tab.
 */

import { useMemo } from 'react';
import PartyBillsDialog, { type BillLine } from '@/components/PartyBillsDialog';
import { customerBills, type CustomerInvoice } from '@/lib/party-bills';

export type CustomerBillItem = {
  id: string;
  invoice_id: string;
  part_number?: string | null;
  name?: string | null;
  qty?: number | string | null;
  unit_price?: number | string | null;
  line_total: number | string;
};

export default function CustomerBillsDialog({ customer, invoices, items, onClose, onReceive }: {
  customer: { name: string; gstin?: string | null; phone?: string | null; balance?: number | string | null };
  invoices: readonly CustomerInvoice[];
  items: readonly CustomerBillItem[];
  onClose: () => void;
  /** Opens the money-received window for this customer. */
  onReceive?: () => void;
}) {
  const bills = useMemo(() => customerBills(invoices, customer.name), [invoices, customer.name]);

  const linesOf = (invoiceId: string): BillLine[] => items
    .filter((item) => item.invoice_id === invoiceId)
    .map((item) => ({
      id: item.id, partNumber: item.part_number ?? '', name: item.name ?? '',
      qty: Number(item.qty) || 0, rate: Number(item.unit_price) || 0, amount: Number(item.line_total) || 0,
    }));

  return (
    <PartyBillsDialog
      kind="customer"
      party={customer}
      bills={bills}
      linesOf={linesOf}
      linkOf={(bill) => ({ href: `/sales/invoice/${encodeURIComponent(bill.id)}`, label: 'View', title: 'View or print this bill' })}
      onClose={onClose}
      onPay={onReceive}
      payLabel="Money received"
    />
  );
}
