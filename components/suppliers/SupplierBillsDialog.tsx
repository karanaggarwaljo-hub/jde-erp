'use client';

/**
 * Every bill of one supplier, opened by clicking the supplier on the Suppliers page (the window
 * itself: components/PartyBillsDialog.tsx). A bill's parts come from its purchase lines, and its
 * scanned or attached bill opens in a new tab where one was kept.
 */

import { useEffect, useMemo, useState } from 'react';
import PartyBillsDialog, { type BillLine } from '@/components/PartyBillsDialog';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { supplierBills, type SupplierPurchase } from '@/lib/party-bills';

type PoItem = { id: string; po_id: string; part_number: string; name: string; qty: number | string; unit_cost: number | string; line_total: number | string };

export default function SupplierBillsDialog({ companyId, supplier, purchases, onClose, onPay }: {
  companyId: string;
  supplier: { name: string; gstin?: string | null; phone?: string | null; balance?: number | string | null };
  purchases: readonly SupplierPurchase[];
  onClose: () => void;
  /** Opens the payment window for this supplier. */
  onPay?: () => void;
}) {
  const { rows: poItems } = useCompanyTable<PoItem>('po_items');
  const bills = useMemo(() => supplierBills(purchases, supplier.name), [purchases, supplier.name]);
  const [kept, setKept] = useState<Record<string, unknown>>({});

  // Which purchases have their supplier bill kept as a file (a scan or an attached photo or PDF).
  useEffect(() => {
    let alive = true;
    fetch(`/api/purchases/bill?companyId=${encodeURIComponent(companyId)}&list=1`)
      .then((response) => (response.ok ? response.json() : {}))
      .then((data) => { if (alive && data && typeof data === 'object') setKept(data as Record<string, unknown>); })
      .catch(() => {});
    return () => { alive = false; };
  }, [companyId]);

  const linesOf = (purchaseId: string): BillLine[] => poItems
    .filter((item) => item.po_id === purchaseId)
    .map((item) => ({ id: item.id, partNumber: item.part_number, name: item.name, qty: Number(item.qty), rate: Number(item.unit_cost), amount: Number(item.line_total) }));

  return (
    <PartyBillsDialog
      kind="supplier"
      party={supplier}
      bills={bills}
      linesOf={linesOf}
      linkOf={(bill) => (kept[bill.id]
        ? { href: `/api/purchases/bill?companyId=${encodeURIComponent(companyId)}&purchaseId=${encodeURIComponent(bill.id)}`, label: 'Open', title: 'Open the supplier bill' }
        : null)}
      onClose={onClose}
      onPay={onPay}
      payLabel={`Pay ${supplier.name.split(' ')[0]}`}
    />
  );
}
