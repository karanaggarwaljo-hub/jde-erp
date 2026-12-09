/**
 * What the CA needs from the period's sales for the GST return (GSTR-1), worked out from the bills
 * exactly as they print (lib/tally-invoice.ts), so the summary can never disagree with a bill:
 *
 *   - B2B (sales to a buyer with a GSTIN) against B2C (everyone else): count, taxable value, tax;
 *   - the HSN-wise summary (GSTR-1 table 12): quantity, taxable value and each kind of tax per HSN.
 *
 * Pure. The Reports screen hands it one printed bill per sale in the period.
 */

import { type TallyInvoice } from './tally-invoice';

export type GstSide = { bills: number; taxable: number; tax: number };

export type HsnRow = { hsn: string; qty: number; taxable: number; igst: number; cgst: number; stateTax: number; tax: number };

export type GstSummary = {
  b2b: GstSide;
  b2c: GstSide;
  hsn: HsnRow[];
  /** Taxable value on lines with no HSN code: the return needs one for every line. */
  withoutHsn: number;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/** "1,23,456.78" → 123456.78 (the bill's printed amounts). */
function amount(printed: string | null | undefined): number {
  const parsed = Number(String(printed ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

export const NO_HSN = 'No HSN';

export function gstSummary(bills: TallyInvoice[]): GstSummary {
  const b2b: GstSide = { bills: 0, taxable: 0, tax: 0 };
  const b2c: GstSide = { bills: 0, taxable: 0, tax: 0 };
  const byHsn = new Map<string, HsnRow>();

  for (const doc of bills) {
    if (doc.cancelled) continue;
    const taxable = amount(doc.taxTotal.taxable);
    const tax = amount(doc.taxTotal.totalTax);
    const side = doc.buyer.gstin ? b2b : b2c;
    side.bills += 1;
    side.taxable += taxable;
    side.tax += tax;

    // Quantities per HSN from the lines; values from the bill's own HSN-wise tax rows.
    const qtyByHsn = new Map<string, number>();
    for (const item of doc.items) {
      const key = item.hsn.replace(/\s/g, '') || NO_HSN;
      qtyByHsn.set(key, (qtyByHsn.get(key) ?? 0) + (Number(item.qty) || 0));
    }
    for (const row of doc.taxRows) {
      const key = row.hsn.replace(/\s/g, '') || NO_HSN;
      const entry = byHsn.get(key) ?? { hsn: key, qty: 0, taxable: 0, igst: 0, cgst: 0, stateTax: 0, tax: 0 };
      entry.qty += qtyByHsn.get(key) ?? 0;
      qtyByHsn.delete(key);
      entry.taxable += amount(row.taxable);
      entry.igst += amount(row.igst);
      entry.cgst += amount(row.cgst);
      entry.stateTax += amount(row.sgst);
      entry.tax += amount(row.totalTax);
      byHsn.set(key, entry);
    }
  }

  const hsn = [...byHsn.values()]
    .map((row) => ({ ...row, qty: round2(row.qty), taxable: round2(row.taxable), igst: round2(row.igst), cgst: round2(row.cgst), stateTax: round2(row.stateTax), tax: round2(row.tax) }))
    .sort((a, b) => (a.hsn === NO_HSN ? 1 : b.hsn === NO_HSN ? -1 : a.hsn.localeCompare(b.hsn)));
  return {
    b2b: { bills: b2b.bills, taxable: round2(b2b.taxable), tax: round2(b2b.tax) },
    b2c: { bills: b2c.bills, taxable: round2(b2c.taxable), tax: round2(b2c.tax) },
    hsn,
    withoutHsn: hsn.find((row) => row.hsn === NO_HSN)?.taxable ?? 0,
  };
}
