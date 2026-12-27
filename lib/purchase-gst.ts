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

/** How a bill is priced: its GST rate, whether the item rates printed on it include GST, and any
 *  discount taken off the whole bill and freight or other charges added to it (₹, before GST).
 *
 *  The owner (December 2026): "it does not read the bill discount, and the final amount on the bill
 *  and the amount shown on the ERP were completely different". Discounts on a line (Disc %) and on
 *  the whole bill, and freight, all change what each part really cost. */
export type BillGst = {
  percent: number;
  pricesInclude: boolean;
  discount?: number;
  charges?: number;
  /** Freight not on this bill, paid separately (to a transporter, say), in ₹. The owner asked for it
   *  to be entered by hand and shared over the items by their value (December 2026). It goes into
   *  the parts' cost, but not into what is owed to this supplier, and carries no GST here. */
  separateFreight?: number;
};

/** A bill line as far as its cost is concerned. `gst_percent` is the line's own rate, when the bill
 *  prints one per line; otherwise the bill's rate applies. `discount_percent` is the line's own
 *  discount (Disc %). */
export type GstLine = { quantity: number; unit_price: number; gst_percent?: number | null; discount_percent?: number | null; skip?: boolean };

/** A discount percent read off a bill, or null when it is not one (0 up to, not including, 100). */
export function cleanDiscountPercent(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(String(value).replace(/%/g, '').trim());
  return Number.isFinite(number) && number > 0 && number < 100 ? round2(number) : null;
}

/** A line's discount percent: as printed, or worked out from its printed amount when that is less
 *  than quantity × rate (a discount shown as an amount, not a percent). */
export function scannedLineDiscount(line: { quantity?: unknown; unit_price?: unknown; discount_percent?: unknown; line_amount?: unknown }): number | null {
  const printed = cleanDiscountPercent(line.discount_percent);
  if (printed !== null) return printed;
  const gross = (Number(line.quantity) || 0) * (Number(line.unit_price) || 0);
  const amount = Number(line.line_amount);
  if (gross <= 0 || !Number.isFinite(amount) || amount <= 0 || amount >= gross - 0.5) return null;
  return cleanDiscountPercent((1 - amount / gross) * 100);
}

/** A rupee amount off or on the whole bill, never negative. */
const rupees = (value: unknown) => Math.max(0, Number(value) || 0);

/** One unit's rate after its own discount. */
function netRate(line: GstLine): number {
  return (Number(line.unit_price) || 0) * (1 - (cleanDiscountPercent(line.discount_percent) ?? 0) / 100);
}

/** What the whole-bill discount and charges do to every line, as one multiplier on the lines'
 *  value: they are shared out in proportion to it, as a discount on the bill is. */
function billFactor(lines: readonly GstLine[], bill: BillGst): number {
  const value = lines.reduce((sum, line) => sum + (line.skip ? 0 : (Number(line.quantity) || 0) * netRate(line)), 0);
  if (value <= 0) return 1;
  return Math.max(0, (value - rupees(bill.discount) + rupees(bill.charges)) / value);
}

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

/** One unit's cost with GST: the rate on the bill less its discount, its share of the whole-bill
 *  discount and charges (`factor`, from billFactor), with its GST added — or as it stands when the
 *  bill's rates already include GST. */
export function costWithGst(line: GstLine, bill: BillGst, factor = 1): number {
  const price = netRate(line) * factor;
  return bill.pricesInclude ? round2(price) : round2(price * (1 + lineGstPercent(line, bill) / 100));
}

/** The GST inside one line's amount. */
export function lineGst(line: GstLine, bill: BillGst, factor = 1): number {
  const rate = lineGstPercent(line, bill);
  const amount = (Number(line.quantity) || 0) * netRate(line) * factor;
  return round2(bill.pricesInclude ? amount - amount / (1 + rate / 100) : amount * (rate / 100));
}

/** Freight paid separately, per rupee of the items' value (after discounts, before GST): each line
 *  gets its share by its value. */
function freightPerRupee(lines: readonly GstLine[], bill: BillGst, factor: number): number {
  const freight = rupees(bill.separateFreight);
  if (freight <= 0) return 0;
  const value = lines.reduce((sum, line) => sum + (line.skip ? 0 : (Number(line.quantity) || 0) * netRate(line) * factor), 0);
  return value > 0 ? freight / value : 0;
}

/** One unit's cost in Stock: its cost with GST, plus its share of freight paid separately. */
function stockCost(line: GstLine, bill: BillGst, factor: number, perRupee: number): number {
  return round2(costWithGst(line, bill, factor) + netRate(line) * factor * perRupee);
}

