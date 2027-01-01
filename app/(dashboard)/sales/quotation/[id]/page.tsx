'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Printer } from 'lucide-react';
import { useCompany } from '@/components/CompanyProvider';
import QuotationSheet from '@/components/sales/QuotationSheet';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { getQuotation, type QuotationDetail } from '@/lib/client-quotations';
import { type Customer } from '@/lib/sales-types';

const STATUS_LABEL: Record<string, string> = {
  // Shown above the sheet, on screen only. A draft also says so on the sheet itself, rather than
  // pretending to be a finished document (components/sales/QuotationSheet.tsx).
  draft: 'Draft — not yet confirmed',
  final: 'Final',
  sent: 'Sent',
  accepted: 'Accepted',
  converted: 'Converted to Invoice',
  cancelled: 'Cancelled',
};

/**
 * A printable quotation on the shop's letterhead — the counterpart to app/(dashboard)/sales/invoice/[id], and
 * fixing the same bug that page fixed for invoices: the Quotation view modal's own "Print" button
 * used to call window.print() on the whole dashboard screen, not the quotation.
 *
 * Unlike the invoice page, this one fetches its data live from GET /api/sales/quotation rather
 * than reading an already-loaded table: quotation line items live in jde_quotation_items, which
 * nothing else on this page's route loads into a useCompanyTable cache, and quotations are looked
 * up one at a time (never a list of many open at once) so a dedicated fetch costs nothing extra.
 */
export default function SalesQuotationPrintPage() {
  const { id } = useParams<{ id: string }>();
  const { activeCompany } = useCompany();
  const { rows: customers } = useCompanyTable<Customer>('customers');

  const [quotation, setQuotation] = useState<QuotationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeCompany || !id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const detail = await getQuotation(id, activeCompany.id);
        if (!cancelled) setQuotation(detail);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Quotation could not be loaded.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [activeCompany, id]);

  if (loading) {
    return <div className="empty-state"><p className="empty-state-title">Loading quotation…</p></div>;
  }

  if (error || !quotation) {
    return (
      <div className="empty-state">
        <p className="empty-state-title">Quotation not found</p>
        <p className="empty-state-desc">{error || 'It may have been deleted, or belongs to a different company.'}</p>
        <Link href="/sales" className="btn btn-secondary" style={{ marginTop: '14px' }}><ArrowLeft size={14} /> Back to Sales</Link>
      </div>
    );
  }

  // Prefer the id this quotation was actually saved against — more reliable than a name match,
  // and available on every quotation (unlike invoices, which predate this column and still match
  // by name — see the invoice print page for that pattern).
  const customer = quotation.customer_id
    ? customers.find((row) => row.id === quotation.customer_id)
    : customers.find((row) => row.name === quotation.customer);

  return (
    <div>
      <div className="no-print flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: 8 }}>
        <Link href="/sales" className="btn btn-ghost btn-sm"><ArrowLeft size={14} /> Back to Sales</Link>
        <div className="flex gap-2 items-center" style={{ flexWrap: 'wrap' }}>
          <span className="text-muted text-sm">{STATUS_LABEL[quotation.status] ?? quotation.status}</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> Print / Save as PDF
          </button>
        </div>
      </div>

      <div className="invoice-sheet" style={{ background: '#fff', overflowX: 'auto' }}>
        <QuotationSheet quotation={quotation} company={activeCompany} customer={customer} />
      </div>
    </div>
  );
}
