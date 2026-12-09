'use client';

import { useState } from 'react';
import { BadgeCheck, ExternalLink, TriangleAlert } from 'lucide-react';
import { checkGstin, checkedOnLabel, copyGstin, GST_PORTAL_SEARCH_URL, GST_STATUS_OPTIONS, isGstStatus, type GstStatus } from '@/lib/gstin';

/**
 * A GST number and what is known about it (lib/gstin.ts): whether it is a real GSTIN, worked out
 * on the spot, and a Check status link that opens the GST department's search with the number
 * copied, to see whether it is active, suspended or cancelled.
 *
 * Check status is a plain link, so no browser blocks it as a pop-up (a button that opened the page
 * after copying was blocked on some phones and browsers, December 2026). Given `onStatus`, once it
 * has been clicked the cell asks what the portal showed, and one tap notes it.
 *
 * `field`: shown under a GSTIN box while it is typed, saying what is wrong in full.
 * `cell` (the default): in a list, the number with a small mark and the link.
 */
export default function GstinCheck({ gstin, variant = 'cell', status, checkedOn, onStatus }: {
  gstin: string | null | undefined;
  variant?: 'cell' | 'field';
  status?: string | null;
  checkedOn?: string | null;
  /** Notes what the portal showed. Given, the cell asks after Check status is clicked. */
  onStatus?: (status: GstStatus) => Promise<void>;
}) {
  const result = checkGstin(gstin);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState('');
  if (result.status === 'empty') {
    return variant === 'cell' ? <span className="text-muted text-sm">Not provided</span> : null;
  }

  const statusLink = result.status === 'ok' && (
    <a className="btn btn-ghost btn-sm gstin-status-btn" href={GST_PORTAL_SEARCH_URL} target="_blank" rel="noopener noreferrer"
      title="Opens the GST portal's taxpayer search with this GSTIN copied: paste it there to see if it is Active, Suspended or Cancelled"
      onClick={() => { copyGstin(result.gstin); setNote('GSTIN copied. On the GST portal, paste it (Ctrl+V or long-press), type the captcha and press Search.'); if (onStatus) setAsking(true); }}>
      <ExternalLink size={12} aria-hidden="true" /> Check status
    </a>
  );

  const askStatus = asking && onStatus && (
    <span className="gstin-ask">
      <span className="text-sm">What did the portal show?</span>
      {GST_STATUS_OPTIONS.map((option) => (
        <button key={option.value} type="button" className="btn btn-secondary btn-sm" disabled={saving}
          onClick={async () => {
            setSaving(true);
            try { await onStatus(option.value); setAsking(false); setNote(''); }
            catch { setNote('That was not saved. Try again, or set it in the customer\'s Edit form.'); }
            finally { setSaving(false); }
          }}>{option.label}</button>
      ))}
      <button type="button" className="btn btn-ghost btn-sm" aria-label="Not now" onClick={() => { setAsking(false); setNote(''); }}>✕</button>
    </span>
  );

  if (variant === 'field') {
    return result.status === 'ok'
      ? (
        <div className="gstin-check gstin-check-ok text-sm" role="status">
          <BadgeCheck size={14} aria-hidden="true" />
          <span>Correct GSTIN · {result.stateName} · PAN {result.pan}</span>
          {statusLink}
          {note && <span className="text-muted gstin-note">{note}</span>}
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
      {statusLink}
      {askStatus}
      {note && !askStatus && <span className="text-muted text-sm gstin-note">{note}</span>}
    </div>
  );
}
