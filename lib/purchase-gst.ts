/**
 * GST on a scanned supplier bill.
 *
 * The owner: "when I scan a bill in the ERP it does not add the GST in the price of the items"
 * (December 2026). The scan read each item's rate as printed — before GST on almost every bill —
 * and recorded that as the purchase. So the purchase total was short of what the bill asks for, the
 * supplier balance was short by the GST, and the GST to claim back was never recorded.
 *
 * The owner chose for a part's cost in Stock to include the GST paid (₹1,200 + 18% → ₹1,416). So:
 *   - each line's cost is its rate on the bill with its GST added (or as printed, when the bill's
 *     rates already include GST);
 *   - the purchase total is the bill's total with GST, which is what is owed to the supplier;
 *   - the GST in it is still recorded on the purchase, for the GST return.
 *
 * Only the rules live here; the review screen shows them and the purchases page saves them.
 */

import { round2 } from '@/lib/money';

/** The usual GST rates, offered on the review screen. */
export const GST_RATES = [0, 5, 12, 18, 28] as const;

/** How GST applies to one bill: its rate, and whether the item rates printed on it include it. */
export type BillGst = { percent: number; pricesInclude: boolean };

/** A bill line as far as GST is concerned. `gst_percent` is the line's own rate, when the bill
 *  prints one per line; otherwise the bill's rate applies. */
export type GstLine = { quantity: number; unit_price: number; gst_percent?: number | null; skip?: boolean };

/** A GST rate read off a bill, or null when it is not one (0 to 40 per cent). */
export function cleanGstPercent(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(String(value).replace(/%/g, '').trim());
  return Number.isFinite(number) && number >= 0 && number <= 40 ? round2(number) : null;
}

/** The rate that applies to a line: its own, else the bill's. */
export function lineGstPercent(line: GstLine, bill: BillGst): number {
  return cleanGstPercent(line.gst_percent) ?? bill.percent;
}

/** One unit's cost with GST: the rate on the bill with its GST added, or as printed when the bill's
 *  rates already include GST. */
export function costWithGst(line: GstLine, bill: BillGst): number {
  const price = Number(line.unit_price) || 0;
  return bill.pricesInclude ? round2(price) : round2(price * (1 + lineGstPercent(line, bill) / 100));
}

/** The GST inside one line's amount. */
export function lineGst(line: GstLine, bill: BillGst): number {
  const rate = lineGstPercent(line, bill);
  const amount = (Number(line.quantity) || 0) * (Number(line.unit_price) || 0);
  return round2(bill.pricesInclude ? amount - amount / (1 + rate / 100) : amount * (rate / 100));
}

/** The lines with each unit price replaced by its cost with GST: what is compared with a part's
 *  cost, put into stock, and added up as the purchase total. */
export function withGstCosts<T extends GstLine>(lines: readonly T[], bill: BillGst): T[] {
  return lines.map((line) => ({ ...line, unit_price: costWithGst(line, bill) }));
}

/** A bill's totals over the lines being added: before GST, the GST, and the total with GST. */
export function billGstTotals(lines: readonly GstLine[], bill: BillGst): { beforeGst: number; gst: number; total: number } {
  let total = 0;
  let gst = 0;
  for (const line of lines) {
    if (line.skip) continue;
    total += (Number(line.quantity) || 0) * costWithGst(line, bill);
    gst += lineGst(line, bill);
  }
  return { beforeGst: round2(total - gst), gst: round2(gst), total: round2(total) };
}

/** The single rate a purchase is recorded at, or null when its lines use different rates. */
export function purchaseGstRate(lines: readonly GstLine[], bill: BillGst): number | null {
  const rates = new Set(lines.filter((line) => !line.skip).map((line) => lineGstPercent(line, bill)));
  return rates.size === 1 ? [...rates][0] : rates.size === 0 ? bill.percent : null;
}

/** What a scan says about GST, with a sensible default when it says nothing: a bill from a supplier
 *  with a GSTIN usually adds 18% on top (most machine parts), and one without a GSTIN charges no GST. */
export function scannedBillGst(scan: { bill_gst_percent?: unknown; prices_include_gst?: unknown; supplier_gstin?: unknown; items?: Array<{ gst_percent?: unknown }> }): BillGst {
  const lineRates = (scan.items ?? []).map((item) => cleanGstPercent(item.gst_percent)).filter((rate): rate is number => rate !== null);
  const commonLineRate = lineRates.length > 0 && lineRates.every((rate) => rate === lineRates[0]) ? lineRates[0] : null;
  const hasGstin = typeof scan.supplier_gstin === 'string' && scan.supplier_gstin.trim().length >= 15;
  const percent = cleanGstPercent(scan.bill_gst_percent) ?? commonLineRate ?? (hasGstin ? 18 : 0);
  return { percent, pricesInclude: scan.prices_include_gst === true };
}

/** How the total worked out here compares with the total printed on the bill: null when the bill's
 *  total was not read. Within ₹2 counts as matching (bills round off to the rupee). */
export function billTotalCheck(total: number, printed: number | null | undefined): { matches: boolean; difference: number } | null {
  const bill = Number(printed);
  if (printed === null || printed === undefined || !Number.isFinite(bill) || bill <= 0) return null;
  const difference = round2(bill - total);
  return { matches: Math.abs(difference) <= 2, difference };
}
