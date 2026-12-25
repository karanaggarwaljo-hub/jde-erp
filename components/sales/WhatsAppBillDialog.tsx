'use client';

/**
 * Send a bill on WhatsApp: opened by the WhatsApp button on a bill's row, in its view window and on
 * its print page. Two ways, because WhatsApp's own links cannot carry a file:
 *
 *   - "Send the PDF": the phone's or computer's share list, which hands the PDF and the message to
 *     WhatsApp. The PDF is fetched as this window opens, not on the click: browsers only allow
 *     sharing straight after a tap, and drawing a changed bill can outlast that.
 *   - "Open the chat": WhatsApp opens on the customer's number with the message typed in, and the PDF
 *     downloads for it to be attached there.
 *
 * Nothing is sent until send is pressed in WhatsApp. Wording and rules: lib/bill-share.ts.
 */

import { useEffect, useRef, useState } from 'react';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { billChatLink, billFileName, billMessage, numberToSave, type ShareableBill } from '@/lib/bill-share';
import { parseJsonOrThrow } from '@/lib/parseJsonOrThrow';

type Props = {
  companyId: string;
  shop: { name?: string | null; phone?: string | null };
  bill: ShareableBill;
  /** The customer's record; none for a walk-in, whose number has nowhere to be saved. */
  customer?: { id: string; name: string; phone?: string | null };
  onSavePhone: (customerId: string, phone: string) => Promise<unknown>;
  onClose: () => void;
};

function canShareFile(file: File): boolean {
  try { return typeof navigator.share === 'function' && Boolean(navigator.canShare?.({ files: [file] })); } catch { return false; }
}

export default function WhatsAppBillDialog({ companyId, shop, bill, customer, onSavePhone, onClose }: Props) {
  const savedPhone = String(customer?.phone ?? '').trim();
  const [message, setMessage] = useState(() => billMessage(bill, shop));
  const [number, setNumber] = useState(savedPhone);
  // On by itself only when the customer has no number yet; replacing one is asked for.
  const [keepNumber, setKeepNumber] = useState(!savedPhone);
  const [pdf, setPdf] = useState<{ file: File; shareable: boolean } | null>(null);
  const [pdfError, setPdfError] = useState('');
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  const fileName = billFileName(bill.id, shop.name);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const response = await fetch(`/api/sales/invoice-pdf?companyId=${encodeURIComponent(companyId)}&invoiceId=${encodeURIComponent(bill.id)}&for=whatsapp`);
        if (!response.ok) await parseJsonOrThrow(response, 'The bill PDF could not be opened.');
        const file = new File([await response.blob()], fileName, { type: 'application/pdf' });
        if (alive) setPdf({ file, shareable: canShareFile(file) });
      } catch (error) {
        if (alive) setPdfError(error instanceof Error ? error.message : 'The bill PDF could not be opened.');
      }
    })();
    return () => { alive = false; };
  }, [companyId, bill.id, fileName]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const chatLink = billChatLink(number, message);
  const newNumber = customer ? numberToSave(number, customer.phone) : '';

  const saveNumber = async () => {
    if (!customer || !newNumber || !keepNumber) return;
    try {
      await onSavePhone(customer.id, newNumber);
      setNote({ kind: 'ok', text: `${newNumber} saved for ${customer.name}.` });
    } catch (error) {
      setNote({ kind: 'error', text: `The number was not saved: ${error instanceof Error ? error.message : 'please try again.'}` });
    }
  };

  const sharePdf = async () => {
    if (!pdf) return;
    setNote(null);
    try {
      // First, and with nothing awaited before it: the browser allows it only straight after the tap.
      await navigator.share({ files: [pdf.file], text: message });
      await saveNumber();
    } catch (error) {
      // Closing the share list without choosing anything is not a mistake.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setNote({ kind: 'error', text: 'This device could not share the PDF. Use "Open the chat" below instead.' });
    }
  };

  const downloadPdf = () => {
    if (!pdf) return;
    const url = URL.createObjectURL(pdf.file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <div className="modal-overlay no-print" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth: '520px' }} role="dialog" aria-modal="true" aria-labelledby="whatsapp-bill-title">
        <div className="modal-header">
          <h3 id="whatsapp-bill-title" className="modal-title flex items-center gap-2"><span className="whatsapp-green"><WhatsAppIcon size={18} /></span> Send bill {bill.id} on WhatsApp</h3>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body flex flex-col gap-4">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="whatsapp-message">Message</label>
            <textarea id="whatsapp-message" className="form-input" rows={8} value={message} onChange={(event) => setMessage(event.target.value)} />
          </div>

          {pdfError && <div className="alert alert-danger" role="alert">{pdfError}</div>}
          {pdf?.shareable && (
            <div>
              <button type="button" className="btn btn-whatsapp" style={{ width: '100%' }} onClick={() => { void sharePdf(); }}>
                <WhatsAppIcon size={16} /> Send the PDF on WhatsApp
              </button>
              <p className="text-muted text-sm" style={{ margin: '6px 0 0' }}>Choose WhatsApp in the list that opens, then the customer. The bill goes as a PDF.</p>
            </div>
          )}
          {!pdf && !pdfError && <p className="text-muted text-sm" role="status" style={{ margin: 0 }}>Getting the bill PDF ready…</p>}

          <div className="whatsapp-chat">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="whatsapp-number">{pdf?.shareable ? 'Or open the chat on a mobile number' : 'Customer’s mobile number'}</label>
              <input id="whatsapp-number" className="form-input" type="tel" inputMode="tel" autoComplete="off" placeholder="10 digits. Blank: choose the person in WhatsApp"
                value={number} aria-invalid={!chatLink} onChange={(event) => { setNumber(event.target.value); setNote(null); }} />
              {!chatLink && <span className="form-error" role="alert">Type a 10-digit mobile number, like 98765 43210.</span>}
            </div>
            {customer && newNumber && (
              <label className="text-sm flex items-center gap-2" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={keepNumber} onChange={(event) => setKeepNumber(event.target.checked)} />
                {savedPhone ? `Replace ${customer.name}'s saved number (${savedPhone})` : `Save this number for ${customer.name}`}
              </label>
            )}
            {chatLink && (pdf || pdfError) ? (
              <a className={`btn ${pdf?.shareable ? 'btn-secondary' : 'btn-whatsapp'}`} style={{ justifyContent: 'center' }} href={chatLink} target="_blank" rel="noopener noreferrer"
                onClick={() => { downloadPdf(); void saveNumber(); }}>
                <WhatsAppIcon size={15} /> Open the chat
              </a>
            ) : (
              <button type="button" className="btn btn-secondary" style={{ justifyContent: 'center' }} disabled><WhatsAppIcon size={15} /> Open the chat</button>
            )}
            <p className="text-muted text-sm" style={{ margin: 0 }}>
              The PDF downloads as <strong>{fileName}</strong> and WhatsApp opens with the message typed. Attach the PDF there and press send.
            </p>
          </div>
          {note && <div className={`alert ${note.kind === 'ok' ? 'alert-success' : 'alert-danger'}`} role="status">{note.text}</div>}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
