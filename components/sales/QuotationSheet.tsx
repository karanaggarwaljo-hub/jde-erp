/**
 * A quotation on the shop's letterhead (components/sales/Letterhead.tsx), as it prints: the number
 * and date on the letterhead's own "Ref. No." and "Date" lines, who it is for, the parts, and the
 * totals. Black on white in every theme, like the bill: it is a paper document.
 *
 * Made without a customer's name, it has no "To," at all rather than "Walk-in Customer".
 *
 * It goes to a customer, so it says nothing about how the ERP works. Only a draft or a cancelled
 * quotation carries a word about its state; the rest is shown above the sheet, on screen only.
 */

import Letterhead from '@/components/sales/Letterhead';
import { QUOTATION_ART } from '@/components/sales/letterhead-art';
import type { QuotationDetail } from '@/lib/client-quotations';
import type { LetterheadCompany } from '@/lib/letterhead';
import { money, paise } from '@/lib/money';
import { namedCustomer } from '@/lib/sales-types';
import { tallyDate } from '@/lib/tally-invoice';

const CSS = `
.qt { background:#fff; color:#000; font-family:Arial, Helvetica, sans-serif; font-size:12px; line-height:1.4; min-width:640px; }
.qt * { box-sizing:border-box; }
.qt-ref { display:grid; grid-template-columns:1fr auto 1fr; align-items:end; gap:16px; margin:16px 0 18px; }
.qt-ref > div { color:#3b3554; font-weight:700; font-size:13px; white-space:nowrap; }
.qt-ref > div:last-child { text-align:right; }
.qt-ref b { display:inline-block; min-width:110px; padding:0 6px 1px; text-align:center; color:#000; border-bottom:2px dotted #3b3554; }
.qt-title { display:block; width:150px; height:auto; }
.qt-state { text-align:center; margin:-8px 0 14px; font-weight:700; letter-spacing:.6px; color:#b00020; }
.qt-to { display:flex; justify-content:space-between; gap:24px; margin-bottom:14px; }
.qt-to > div:first-child { max-width:66%; }
.qt-name { font-weight:700; font-size:14px; }
.qt-valid { text-align:right; white-space:nowrap; }
.qt table { width:100%; border-collapse:collapse; }
.qt th, .qt td { border:1px solid #8a86a0; padding:5px 7px; vertical-align:top; text-align:left; }
.qt th { background:#efedf5; color:#3b3554; font-size:11px; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.qt .r { text-align:right; white-space:nowrap; }
.qt .c { text-align:center; white-space:nowrap; }
.qt tr { break-inside:avoid; }
.qt-sum { display:flex; justify-content:flex-end; break-inside:avoid; margin-top:-1px; }
.qt-sum table { width:330px; }
.qt-sum .qt-total td { font-weight:700; font-size:14px; background:#efedf5; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.qt-note { margin-top:16px; font-size:11px; }
`;

export type QuotationParty = { address?: string | null; phone?: string | null; gstin?: string | null };

export default function QuotationSheet({ quotation, company, customer }: { quotation: QuotationDetail; company: LetterheadCompany | null | undefined; customer?: QuotationParty }) {
  const discountAmount = Number(quotation.discount_amount || 0);
  const gstAmount = Number(quotation.gst_amount || 0);
  const gstInclusive = quotation.gst_mode === 'inclusive';
  // Only worth a column when the quotation actually uses per-line discounts.
  const anyLineDiscount = quotation.items.some((item) => Number(item.discount_percent) > 0);
  const subtotal = Number(quotation.subtotal ?? quotation.total);
  // What the tax is charged on: the discounted amount, less the tax itself when the quoted rates
  // already contain it.
  const netTaxableValue = (subtotal - discountAmount) - (gstInclusive ? gstAmount : 0);
  const state = quotation.status === 'draft' ? 'DRAFT — NOT YET CONFIRMED' : quotation.status === 'cancelled' ? 'CANCELLED' : '';

  const to = namedCustomer(quotation.customer);

  return (
    <div className="qt">
      <style>{CSS}</style>
      <Letterhead company={company} />
      <div className="qt-ref">
        <div>Ref. No. <b>{quotation.id}</b></div>
        <svg className="qt-title" viewBox={QUOTATION_ART.viewBox} role="img" aria-label="Quotation"><path fillRule="evenodd" d={QUOTATION_ART.d} /></svg>
        <div>Date <b>{tallyDate(quotation.date)}</b></div>
      </div>
      {state && <div className="qt-state">{state}</div>}

      <div className="qt-to">
        <div>
          {to && <>
            <div>To,</div>
            <div className="qt-name">{to}</div>
            {customer?.address && <div style={{ whiteSpace: 'pre-line' }}>{customer.address}</div>}
            {customer?.phone && <div>Phone: {customer.phone}</div>}
            {customer?.gstin && <div>GSTIN: {customer.gstin}</div>}
          </>}
        </div>
        {quotation.validity && <div className="qt-valid">Valid until <strong>{tallyDate(quotation.validity)}</strong></div>}
      </div>

      <table>
        <thead>
          <tr>
            <th className="c">S. No.</th>
            <th>Part No.</th>
            <th>Description</th>
            <th className="r">Qty</th>
            <th className="r">Rate (₹)</th>
            {anyLineDiscount && <th className="r">Discount</th>}
            <th className="r">Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          {quotation.items.map((item, index) => (
            <tr key={`${item.part_number}-${index}`}>
              <td className="c">{index + 1}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{item.part_number || '—'}</td>
              <td>{item.name}</td>
              <td className="r">{money(Number(item.qty))}</td>
              <td className="r">{paise(Number(item.unit_price))}</td>
              {anyLineDiscount && <td className="r">{Number(item.discount_percent) > 0 ? `${Number(item.discount_percent)}%` : '—'}</td>}
              <td className="r">{paise(Number(item.line_total))}</td>
            </tr>
          ))}
          {quotation.items.length === 0 && <tr><td colSpan={anyLineDiscount ? 7 : 6}>No items on this quotation.</td></tr>}
        </tbody>
      </table>

      <div className="qt-sum">
        <table>
          <tbody>
            {(discountAmount > 0 || gstAmount > 0) && <tr><td>Subtotal</td><td className="r">{paise(subtotal)}</td></tr>}
            {discountAmount > 0 && <tr><td>Discount ({money(Number(quotation.discount_percent))}%)</td><td className="r">-{paise(discountAmount)}</td></tr>}
            {gstAmount > 0 && (discountAmount > 0 || gstInclusive) && <tr><td>Taxable value</td><td className="r">{paise(netTaxableValue)}</td></tr>}
            {gstAmount > 0 && <tr><td>GST {money(Number(quotation.gst_percent ?? 0))}%{gstInclusive ? ' (included in the rates)' : ''}</td><td className="r">{paise(gstAmount)}</td></tr>}
            <tr className="qt-total"><td>Total</td><td className="r">₹{paise(Number(quotation.total))}</td></tr>
          </tbody>
        </table>
      </div>

      <p className="qt-note">This is a quotation, not a tax invoice.</p>
    </div>
  );
}
