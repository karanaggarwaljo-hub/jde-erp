'use client';

/**
 * The "Record Purchase from File" review dialog, lifted out of app/(dashboard)/purchases/page.tsx.
 *
 * Deliberately presentational: every value and every setter arrives as a prop, and the page still
 * owns the state — including the reading of the file, the matching against Inventory and the save.
 * That keeps this a pure move with no behaviour change, which matters most here: this is the
 * screen where a scanned supplier document turns into stock and a supplier balance. The compiler
 * checking each prop is supplied and correctly typed is the only safety net available, since there
 * is no automated UI coverage.
 *
 * The long prop list is the honest shape of the thing rather than a smell to hide: it is exactly
 * what the dialog reads from the page, and it is the map for later moving that state in here.
 */

import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import PartPicker from '@/components/PartPicker';
import type { ImportedLine } from '@/lib/client-import';
import { FileText } from 'lucide-react';
import { money } from '@/lib/money';
import { isHsnCode } from '@/lib/hsn';
import { GST_RATES, billGstTotals, billTotalCheck, cleanDiscountPercent, lineGstPercent, withGstCosts } from '@/lib/purchase-gst';
import {
  NEW_PART,
  type ImportLineReview,
  type ImportPreview,
  type PartOption,
  type PaymentStatus,
  type Supplier,
} from '@/lib/purchase-types';

/** The identifiers a supplier document prints alongside each line. Shown on the review screen so
 *  what the scan read can be checked, and typed in when it read nothing. */
const IMPORT_IDENTIFIERS: { field: 'part_number' | 'oem_number' | 'brand'; label: string }[] = [
  { field: 'part_number', label: 'Part no' },
  { field: 'oem_number', label: 'OEM no' },
  { field: 'brand', label: 'Brand' },
];

export type ImportReviewModalProps = {
  importPreview: ImportPreview;
  setImportPreview: (preview: ImportPreview | null) => void;
  importedPreviewTotal: number;
  importReviews: ImportLineReview[];
  updateImportedLine: (index: number, patch: Partial<ImportedLine>) => void;
  /** Line index -> the part the owner linked it to, or NEW_PART for "keep this separate". */
  importLinks: Record<number, string>;
  setImportLinks: Dispatch<SetStateAction<Record<number, string>>>;
  /** Links a line to a part picked from Stock by hand (its picker label). The supplier's name for
   *  it is remembered when the purchase is recorded, so their next bill matches it by itself. */
  onPickPart: (index: number, label: string) => void;
  importNewPartCount: number;
  /** How many lines are ticked to be added (lib/client-import.ts ImportedLine.skip). */
  importIncludedCount: number;
  importPriceChangeCount: number;
  importWarningCount: number;
  importUndecidedCount: number;
  importFillCount: number;
  importHasInvalidLine: boolean;
  importPaymentStatus: PaymentStatus;
  setImportPaymentStatus: (value: PaymentStatus) => void;
  /** "Paid by cheque" (components/money/MoneyPicker.tsx), shown with the payment. */
  moneySlot?: ReactNode;
  importAmountPaid: number;
  setImportAmountPaid: (value: number) => void;
  importPaidAmount: number;
  partOptions: PartOption[];
  supplierOptions: string[];
  suppliers: Supplier[];
  importError: string;
  confirmingImport: boolean;
  confirmImportedPO: () => void;
};