/** The lines with each unit price replaced by its cost in Stock, after every discount and charge,
 *  with GST and its share of any freight paid separately: what is compared with a part's cost and
 *  put into stock. */
export function withGstCosts<T extends GstLine>(lines: readonly T[], bill: BillGst): T[] {
  const factor = billFactor(lines, bill);
  const perRupee = freightPerRupee(lines, bill, factor);
  return lines.map((line) => ({ ...line, unit_price: stockCost(line, bill, factor, perRupee) }));
}

export type BillTotals = {
  /** Quantity × rate as printed, before any discount. */
  gross: number;
  /** Taken off by the lines' own discounts. */
  lineDiscount: number;
  /** Taken off the whole bill. */
  billDiscount: number;
  /** Freight and other charges added. */
  charges: number;
  beforeGst: number;
  gst: number;
  /** What the bill comes to, with GST: what is owed to the supplier. */
  total: number;
  /** Freight paid separately, not on the bill. */
  separateFreight: number;
  /** What these parts cost in all: the bill's total plus freight paid separately. */
  stockTotal: number;
};

/** A bill's totals over the lines being added, from the rates printed to the total with GST. */
export function billGstTotals(lines: readonly GstLine[], bill: BillGst): BillTotals {
  const factor = billFactor(lines, bill);
  const perRupee = freightPerRupee(lines, bill, factor);
  let gross = 0;
  let net = 0;
  let total = 0;
  let stockTotal = 0;
  let gst = 0;
  for (const line of lines) {
    if (line.skip) continue;
    const quantity = Number(line.quantity) || 0;
    gross += quantity * (Number(line.unit_price) || 0);
    net += quantity * netRate(line);
    total += quantity * costWithGst(line, bill, factor);
    stockTotal += quantity * stockCost(line, bill, factor, perRupee);
    gst += lineGst(line, bill, factor);
  }
  const anyLine = lines.some((line) => !line.skip && (Number(line.quantity) || 0) * netRate(line) > 0);
  return {
    gross: round2(gross),
    lineDiscount: round2(gross - net),
    billDiscount: anyLine ? round2(rupees(bill.discount)) : 0,
    charges: anyLine ? round2(rupees(bill.charges)) : 0,
    beforeGst: round2(total - gst),
    gst: round2(gst),
    total: round2(total),
    separateFreight: anyLine && perRupee > 0 ? round2(rupees(bill.separateFreight)) : 0,
    stockTotal: round2(stockTotal),
  };
}

/** The single rate a purchase is recorded at, or null when its lines use different rates. */
export function purchaseGstRate(lines: readonly GstLine[], bill: BillGst): number | null {
  const rates = new Set(lines.filter((line) => !line.skip).map((line) => lineGstPercent(line, bill)));
  return rates.size === 1 ? [...rates][0] : rates.size === 0 ? bill.percent : null;
}

/** What a scan says about GST, with a sensible default when it says nothing: a bill from a supplier
 *  with a GSTIN usually adds 18% on top (most machine parts), and one without a GSTIN charges no GST. */
export function scannedBillGst(scan: { bill_gst_percent?: unknown; prices_include_gst?: unknown; supplier_gstin?: unknown; bill_discount?: unknown; other_charges?: unknown; items?: Array<{ gst_percent?: unknown }> }): BillGst {
  const lineRates = (scan.items ?? []).map((item) => cleanGstPercent(item.gst_percent)).filter((rate): rate is number => rate !== null);
  const commonLineRate = lineRates.length > 0 && lineRates.every((rate) => rate === lineRates[0]) ? lineRates[0] : null;
  const hasGstin = typeof scan.supplier_gstin === 'string' && scan.supplier_gstin.trim().length >= 15;
  const percent = cleanGstPercent(scan.bill_gst_percent) ?? commonLineRate ?? (hasGstin ? 18 : 0);
  const discount = round2(rupees(scan.bill_discount));
  const charges = round2(rupees(scan.other_charges));
  return { percent, pricesInclude: scan.prices_include_gst === true, ...(discount ? { discount } : {}), ...(charges ? { charges } : {}) };
}

/** How the total worked out here compares with the total printed on the bill: null when the bill's
 *  total was not read. Within ₹2 counts as matching (bills round off to the rupee). */
export function billTotalCheck(total: number, printed: number | null | undefined): { matches: boolean; difference: number } | null {
  const bill = Number(printed);
  if (printed === null || printed === undefined || !Number.isFinite(bill) || bill <= 0) return null;
  const difference = round2(bill - total);
  return { matches: Math.abs(difference) <= 2, difference };
}
