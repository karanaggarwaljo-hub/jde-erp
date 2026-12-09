'use client';

import { useMemo, useState } from 'react';
import { Download, ExternalLink, Truck } from 'lucide-react';
import { type TallyInvoice, indianAmount } from '@/lib/tally-invoice';
import {
  EWAY_PORTAL_URL, buildEwayBill, cleanEwayBillNo, ewayFileName, findPincode,
  formatEwayBillNo, vehicleNoIn,
} from '@/lib/eway-bill';
import { saveEwayBillNo } from '@/lib/client-sales';

type Props = {
  doc: TallyInvoice;
  invoice: { id: string; date: string; status?: string | null; eway_bill_no?: string | null; dispatched_through?: string | null };
  companyId: string;
  /** The shop's address and the customer's, as typed: their PIN codes fill in by themselves. */
  companyAddress: string;
  deliveryAddress: string;
  onSaved: () => void;
};

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const rupees = (value: number) => `₹${indianAmount(value)}`;

/**
 * The e-way bill on the bill page (lib/eway-bill.ts). Over Rs. 50,000 without an e-way bill number,
 * it says so; the panel then builds the file for the government site's "Generate Bulk", lists what
 * the e-way bill will carry (enough to type it by hand if ever needed), and takes back the 12-digit
 * number, which then prints on the bill.
 */
