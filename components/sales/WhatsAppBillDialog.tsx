'use client';

/**
 * Send a bill's PDF on WhatsApp: opened by the WhatsApp button on a bill's row, in its view window
 * and on its print page. Only the PDF goes, never a message: the owner asked for that, and an app
 * given text and a file together may keep only the text.
 *
 * As soon as the PDF is ready the device's share list opens by itself, so it is one press from the
 * bill to choosing WhatsApp. Browsers allow that only for a few seconds after a press, so when
 * drawing the PDF takes longer the green button here opens the list instead.
 *
 * WhatsApp's own links cannot carry a file. Where the share list is missing, or WhatsApp is not in
 * it, the PDF downloads (and the customer's empty chat opens, given a number) to be attached there.
 *
 * Nothing is sent until send is pressed in WhatsApp. Rules: lib/bill-share.ts.
 */

import { useEffect, useRef, useState } from 'react';
import { FileDown } from 'lucide-react';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { billChatLink, billFileName, numberToSave } from '@/lib/bill-share';
import { parseJsonOrThrow } from '@/lib/parseJsonOrThrow';

type Props = {
  companyId: string;
  shopName?: string | null;
  billId: string;
  /** The customer's record; none for a walk-in, whose number has nowhere to be saved. */
  customer?: { id: string; name: string; phone?: string | null };
  onSavePhone: (customerId: string, phone: string) => Promise<unknown>;
  onClose: () => void;
};

function canShareFile(file: File): boolean {
  try { return typeof navigator.share === 'function' && Boolean(navigator.canShare?.({ files: [file] })); } catch { return false; }
}

export default function WhatsAppBillDialog({ companyId, shopName, billId, customer, onSavePhone, onClose }: Props) {
  const savedPhone = String(customer?.phone ?? '').trim();
  const [number, setNumber] = useState(savedPhone);
  // On by itself only when the customer has no number yet; replacing one is asked for.
  const [keepNumber, setKeepNumber] = useState(!savedPhone);
  const [pdf, setPdf] = useState<{ file: File; shareable: boolean } | null>(null);
  const [pdfError, setPdfError] = useState('');
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  /** Opens the share list with the PDF and nothing else. */
  const share = async (file: File) => {
    setNote(null);
    try {
      await navigator.share({ files: [file] });
      closeRef.current();
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      // Closing the share list without choosing anything is not a mistake.
      if (name === 'AbortError') return;
      setNote({ kind: 'error', text: name === 'InvalidStateError'
        ? 'The share list is already open. Look for it on your screen.'
        : 'This device could not share the PDF. Download it below and attach it in WhatsApp.' });
    }
  };

  const fileName = billFileName(billId, shopName);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const response = await fetch(`/api/sales/invoice-pdf?companyId=${encodeURIComponent(companyId)}&invoiceId=${encodeURIComponent(billId)}&for=whatsapp`);
        if (!response.ok) await parseJsonOrThrow(response, 'The bill PDF could not be opened.');
        const file = new File([await response.blob()], fileName, { type: 'application/pdf' });
        if (!alive) return;
        const shareable = canShareFile(file);
        setPdf({ file, shareable });
        // Still counted as part of the press that opened this window: straight to the share list.
        if (shareable && navigator.userActivation?.isActive) void share(file);
      } catch (error) {
        if (alive) setPdfError(error instanceof Error ? error.message : 'The bill PDF could not be opened.');
      }
    })();
    return () => { alive = false; };
  }, [companyId, billId, fileName]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const chatLink = billChatLink(number);
  const badNumber = Boolean(number.trim()) && !chatLink;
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

  const attachByHand = pdf && (
    <div className="flex flex-col gap-2">
      <div className="form-group" style={{ marginBottom: 0 }}>
        <label className="form-label" htmlFor="whatsapp-number">Customer’s mobile number (optional)</label>
        <input id="whatsapp-number" className="form-input" type="tel" inputMode="tel" autoComplete="off" placeholder="10 digits, to open their chat"
          value={number} aria-invalid={badNumber} onChange={(event) => { setNumber(event.target.value); setNote(null); }} />
        {badNumber && <span className="form-error" role="alert">Type a 10-digit mobile number, like 98765 43210.</span>}
      </div>
      {customer && newNumber && (
        <label className="text-sm flex items-center gap-2" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={keepNumber} onChange={(event) => setKeepNumber(event.target.checked)} />
          {savedPhone ? `Replace ${customer.name}'s saved number (${savedPhone})` : `Save this number for ${customer.name}`}
        </label>
      )}
      {chatLink ? (
        <a className={`btn ${pdf.shareable ? 'btn-secondary' : 'btn-whatsapp'}`} style={{ justifyContent: 'center' }} href={chatLink} target="_blank" rel="noopener noreferrer"
          onClick={() => { downloadPdf(); void saveNumber(); }}>
          <WhatsAppIcon size={15} /> Download the PDF and open the chat
        </a>
      ) : (
        <button type="button" className={`btn ${pdf.shareable ? 'btn-secondary' : 'btn-whatsapp'}`} style={{ justifyContent: 'center' }} onClick={downloadPdf}>
          <FileDown size={15} /> Download the PDF
        </button>
      )}
      <p className="text-muted text-sm" style={{ margin: 0 }}>Then attach <strong>{fileName}</strong> in WhatsApp, or drag it into the chat, and press send.</p>
    </div>
  );

  return (
    <div className="modal-overlay no-print" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth: '460px' }} role="dialog" aria-modal="true" aria-labelledby="whatsapp-bill-title">
        <div className="modal-header">
          <h3 id="whatsapp-bill-title" className="modal-title flex items-center gap-2"><span className="whatsapp-green"><WhatsAppIcon size={18} /></span> Send bill {billId} on WhatsApp</h3>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body flex flex-col gap-4">
          {pdfError && <div className="alert alert-danger" role="alert">{pdfError}</div>}
          {!pdf && !pdfError && <p className="text-muted text-sm" role="status" style={{ margin: 0 }}>Getting the bill PDF ready…</p>}
          {pdf?.shareable && (
            <>
              <div>
                <button type="button" className="btn btn-whatsapp" style={{ width: '100%' }} onClick={() => { void share(pdf.file); }}>
                  <WhatsAppIcon size={16} /> Send the PDF on WhatsApp
                </button>
                <p className="text-muted text-sm" style={{ margin: '6px 0 0' }}>Choose WhatsApp in the list, then the customer. Only the PDF goes, with no message.</p>
              </div>
              <details className="whatsapp-by-hand">
                <summary>WhatsApp is not in the list?</summary>
                {attachByHand}
              </details>
            </>
          )}
          {pdf && !pdf.shareable && attachByHand}
          {note && <div className={`alert ${note.kind === 'ok' ? 'alert-success' : 'alert-danger'}`} role="status">{note.text}</div>}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
