'use client';

import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { useCompany } from '@/components/CompanyProvider';
import { PlainLetterhead } from '@/components/sales/Letterhead';

/**
 * The shop's letterhead with nothing on it, to print and write on by hand or to put a letter on.
 * Opened from Sales → Quotations. What it says comes from Settings → Companies, like the letterhead
 * on a quotation.
 */
export default function PlainLetterheadPage() {
  const { activeCompany } = useCompany();

  if (!activeCompany) {
    return <div className="empty-state"><p className="empty-state-title">Loading your letterhead…</p></div>;
  }

  return (
    <div>
      <div className="no-print flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: 8 }}>
        <Link href="/sales" className="btn btn-ghost btn-sm"><ArrowLeft size={14} /> Back to Sales</Link>
        <div className="flex gap-2 items-center" style={{ flexWrap: 'wrap' }}>
          <span className="text-muted text-sm">For more than one, set Copies in the print window.</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> Print / Save as PDF
          </button>
        </div>
      </div>

      <div className="invoice-sheet" style={{ background: '#fff', overflowX: 'auto' }}>
        <PlainLetterhead company={activeCompany} />
      </div>
    </div>
  );
}