export default function EwayBillPanel({ doc, invoice, companyId, companyAddress, deliveryAddress, onSaved }: Props) {
  const saved = String(invoice.eway_bill_no ?? '').trim();
  const [open, setOpen] = useState(false);
  // What was typed, or null to use what the bill and the addresses say. The customer list can load
  // after this panel first shows, so the PIN codes are read from the addresses as they arrive.
  const [vehicleTyped, setVehicleNo] = useState<string | null>(null);
  const vehicleNo = vehicleTyped ?? vehicleNoIn(invoice.dispatched_through);
  const [transporterId, setTransporterId] = useState('');
  const [distanceKm, setDistanceKm] = useState('');
  const [fromPinTyped, setFromPin] = useState<string | null>(null);
  const [toPinTyped, setToPin] = useState<string | null>(null);
  const fromPin = fromPinTyped ?? findPincode(companyAddress);
  const toPin = toPinTyped ?? findPincode(deliveryAddress);
  const [numberTyped, setNumberTyped] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  const result = useMemo(
    () => buildEwayBill(doc, invoice, { vehicleNo, transporterId, distanceKm, fromPin, toPin }, todayIso()),
    [doc, invoice, vehicleNo, transporterId, distanceKm, fromPin, toPin],
  );
  const cancelled = invoice.status === 'cancelled' || Boolean(doc.cancelled);
  const { summary } = result;

  const download = () => {
    if (!result.file) return;
    const blob = new Blob([JSON.stringify(result.file, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = ewayFileName(invoice.id);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
  };

  const save = async () => {
    const typed = numberTyped.trim();
    if (typed && !cleanEwayBillNo(typed)) {
      setMessage({ kind: 'error', text: 'An e-way bill number is 12 digits, like 1234 5678 9012.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await saveEwayBillNo(companyId, invoice.id, typed, vehicleNo);
      setMessage({ kind: 'ok', text: typed ? 'Saved. The e-way bill number now prints on this bill.' : 'The e-way bill number was taken off this bill.' });
      onSaved();
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'The e-way bill number could not be saved.' });
    } finally {
      setSaving(false);
    }
  };

  if (cancelled && !saved) return null;

  return (
    <div className="no-print mb-4" data-testid="eway-panel">
      {!open && (
        saved ? (
          <div className="text-sm flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
            <Truck size={14} /> E-way bill no. <strong>{formatEwayBillNo(saved)}</strong> is on this bill.
            {!cancelled && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Change</button>}
          </div>
        ) : result.needed ? (
          <div className="alert alert-warning flex items-center justify-between" style={{ flexWrap: 'wrap', gap: 8 }} role="status">
            <span>
              <strong>This bill is over ₹50,000.</strong> If the goods leave in a vehicle,
              they need an e-way bill. It has no e-way bill number yet.
            </span>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><Truck size={14} /> Make e-way bill</button>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><Truck size={14} /> E-way bill</button>
        )
      )}

      {open && (
        <div className="card" style={{ padding: 16 }}>
          <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h3 className="card-title flex items-center gap-2" style={{ margin: 0 }}><Truck size={16} /> E-way bill for {invoice.id}</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Close</button>
          </div>

          {!result.needed && (
            <div className="alert alert-info mb-4">
              This bill is {rupees(summary.total)}, not over ₹50,000, so it does not need an e-way bill, unless the customer asks for one.
            </div>
          )}

          <p className="text-sm mb-2"><strong>Step 1.</strong> Check these details.</p>
          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label" htmlFor="ewb-vehicle">Vehicle number</label>
              <input id="ewb-vehicle" className="form-input" value={vehicleNo} placeholder="e.g. CH01AB1234"
                onChange={(event) => setVehicleNo(event.target.value.toUpperCase())} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ewb-distance">Distance in km (optional)</label>
              <input id="ewb-distance" className="form-input" inputMode="numeric" value={distanceKm} placeholder="Blank: the site works it out"
                onChange={(event) => setDistanceKm(event.target.value.replace(/[^0-9]/g, ''))} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ewb-from-pin">Your shop&apos;s PIN code</label>
              <input id="ewb-from-pin" className="form-input" inputMode="numeric" maxLength={6} value={fromPin} placeholder="e.g. 160002"
                onChange={(event) => setFromPin(event.target.value.replace(/\D/g, '').slice(0, 6))} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ewb-to-pin">Delivery PIN code</label>
              <input id="ewb-to-pin" className="form-input" inputMode="numeric" maxLength={6} value={toPin} placeholder="e.g. 160055"
                onChange={(event) => setToPin(event.target.value.replace(/\D/g, '').slice(0, 6))} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ewb-transporter">Transporter ID (only if a transporter takes it)</label>
              <input id="ewb-transporter" className="form-input" value={transporterId} placeholder="Their GSTIN or TRANSIN"
                onChange={(event) => setTransporterId(event.target.value.toUpperCase())} />
            </div>
          </div>
          {(!findPincode(companyAddress) || !findPincode(deliveryAddress)) && (
            <p className="text-sm text-muted mb-4">
              Tip: put the PIN code at the end of {!findPincode(companyAddress) ? 'your address in Settings → Companies' : ''}
              {!findPincode(companyAddress) && !findPincode(deliveryAddress) ? ' and ' : ''}
              {!findPincode(deliveryAddress) ? "the customer's address" : ''} and it fills in by itself next time.
            </p>
          )}

          <table className="erp-table text-sm" style={{ width: '100%', marginBottom: 16 }}>
            <tbody>
              <tr><td className="text-muted">From</td><td>{summary.from}</td></tr>
              <tr><td className="text-muted">To</td><td>{summary.to}</td></tr>
              <tr><td className="text-muted">Value before GST</td><td>{rupees(summary.taxable)}</td></tr>
              {summary.interState
                ? <tr><td className="text-muted">IGST</td><td>{rupees(summary.igst)}</td></tr>
                : <tr><td className="text-muted">CGST + {doc.localTax}</td><td>{rupees(summary.cgst)} + {rupees(summary.sgst)}</td></tr>}
              <tr><td className="text-muted">Total</td><td><strong>{rupees(summary.total)}</strong></td></tr>
              <tr>
                <td className="text-muted">Parts</td>
                <td>{summary.lines.map((line) => `${line.name} (HSN ${line.hsn || '?'}, qty ${line.qty})`).join('; ')}</td>
              </tr>
            </tbody>
          </table>

          {result.problems.length > 0 ? (
            <div className="alert alert-warning mb-4" data-testid="eway-problems">
              <strong>Fix these first:</strong>
              <ul style={{ margin: '6px 0 0 18px' }}>{result.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
            </div>
          ) : null}

          <p className="text-sm mb-2"><strong>Step 2.</strong> Download the file and upload it on the e-way bill site.</p>
          <div className="flex gap-2 items-center mb-2" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" disabled={!result.file} onClick={download}>
              <Download size={14} /> Download e-way bill file
            </button>
            <a className="btn btn-secondary btn-sm" href={EWAY_PORTAL_URL} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={14} /> Open e-way bill site
            </a>
          </div>
          <ol className="text-sm mb-4" style={{ margin: '0 0 16px 18px', listStyle: 'decimal' }}>
            <li>Log in, then go to <strong>e-Way Bill → Generate Bulk</strong>.</li>
            <li>Choose the file {downloaded ? <strong>{ewayFileName(invoice.id)}</strong> : 'you downloaded'} and press <strong>Upload &amp; Generate</strong>.</li>
            <li>The site shows the 12-digit e-way bill number. Print the e-way bill there for the driver.</li>
          </ol>

          <p className="text-sm mb-2"><strong>Step 3.</strong> Type the e-way bill number here, so it prints on this bill.</p>
          <div className="flex gap-2 items-center" style={{ flexWrap: 'wrap' }}>
            <input aria-label="E-way bill number" className="form-input" style={{ maxWidth: 220 }} inputMode="numeric"
              value={numberTyped} placeholder="1234 5678 9012" onChange={(event) => setNumberTyped(event.target.value)} />
            <button type="button" className="btn btn-primary btn-sm" disabled={saving || numberTyped.trim() === saved} onClick={save}>
              {saving ? 'Saving…' : 'Save number'}
            </button>
          </div>
          {message && (
            <div className={`alert ${message.kind === 'ok' ? 'alert-success' : 'alert-danger'}`} style={{ marginTop: 10 }} role="status">{message.text}</div>
          )}
          <p className="text-sm text-muted" style={{ marginTop: 10 }}>
            An e-way bill lasts 1 day for every 200 km. If the goods do not go, cancel it on the site within 24 hours.
          </p>
        </div>
      )}
    </div>
  );
}