export default function ImportReviewModal(props: ImportReviewModalProps) {
  const {
    importPreview, setImportPreview, importedPreviewTotal, importReviews, updateImportedLine,
    importLinks, setImportLinks, onPickPart,
    importNewPartCount, importIncludedCount, importPriceChangeCount, importWarningCount, importUndecidedCount,
    importFillCount, importHasInvalidLine,
    importPaymentStatus, setImportPaymentStatus, moneySlot, importAmountPaid, setImportAmountPaid,
    importPaidAmount,
    partOptions, supplierOptions, suppliers,
    importError, confirmingImport, confirmImportedPO,
  } = props;
  // The line whose "Pick from my parts" search is open.
  const [picking, setPicking] = useState<number | null>(null);
  // GST on this bill (lib/purchase-gst.ts): each part's cost includes the GST paid, so the total is
  // what the bill asks for. The rate and whether the bill's rates include it can be corrected here.
  const gst = importPreview.gst;
  const gstTotals = billGstTotals(importPreview.lines, gst);
  // Each line's cost with GST after its discount and its share of the whole-bill discount and
  // charges: what goes into Stock.
  const costed = withGstCosts(importPreview.lines, gst);
  const setBillAmount = (field: 'discount' | 'charges' | 'separateFreight', value: string) =>
    setImportPreview({ ...importPreview, gst: { ...gst, [field]: Math.max(0, Number(value) || 0) } });
  const totalCheck = billTotalCheck(importedPreviewTotal, importPreview.billTotal);
  const rateChoices = (current: number) => (GST_RATES as readonly number[]).includes(current) ? [...GST_RATES] : [...GST_RATES, current].sort((a, b) => a - b);
  const rateLabel = (rate: number) => (rate === 0 ? 'No GST' : `${rate}%`);
  const pickerFor = (index: number) => picking === index ? (
    <div style={{ marginTop: '6px' }} data-testid={`pick-part-${index}`}>
      <PartPicker parts={partOptions} autoFocus disabled={confirmingImport}
        onPick={(part) => { onPickPart(index, part.value); setPicking(null); }} />
      <button type="button" className="btn btn-ghost btn-sm" style={{ padding: 0, fontSize: '11px', marginTop: '3px' }} onClick={() => setPicking(null)}>Close search</button>
    </div>
  ) : null;

  return (
    <div className="modal-overlay"><div className="modal-box" style={{ maxWidth: '880px' }} role="dialog" aria-modal="true" aria-labelledby="import-preview-title">
    <div className="modal-header"><h3 id="import-preview-title" className="modal-title">Record Purchase from File</h3><button type="button" className="btn btn-ghost btn-sm" aria-label="Close" disabled={confirmingImport} onClick={() => { setImportPreview(null); setImportLinks({}); }}>✕</button></div>
    <div className="modal-body flex flex-col gap-4">
      {importError && <div className="alert alert-danger" role="alert">{importError}</div>}

      <div className="flex justify-between items-center gap-3" style={{ flexWrap: 'wrap' }}>
        <div className="flex items-center gap-3">
          <div className="kpi-icon-wrap" style={{ '--kpi-color': 'var(--chart-amber)', '--kpi-color-bg': 'var(--amber-tint)' } as React.CSSProperties}><FileText size={18} /></div>
          <div>
            <strong style={{ fontSize: '13.5px' }}>{importPreview.fileName}</strong>
            <p className="text-muted" style={{ fontSize: '12px' }}>
              Read <strong>{importPreview.lines.length} item(s)</strong>, total ₹{money(importedPreviewTotal)}{gstTotals.gst > 0 ? ' with GST' : ''}
            </p>
          </div>
        </div>
        <div className="flex gap-2" style={{ flexWrap: 'wrap' }}>
          <span className="badge badge-success">{importPreview.lines.length - importNewPartCount} matched</span>
          {importNewPartCount > 0 && <span className="badge badge-warning">{importNewPartCount} new part{importNewPartCount === 1 ? '' : 's'}</span>}
          {importPriceChangeCount > 0 && <span className="badge badge-warning">{importPriceChangeCount} price check{importPriceChangeCount === 1 ? '' : 's'}</span>}
          {importWarningCount > 0 && <span className="badge badge-danger">{importWarningCount} review warning{importWarningCount === 1 ? '' : 's'}</span>}
        </div>
      </div>

      <p className="text-muted" style={{ fontSize: '12px' }}>
        Exact matches are attached to existing inventory. Unmatched rows create a new part when saved; review those carefully before continuing.
      </p>
      <div className="form-group">
        <label className="form-label">Supplier</label>
        <input list="purchase-supplier-options" className="form-input" placeholder="Type or select a supplier" value={importPreview.supplier} onChange={(event) => setImportPreview({ ...importPreview, supplier: event.target.value })} />
        <datalist id="purchase-supplier-options">{supplierOptions.map((s) => <option key={s} value={s} />)}</datalist>
        {importPreview.supplier.trim() && !suppliers.some((supplier) => supplier.name.toLowerCase() === importPreview.supplier.trim().toLowerCase()) && (
          <small className="text-warning">New supplier — this name will be created when you record the purchase.</small>
        )}
        {importPreview.supplierGstin.trim() && (
          <small style={{ color: 'var(--text-muted)' }}>
            GSTIN read from document: {importPreview.supplierGstin.trim()} — saved against this supplier if it&apos;s a new one.
          </small>
        )}
      </div>
      {/* The supplier's phone and email as the bill prints them: saved on a new supplier, and on an
          existing one only where it has none yet (lib/supplier-contact.ts). */}
      <div className="form-grid-2">
        <div className="form-group">
          <label className="form-label" htmlFor="import-supplier-phone">Supplier phone</label>
          <input id="import-supplier-phone" className="form-input" inputMode="tel" maxLength={20} placeholder="Not on the bill"
            value={importPreview.supplierPhone} disabled={confirmingImport}
            onChange={(event) => setImportPreview({ ...importPreview, supplierPhone: event.target.value })} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="import-supplier-email">Supplier email</label>
          <input id="import-supplier-email" type="email" className="form-input" maxLength={120} placeholder="Not on the bill"
            value={importPreview.supplierEmail} disabled={confirmingImport}
            onChange={(event) => setImportPreview({ ...importPreview, supplierEmail: event.target.value })} />
        </div>
      </div>
      {(importPreview.supplierPhone.trim() || importPreview.supplierEmail.trim()) && (
        <p className="text-muted" style={{ fontSize: '12px', marginTop: '-8px' }}>
          Saved to the supplier when you record this purchase, where their details are still blank. Anything you typed for them before is kept.
        </p>
      )}

      {/* The supplier's own number for this bill. Worth a field of its own rather than being
          buried: it is the only thing that can recognise this same bill arriving again, re-typed
          or re-photographed, since the file check only catches the identical file. */}
      <div className="form-group">
        <label className="form-label" htmlFor="import-bill-no">Supplier&apos;s bill number</label>
        <input
          id="import-bill-no"
          className="form-input"
          placeholder="As printed on the bill — leave blank if it has none"
          value={importPreview.supplierInvoiceNo}
          onChange={(event) => setImportPreview({ ...importPreview, supplierInvoiceNo: event.target.value })}
        />
        <small style={{ color: 'var(--text-muted)' }}>
          {importPreview.supplierInvoiceNo.trim()
            ? 'This bill cannot then be recorded twice for this supplier.'
            : 'Without it, the same bill typed in again would be recorded as a second purchase.'}
        </small>
      </div>

      <div className="form-grid-2">
        <label className="form-group">Supplier bill date
          <input type="date" className="form-input" value={importPreview.supplierDate ?? ''} onChange={e => setImportPreview({...importPreview,supplierDate:e.target.value})} />
        </label>
        <label className="form-group">Printed GST (₹)
          <input type="number" step=".01" min="0" placeholder={String(gstTotals.gst)} className="form-input" value={importPreview.printedGst ?? ''} onChange={e => setImportPreview({...importPreview,printedGst:e.target.value})} />
        </label>
        <label className="form-group">Bill rounding adjustment (₹)
          <input type="number" step=".01" min="-2" max="2" className="form-input" value={importPreview.adjustment ?? ''} onChange={e => setImportPreview({...importPreview,adjustment:e.target.value})} />
        </label>
        <label className="form-group">Printed total (₹)
          <input type="number" step=".01" min="0" className="form-input" value={importPreview.billTotal ?? ''} onChange={e => setImportPreview({...importPreview,billTotal:e.target.value ? Number(e.target.value) : null})} />
        </label>
      </div>
      <small>Check the supplier date and printed amounts. Blank GST uses the calculated figure. A blank date uses the entry date for reminders.</small>
      {/* GST, so a part's cost and the purchase total include the GST paid (the owner's choice).
          Read off the bill by the scan; a wrong rate here is the usual reason a total differs. */}
      <div className="form-grid-2">
        <div className="form-group">
          <label className="form-label" htmlFor="import-gst-rate">GST on this bill</label>
          <select id="import-gst-rate" className="form-input form-select" value={gst.percent} disabled={confirmingImport}
            // One rate for the whole bill: any rate read for a single line is replaced by it.
            onChange={(event) => setImportPreview({ ...importPreview, gst: { ...gst, percent: Number(event.target.value) }, lines: importPreview.lines.map((each) => ({ ...each, gst_percent: null })) })}>
            {rateChoices(gst.percent).map((rate) => <option key={rate} value={rate}>{rateLabel(rate)}</option>)}
          </select>
        </div>
        <div className="form-group">
          <span className="form-label">Rates printed on the bill are</span>
          <div className="flex gap-2" role="group" aria-label="Rates printed on the bill are">
            <button type="button" className={`btn btn-sm ${gst.pricesInclude ? 'btn-secondary' : 'btn-primary'}`} aria-pressed={!gst.pricesInclude} disabled={confirmingImport}
              onClick={() => setImportPreview({ ...importPreview, gst: { ...gst, pricesInclude: false } })}>Before GST</button>
            <button type="button" className={`btn btn-sm ${gst.pricesInclude ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={gst.pricesInclude} disabled={confirmingImport}
              onClick={() => setImportPreview({ ...importPreview, gst: { ...gst, pricesInclude: true } })}>Already include GST</button>
          </div>
        </div>
      </div>
      {/* A discount on the whole bill (cash or trade discount) and freight or other charges: shared
          over the items by value, so each part's cost is what it really cost. */}
      <div className="form-grid-2">
        <div className="form-group">
          <label className="form-label" htmlFor="import-bill-discount">Discount on the whole bill (₹, before GST)</label>
          <input id="import-bill-discount" type="number" min="0" step="0.01" className="form-input" placeholder="0" disabled={confirmingImport}
            value={gst.discount ? gst.discount : ''} onChange={(event) => setBillAmount('discount', event.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="import-bill-charges">Freight / other charges on this bill (₹, before GST)</label>
          <input id="import-bill-charges" type="number" min="0" step="0.01" className="form-input" placeholder="0" disabled={confirmingImport}
            value={gst.charges ? gst.charges : ''} onChange={(event) => setBillAmount('charges', event.target.value)} />
        </div>
      </div>
      {/* Freight not on this bill (paid to a transporter, say), typed in by hand: shared over the
          items by their value into their cost, but not owed to this supplier. */}
      <div className="form-group">
        <label className="form-label" htmlFor="import-separate-freight">Freight paid separately, not on this bill (₹)</label>
        <input id="import-separate-freight" type="number" min="0" step="0.01" className="form-input" placeholder="0" style={{ maxWidth: '260px' }} disabled={confirmingImport}
          value={gst.separateFreight ? gst.separateFreight : ''} onChange={(event) => setBillAmount('separateFreight', event.target.value)} />
        <small className="text-muted">Shared over the items by their value and added to their cost. Not added to what you owe this supplier.</small>
      </div>
      <p className="text-muted" style={{ fontSize: '12px', marginTop: '-8px' }}>
        Each part&apos;s cost in Stock is its rate less every discount, plus its share of any freight, plus the GST you pay. The GST is also saved on the purchase for your GST return.
      </p>

      {/* Exactly what was read out of the file — nothing added, nothing rounded away — so it
          can be checked, and corrected, before it becomes stock and a supplier balance. */}
      <datalist id="import-part-options">{partOptions.map((option) => <option key={option.value} value={option.value} />)}</datalist>

      <div className="table-wrap">
        <div className="tbl-toolbar">
          <div className="tbl-toolbar-title">
            <strong>Review imported items</strong>
            <small>Edit a row to correct it before saving — a red row must be fixed first. Part no, HSN, OEM and brand are read from the document; fill in anything blank.</small>
          </div>
        </div>

        <div style={{ overflowX: 'auto', maxHeight: '330px', overflowY: 'auto' }}>
          <table className="erp-table">
            <thead><tr>
              <th style={{ width: '44px' }}>
                {/* Tick the items to add; untick anything on the bill you don't want in stock. */}
                <input type="checkbox" aria-label="Add every item" title="Add every item / none" disabled={confirmingImport}
                  checked={importIncludedCount === importPreview.lines.length}
                  ref={(box) => { if (box) box.indeterminate = importIncludedCount > 0 && importIncludedCount < importPreview.lines.length; }}
                  onChange={(event) => setImportPreview({ ...importPreview, lines: importPreview.lines.map((each) => ({ ...each, skip: !event.target.checked })) })} />
              </th>
              <th>Item</th><th>HSN</th><th className="text-right">Qty</th><th className="text-right">Rate on bill (₹)</th><th className="text-right">{gstTotals.separateFreight > 0 ? 'Cost in Stock (₹)' : 'Amount with GST (₹)'}</th><th>Match in Stock / review</th></tr></thead>
            <tbody>{importPreview.lines.map((line, index) => {
              const review = importReviews[index];
              const suggestion = review?.match.kind === 'suggested' ? review.match.product : null;
              const skipped = Boolean(line.skip);
              // The HSN code the matched part already carries, shown when the bill gave none.
              const partHsn = (review?.matchedProduct?.hsn_code ?? '').trim();
              const isInvalid = !skipped && (!line.description.trim() || line.quantity <= 0 || line.unit_price <= 0);
              return <tr key={index} data-testid={`import-line-${index}`} style={isInvalid ? { background: 'var(--color-danger-bg)' } : skipped ? { opacity: 0.5 } : undefined}>
                <td>
                  <input type="checkbox" aria-label={`Add item ${index + 1}`} checked={!skipped} disabled={confirmingImport}
                    onChange={(event) => updateImportedLine(index, { skip: !event.target.checked })} />
                </td>
                <td style={{ minWidth: '250px' }}>
                  <input list="import-part-options" className="form-input" aria-label={`Item ${index + 1}`} value={line.description} disabled={confirmingImport} onChange={(event) => updateImportedLine(index, { description: event.target.value })} />
                  {/* These are what let the next invoice from any supplier recognise this
                      same part, whoever's name it is printed under, so they are worth
                      checking now — while the document is still in front of you. */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px', marginTop: '4px' }}>
                    {IMPORT_IDENTIFIERS.map(({ field, label }) => (
                      <input key={field} className="form-input" style={{ fontSize: '12px', padding: '4px 6px' }}
                        placeholder={label} aria-label={`${label} for item ${index + 1}`}
                        value={line[field] ?? ''} disabled={confirmingImport}
                        onChange={(event) => updateImportedLine(index, { [field]: event.target.value })} />
                    ))}
                  </div>
                </td>
                <td style={{ minWidth: '104px' }}>
                  {/* Its own column so it is seen (the owner asked for every scanned item's HSN code).
                      A new part is created with it; a part you already have gets it when its own
                      HSN is blank. */}
                  <input className="form-input" style={!skipped && !line.hsn_code && !partHsn ? { borderColor: 'var(--color-warning)' } : undefined}
                    inputMode="numeric" maxLength={8} placeholder={partHsn || 'HSN'} aria-label={`HSN for item ${index + 1}`}
                    value={line.hsn_code ?? ''} disabled={confirmingImport}
                    onChange={(event) => updateImportedLine(index, { hsn_code: event.target.value.replace(/\D/g, '').slice(0, 8) })} />
                  {!skipped && (
                    line.hsn_code
                      ? (!isHsnCode(line.hsn_code) && <div className="text-warning" style={{ fontSize: '11px', marginTop: '2px' }}>HSN is 4, 6 or 8 digits</div>)
                      : partHsn
                        ? <div className="text-muted" style={{ fontSize: '11px', marginTop: '2px' }}>Your part has {partHsn}</div>
                        : <div className="text-warning" style={{ fontSize: '11px', marginTop: '2px' }}>Not on the bill; type it</div>
                  )}
                </td>
                <td style={{ minWidth: '82px' }}><input type="number" min="1" className="form-input text-right" aria-label={`Quantity for item ${index + 1}`} value={line.quantity} disabled={confirmingImport} onChange={(event) => updateImportedLine(index, { quantity: Number(event.target.value) })} /></td>
                <td style={{ minWidth: '128px' }}>
                  <input type="number" min="0.01" step="0.01" className="form-input text-right" aria-label={`Unit cost for item ${index + 1}`} value={line.unit_price} disabled={confirmingImport} onChange={(event) => updateImportedLine(index, { unit_price: Number(event.target.value) })} />
                  {/* This line's discount (Disc %) and GST rate (a bill can mix 18% and 28%), and its
                      cost with GST after every discount: what goes into Stock as the part's cost. */}
                  <div className="flex items-center gap-1" style={{ justifyContent: 'flex-end', marginTop: '3px', fontSize: '11px' }}>
                    <span className="text-muted">Disc %</span>
                    <input type="number" min="0" max="99" step="0.01" className="form-input text-right" style={{ width: '58px', padding: '1px 4px', fontSize: '11px' }}
                      aria-label={`Discount % for item ${index + 1}`} placeholder="0" disabled={confirmingImport}
                      value={line.discount_percent ?? ''} onChange={(event) => updateImportedLine(index, { discount_percent: cleanDiscountPercent(event.target.value) })} />
                  </div>
                  <div className="flex items-center gap-1" style={{ justifyContent: 'flex-end', marginTop: '3px', fontSize: '11px' }}>
                    <span className="text-muted">GST</span>
                    <select className="form-input form-select" style={{ width: 'auto', padding: '1px 20px 1px 4px', fontSize: '11px' }} aria-label={`GST for item ${index + 1}`}
                      value={lineGstPercent(line, gst)} disabled={confirmingImport}
                      onChange={(event) => updateImportedLine(index, { gst_percent: Number(event.target.value) })}>
                      {rateChoices(lineGstPercent(line, gst)).map((rate) => <option key={rate} value={rate}>{rateLabel(rate)}</option>)}
                    </select>
                  </div>
                  {line.unit_price > 0 && (costed[index]?.unit_price ?? 0) !== line.unit_price && (
                    <div className="text-muted text-right" style={{ fontSize: '11px', marginTop: '2px' }}>
                      Cost ₹{money(costed[index]?.unit_price ?? 0)}{!gst.pricesInclude && lineGstPercent(line, gst) > 0 ? ' with GST' : ''}{gstTotals.separateFreight > 0 ? ' and freight' : ''}
                    </div>
                  )}
                </td>
                <td className="text-right font-semibold">₹{money(line.quantity * (costed[index]?.unit_price ?? 0))}</td>
                <td style={{ minWidth: '300px' }}>
                  {skipped ? (
                    <span className="badge badge-muted">Not added</span>
                  ) : review?.needsDecision && review.match.kind === 'suggested' ? (
                    // Deliberately unresolved until the owner says so: the names only look
                    // alike, and guessing wrong puts this stock on the wrong part.
                    review.match.others && review.match.others.length > 0 ? (
                      // One number kept in several brands, and the bill does not say which: one
                      // button per brand, so the stock goes onto the right shelf.
                      <div>
                        <span className="badge badge-warning">Which brand?</span>
                        <div className="text-muted" style={{ fontSize: '12px', marginTop: '3px' }}>{review.match.reason}</div>
                        <div style={{ display: 'flex', gap: '6px', marginTop: '5px', flexWrap: 'wrap' }}>
                          {[review.match.product, ...review.match.others].map((candidate) => (
                            <button key={candidate.id} type="button" className="btn btn-sm btn-secondary" disabled={confirmingImport}
                              title={`${candidate.part_number} — ${candidate.name} · ${candidate.current_stock} in stock`}
                              onClick={() => setImportLinks((current) => ({ ...current, [index]: candidate.id }))}>
                              {candidate.brand?.trim() || 'No brand'}
                            </button>
                          ))}
                          <button type="button" className="btn btn-sm btn-ghost" disabled={confirmingImport || !line.brand?.trim()}
                            title={line.brand?.trim() ? `Add ${line.brand.trim()} as a new item with its own stock` : 'Type its brand in the Brand box first'}
                            onClick={() => setImportLinks((current) => ({ ...current, [index]: NEW_PART }))}>
                            A new brand
                          </button>
                        </div>
                        {!line.brand?.trim() && (
                          <div className="text-muted" style={{ fontSize: '11.5px', marginTop: '3px' }}>For a brand you don&apos;t stock yet, type it in the Brand box first.</div>
                        )}
                      </div>
                    ) : (
                    <div>
                      <span className="badge badge-warning">Same part?</span>
                      <div style={{ fontSize: '12px', marginTop: '3px' }}>
                        <strong>{review.match.product.part_number}</strong> — {review.match.product.name}{review.match.product.brand ? ` (${review.match.product.brand})` : ''}
                        <div className="text-muted">Already in stock: {review.match.product.current_stock} · {review.match.reason}</div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', marginTop: '5px' }}>
                        <button type="button" className="btn btn-sm btn-primary" disabled={confirmingImport}
                          onClick={() => setImportLinks((current) => ({ ...current, [index]: suggestion?.id ?? NEW_PART }))}>
                          Same part
                        </button>
                        <button type="button" className="btn btn-sm btn-secondary" disabled={confirmingImport}
                          onClick={() => setImportLinks((current) => ({ ...current, [index]: NEW_PART }))}>
                          Different part
                        </button>
                        <button type="button" className="btn btn-sm btn-ghost" disabled={confirmingImport}
                          onClick={() => setPicking(picking === index ? null : index)}>
                          Pick another
                        </button>
                      </div>
                      {pickerFor(index)}
                    </div>
                    )
                  ) : review?.matchedProduct ? (
                    <div>
                      <span className="badge badge-success">{importLinks[index] ? 'Linked by you' : 'Matched'}</span>{' '}
                      <strong style={{ fontSize: '12px' }}>{review.matchedProduct.part_number}</strong>
                      <div className="text-muted" style={{ fontSize: '12px', marginTop: '3px' }}>
                        {review.matchedProduct.name}{review.matchedProduct.brand ? ` (${review.matchedProduct.brand})` : ''}
                        {review.match.kind === 'exact' && !importLinks[index] ? ` · ${review.match.reason}` : ''}
                      </div>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        {importLinks[index] && importLinks[index] !== NEW_PART && (
                          <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '0', fontSize: '11px' }} disabled={confirmingImport}
                            onClick={() => setImportLinks((current) => ({ ...current, [index]: NEW_PART }))}>
                            Undo — make it a new part
                          </button>
                        )}
                        <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '0', fontSize: '11px' }} disabled={confirmingImport}
                          onClick={() => setPicking(picking === index ? null : index)}>
                          Wrong part? Pick another
                        </button>
                      </div>
                      {pickerFor(index)}
                    </div>
                  ) : (
                    <div>
                      <span className="badge badge-warning">New part</span>
                      <div className="text-muted" style={{ fontSize: '12px', marginTop: '3px' }}>Not found in Stock. If you already have it under another name, pick it:</div>
                      <button type="button" className="btn btn-sm btn-secondary" style={{ marginTop: '5px' }} disabled={confirmingImport}
                        onClick={() => setPicking(picking === index ? null : index)}>
                        Pick from my parts
                      </button>
                      {pickerFor(index)}
                    </div>
                  )}
                  {!skipped && review && review.fills.length > 0 && (
                    <div className="text-success" style={{ fontSize: '12px', marginTop: '4px' }}>
                      Will fill in from this invoice: {review.fills.join(', ')}
                    </div>
                  )}
                  {!skipped && review?.conflicts.map((conflict) => <div key={conflict} className="text-warning" style={{ fontSize: '12px', marginTop: '4px' }}>{conflict}</div>)}
                  {!skipped && review?.warnings.map((warning) => <div key={warning} className={warning.includes('must be') ? 'text-danger' : 'text-warning'} style={{ fontSize: '12px', marginTop: '4px' }}>{warning}</div>)}
                </td>
              </tr>;
            })}</tbody>
          </table>
        </div>

        <div className="pager">
          <div className="pager-info">
            {importIncludedCount === importPreview.lines.length
              ? <><strong>{importPreview.lines.length}</strong> {importPreview.lines.length === 1 ? 'line item' : 'line items'}</>
              : <><strong>{importIncludedCount}</strong> of {importPreview.lines.length} items will be added · untick any you don&apos;t want</>}
          </div>
          <div className="pager-info" data-testid="import-totals">
            {(gstTotals.lineDiscount > 0 || gstTotals.billDiscount > 0 || gstTotals.charges > 0) && <>Items ₹{money(gstTotals.gross)} · </>}
            {gstTotals.lineDiscount + gstTotals.billDiscount > 0 && <>Discount −₹{money(gstTotals.lineDiscount + gstTotals.billDiscount)} · </>}
            {gstTotals.charges > 0 && <>Freight +₹{money(gstTotals.charges)} · </>}
            {gstTotals.gst > 0 && <>Before GST ₹{money(gstTotals.beforeGst)} · GST ₹{money(gstTotals.gst)} · </>}
            {gstTotals.separateFreight > 0 ? 'Bill total' : 'Total'} <strong>₹{money(importedPreviewTotal)}</strong>
          </div>
        </div>
        {gstTotals.separateFreight > 0 && (
          <div className="text-muted" style={{ fontSize: '12.5px', padding: '0 12px 6px', textAlign: 'right' }} data-testid="import-freight-note">
            + Freight paid separately ₹{money(gstTotals.separateFreight)} = these parts cost <strong>₹{money(gstTotals.stockTotal)}</strong> in all. The freight is not added to what you owe {importPreview.supplier.trim() || 'the supplier'}.
          </div>
        )}
        {/* The total worked out here against the one printed on the bill. A difference is almost
            always a wrong GST rate, or a discount, freight or round-off on the bill. */}
        {totalCheck && (
          <div className={totalCheck.difference === 0 ? 'text-success' : 'text-warning'} style={{ fontSize: '12.5px', padding: '6px 12px' }} role="status">
            {totalCheck.difference === 0
              ? `✓ Matches the bill's total of ₹${money(importPreview.billTotal ?? 0)}.`
              : `The bill's total is ₹${money(importPreview.billTotal ?? 0)}, ₹${money(Math.abs(totalCheck.difference))} ${totalCheck.difference > 0 ? 'more' : 'less'} than this. Check each item's Disc %, the discount on the whole bill, freight, and the GST rate.`}
          </div>
        )}
      </div>

      {importHasInvalidLine && <div className="alert alert-danger" role="alert">Fix the red rows before recording this purchase, or untick them to leave them off.</div>}
      {importIncludedCount === 0 && <div className="alert alert-warning" role="alert">No items are ticked. Tick the items you want to add to stock.</div>}
      {importUndecidedCount > 0 && (
        <div className="alert alert-warning" role="alert">
          {importUndecidedCount === 1 ? 'One item looks' : `${importUndecidedCount} items look`} like {importUndecidedCount === 1 ? 'a part' : 'parts'} you already stock under a different name.
          Choose <strong>Same part</strong> or <strong>Different part</strong> for each — otherwise a duplicate part gets created.
        </div>
      )}

      <div className="form-grid-2">
        <div className="form-group">
          <label className="form-label" htmlFor="import-payment-status">Payment to Supplier</label>
          <select id="import-payment-status" className="form-input form-select" value={importPaymentStatus} disabled={confirmingImport}
            onChange={(event) => setImportPaymentStatus(event.target.value as PaymentStatus)}>
            <option value="paid">Paid in Full</option>
            <option value="partial">Partially Paid</option>
            <option value="unpaid">Unpaid (Credit)</option>
          </select>
        </div>
        {importPaymentStatus === 'partial' && (
          <div className="form-group">
            <label className="form-label" htmlFor="import-amount-paid">Amount Paid (₹)</label>
            <input id="import-amount-paid" type="number" min="0" max={importedPreviewTotal} className="form-input" value={importAmountPaid}
              disabled={confirmingImport} onChange={(event) => setImportAmountPaid(Number(event.target.value))} />
          </div>
        )}
      </div>
      {importPaymentStatus !== 'unpaid' && moneySlot}

      <div className="flex justify-between items-center invoice-summary">
        <div><span className="text-muted">Paid: </span><strong className="text-success">₹{money(importPaidAmount)}</strong></div>
        <div><span className="text-muted">Balance to supplier: </span><strong className={importedPreviewTotal - importPaidAmount > 0 ? 'text-danger' : 'text-muted'}>₹{money(importedPreviewTotal - importPaidAmount)}</strong></div>
        <div><strong>Total{gstTotals.gst > 0 ? ' with GST' : ''}: </strong><span className="invoice-total">₹{money(importedPreviewTotal)}</span></div>
      </div>

      <p className="text-muted" style={{ fontSize: '12px' }}>
        Anything here that isn&apos;t already in Stock is added as a new part when you record this purchase.
        A line you link to one of your parts by hand teaches the ERP this supplier&apos;s name for it, so their next bill matches it by itself.
        {importFillCount > 0 && ' Blank details on parts you already stock will be filled in from this invoice; anything you entered yourself is left alone.'}
      </p>
    </div>
    <div className="modal-footer"><button type="button" className="btn btn-secondary" disabled={confirmingImport} onClick={() => { setImportPreview(null); setImportLinks({}); }}>Cancel</button><button type="button" className="btn btn-primary" onClick={confirmImportedPO} disabled={!importPreview.supplier.trim() || importHasInvalidLine || importUndecidedCount > 0 || importIncludedCount === 0 || confirmingImport}>{confirmingImport ? 'Saving…' : `Record Purchase${importWarningCount > 0 ? ' After Review' : ''}`}</button></div>
    </div></div>
  );
}
