'use client';

import { BadgeCheck, ExternalLink, TriangleAlert } from 'lucide-react';
import { checkGstin, checkedOnLabel, gstPortalSearch, isGstStatus } from '@/lib/gstin';

/**
 * A GST number and what is known about it (lib/gstin.ts): whether it is a real GSTIN, worked out
 * on the spot, and a button that opens the GST department's search, with the number copied, to
 * see whether it is active, suspended or cancelled.
 *
 * `field`: shown under a GSTIN box while it is typed, saying what is wrong in full.
 * `cell` (the default): in a list, the number with a small mark and the button.
 */
export default function GstinCheck({ gstin, variant = 'cell', status, checkedOn }: { gstin: string | null | undefined; variant?: 'cell' | 'field'; status?: string | null; checkedOn?: string | null }) {
  const result = checkGstin(gstin);
  if (result.status === 'empty') {
    return variant === 'cell' ? <span className="text-muted text-sm">Not provided</span> : null;
  }
  const statusButton = result.status === 'ok' && (
    <button type="button" className="btn btn-ghost btn-sm gstin-status-btn" title="Opens the GST portal's taxpayer search with this GSTIN copied: paste it there to see if it is Active, Suspended or Cancelled"
      onClick={() => { void gstPortalSearch(result.gstin); }}>
      <ExternalLink size={12} aria-hidden="true" /> Check status
    </button>
  );

  if (variant === 'field') {
    return result.status === 'ok'
      ? (
        <div className="gstin-check gstin-check-ok text-sm" role="status">
          <BadgeCheck size={14} aria-hidden="true" />
          <span>Correct GSTIN · {result.stateName} · PAN {result.pan}</span>
          {statusButton}
        </div>
      )
      : (
        <div className="gstin-check gstin-check-wrong text-sm" role="alert">
          <TriangleAlert size={14} aria-hidden="true" />
          <span>Wrong GSTIN. {result.problem}</span>
        </div>
      );
  }

  return (
    <div className="gstin-cell">
      <span className="pn-chip">{result.gstin}</span>
      {result.status === 'ok'
        ? <span className="gstin-mark gstin-mark-ok" title={`A correct GSTIN, registered in ${result.stateName}. Use Check status to see if it is active.`}><BadgeCheck size={13} aria-hidden="true" /> {result.stateName}</span>
        : <span className="gstin-mark gstin-mark-wrong" title={result.problem}><TriangleAlert size={13} aria-hidden="true" /> Wrong GSTIN</span>}
      {result.status === 'ok' && isGstStatus(status) && (
        <span className={`badge ${status === 'active' ? 'badge-success' : status === 'suspended' ? 'badge-warning' : 'badge-danger'}`}
          title={checkedOn ? `As shown on the GST portal, checked ${checkedOnLabel(checkedOn)}` : 'As noted from the GST portal'}>
          {status === 'active' ? 'Active' : status === 'suspended' ? 'Suspended' : 'Cancelled'}{checkedOn ? ` · ${checkedOnLabel(checkedOn)}` : ''}
        </span>
      )}
      {statusButton}
    </div>
  );
}
