/**
 * An e-way bill file for a sales invoice, in the JSON the government's e-way bill site takes under
 * "Generate Bulk" (ewaybillgst.gov.in): the same file NIC's own bulk preparation tool writes. The
 * owner uploads it there and gets the 12-digit e-way bill number back, instead of typing the whole
 * bill into the site again (December 2026). Free: nothing here talks to the government; a direct
 * connection needs a paid GST provider.
 *
 * Pure. Every figure comes from the printed bill (lib/tally-invoice.ts), so the e-way bill can never
 * say something the invoice does not. What the bill cannot know (the vehicle, the distance, a PIN
 * code missing from an address) is asked for on the bill page.
 *
 * GST rules followed (Rule 138, CGST Rules 2017):
 *   - needed when one consignment's value, GST included, is over Rs. 50,000 and it moves in a
 *     vehicle; Chandigarh to Mohali, Zirakpur or Panchkula is another state, so it always applies;
 *   - an e-way bill cannot be made for an invoice older than 180 days (from 1 January 2025);
 *   - distance 0 lets the site work it out from the two PIN codes.
 */

import { type TallyInvoice } from './tally-invoice';

/** Over this value, GST included, goods moving by vehicle need an e-way bill. */
export const EWAY_BILL_LIMIT = 50000;

/** The bulk tool's format version, as NIC's June 2021 preparation tool writes it. */
export const EWAY_FILE_VERSION = '1.0.0621';

/** An e-way bill cannot be made for an invoice older than this (from 1 January 2025). */
export const EWAY_MAX_DOCUMENT_AGE_DAYS = 180;

export const EWAY_PORTAL_URL = 'https://ewaybillgst.gov.in';

export type EwayOptions = {
  vehicleNo?: string;
  /** The transporter's GSTIN or TRANSIN, when a transporter carries the goods. */
  transporterId?: string;
  transporterName?: string;
  /** Kilometres; blank or 0 lets the site work it out from the PIN codes. */
  distanceKm?: string | number;
  fromPin?: string;
  toPin?: string;
};

export type EwayItem = {
  itemNo: number;
  productName: string;
  productDesc: string;
  hsnCode: number;
  quantity: number;
  qtyUnit: string;
  taxableAmount: number;
  sgstRate: number;
  cgstRate: number;
  igstRate: number;
  cessRate: number;
  cessNonAdvol: number;
};

export type EwayBill = {
  userGstin: string;
  supplyType: 'O';
  subSupplyType: number;
  subSupplyDesc: string;
  docType: 'INV';
  docNo: string;
  docDate: string;
  transType: number;
  fromGstin: string;
  fromTrdName: string;
  fromAddr1: string;
  fromAddr2: string;
  fromPlace: string;
  fromPincode: number;
  fromStateCode: number;
  actualFromStateCode: number;
  toGstin: string;
  toTrdName: string;
  toAddr1: string;
  toAddr2: string;
  toPlace: string;
  toPincode: number;
  toStateCode: number;
  actualToStateCode: number;
  totalValue: number;
  cgstValue: number;
  sgstValue: number;
  igstValue: number;
  cessValue: number;
  TotNonAdvolVal: number;
  OthValue: number;
  totInvValue: number;
  transMode: number;
  transDistance: number;
  transporterName: string;
  transporterId: string;
  transDocNo: string;
  transDocDate: string;
  vehicleNo: string;
  vehicleType: 'R';
  mainHsnCode: number;
  itemList: EwayItem[];
};

export type EwayFile = { version: string; billLists: EwayBill[] };

export type EwayResult = {
  /** Null while anything in `problems` stops the file being made. */
  file: EwayFile | null;
  /** What must be fixed first, in plain words. */
  problems: string[];
  /** Whether this bill's value is over the limit. */
  needed: boolean;
  /** The figures the e-way bill carries, for the page to show (and to type by hand if ever needed). */
  summary: {
    from: string;
    to: string;
    taxable: number;
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
    interState: boolean;
    lines: Array<{ name: string; hsn: string; qty: number; taxable: number }>;
  };
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/** "1,23,456.78" or "-1,200.00" (as the bill prints amounts) → a number. */
export function amountOf(printed: string | null | undefined): number {
  const parsed = Number(String(printed ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** The 6-digit Indian PIN code in an address: the last one, as addresses end with it. Indian PIN
 *  codes never start with 0. */
export function findPincode(address: string | null | undefined): string {
  const matches = String(address ?? '').match(/(?<!\d)[1-9]\d{2}\s?\d{3}(?!\d)/g);
  return matches ? matches[matches.length - 1].replace(/\s/g, '') : '';
}

export function cleanPin(value: string | null | undefined): string {
  return String(value ?? '').replace(/\D/g, '').slice(0, 6);
}

export function isPin(value: string): boolean {
  return /^[1-9]\d{5}$/.test(value);
}

/** A vehicle number as the site wants it: capitals, no spaces or dashes ("CH 01 AB-1234" →
 *  "CH01AB1234"). */
export function cleanVehicleNo(value: string | null | undefined): string {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Ordinary state registrations (CH01AB1234, PB65A1234, HR26DK8337), Bharat series (22BH1234AA),
 *  and temporary ones (T0123CH1234AB / TR...). */
export function isVehicleNo(value: string): boolean {
  return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(value)
    || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(value)
    || /^T[R0-9][A-Z0-9]{6,13}$/.test(value);
}

/** The first vehicle number written in a piece of text, such as the bill's "Dispatched through"
 *  ("By road, PB65 AB 1234 / transporter" → "PB65AB1234"), or ''. */
export function vehicleNoIn(text: string | null | undefined): string {
  const source = String(text ?? '').toUpperCase();
  const match = source.match(/\b[A-Z]{2}[\s-]?\d{1,2}[\s-]?[A-Z]{0,3}[\s-]?\d{4}\b/);
  return match ? cleanVehicleNo(match[0]) : '';
}

/** A 12-digit e-way bill number, spaces allowed ("1234 5678 9012"), or '' when it is not one. */
export function cleanEwayBillNo(value: string | null | undefined): string {
  const digits = String(value ?? '').replace(/[\s-]/g, '');
  return /^\d{12}$/.test(digits) ? digits : '';
}

/** "123456789012" → "1234 5678 9012", as the site prints it. */
export function formatEwayBillNo(value: string | null | undefined): string {
  const digits = cleanEwayBillNo(value);
  return digits ? `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}` : String(value ?? '').trim();
}

/** Text the site accepts in names and addresses: letters, digits and a few signs; anything else
 *  becomes a space. */
function siteText(value: string | null | undefined, max: number): string {
  return String(value ?? '')
    .replace(/[^A-Za-z0-9 .,\-/&()#@':]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

/** An address as the site's three boxes: first line, the rest, and the town (its last line, without
 *  the PIN code). */
function addressParts(lines: string[], fallbackPlace: string): { addr1: string; addr2: string; place: string } {
  const withoutPin = lines.map((line) => line.replace(/(?<!\d)[1-9]\d{2}\s?\d{3}(?!\d)/g, ' ').replace(/[\s,-]+$/g, '').replace(/^[\s,-]+/g, '').trim()).filter(Boolean);
  const place = withoutPin.length > 1 ? withoutPin[withoutPin.length - 1] : fallbackPlace;
  const rest = withoutPin.length > 1 ? withoutPin.slice(1, -1) : [];
  return {
    addr1: siteText(withoutPin[0] ?? '', 120),
    addr2: siteText(rest.join(', '), 120),
    place: siteText(place || fallbackPlace, 50),
  };
}

/** "2026-12-09" → "09/12/2026", the site's date format. */
export function siteDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

/** Whole days from the invoice date to today (both "YYYY-MM-DD"). */
function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${String(fromIso).slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${String(toIso).slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(from) && Number.isFinite(to) ? Math.round((to - from) / 86400000) : 0;
}

/** The bill's GST rate, from the tax lines it prints (CGST 9% + SGST 9%, or IGST 18%). */
function rateOf(doc: TallyInvoice): number {
  const igst = doc.charges.find((charge) => charge.label === 'IGST');
  if (igst) return amountOf(igst.rate);
  const cgst = doc.charges.find((charge) => charge.label === 'CGST');
  return cgst ? round2(amountOf(cgst.rate) * 2) : 0;
}

function hsnDigits(value: string): string {
  return String(value ?? '').replace(/\D/g, '');
}

/**
 * The e-way bill for one printed bill, or what stops it being made.
 * `today` is "YYYY-MM-DD" (passed in so the result does not depend on the clock).
 */
export function buildEwayBill(
  doc: TallyInvoice,
  invoice: { id: string; date: string; status?: string | null },
  options: EwayOptions,
  today: string,
): EwayResult {
  const problems: string[] = [];
  const taxable = round2(amountOf(doc.taxTotal.taxable));
  const tax = round2(amountOf(doc.taxTotal.totalTax));
  const interState = doc.interState;
  const cgst = interState ? 0 : round2(amountOf(doc.taxTotal.cgst));
  const sgst = interState ? 0 : round2(amountOf(doc.taxTotal.sgst));
  const igst = interState ? tax : 0;
  // The grand total may carry the round-off; any other gap (a later return) is left out.
  const billTotal = amountOf(doc.total);
  const roundOff = Math.abs(billTotal - (taxable + tax)) <= 1 ? round2(billTotal - (taxable + tax)) : 0;
  const total = round2(taxable + tax + roundOff);
  const needed = total > EWAY_BILL_LIMIT;
  const rate = rateOf(doc);

  // The bill's taxable value shared over its lines by what each line was charged, so a bill
  // discount comes off every line and the lines add up to the total exactly.
  const lineAmounts = doc.items.map((item) => amountOf(item.amount));
  const lineSum = lineAmounts.reduce((sum, value) => sum + value, 0);
  let left = taxable;
  const lineTaxable = lineAmounts.map((amount, index) => {
    const last = index === lineAmounts.length - 1;
    const share = last ? left : round2(lineSum > 0 ? (taxable * amount) / lineSum : taxable / lineAmounts.length);
    left = round2(left - share);
    return share;
  });

  const seller = doc.seller;
  const buyer = doc.consignee;
  const fromPin = cleanPin(options.fromPin);
  const toPin = cleanPin(options.toPin);
  const vehicleNo = cleanVehicleNo(options.vehicleNo);
  const transporterId = String(options.transporterId ?? '').toUpperCase().replace(/\s/g, '');
  const distanceText = String(options.distanceKm ?? '').trim();
  const distance = distanceText === '' ? 0 : Number(distanceText);

  if (invoice.status === 'cancelled' || doc.cancelled) problems.push('This bill is cancelled. An e-way bill cannot be made for it.');
  if (!seller.gstin) problems.push("Your company's GSTIN is missing. Add it in Settings → Companies.");
  if (!isPin(fromPin)) problems.push("Type your shop's 6-digit PIN code.");
  if (!isPin(toPin)) problems.push("Type the 6-digit PIN code of the delivery address.");
  if (doc.items.length === 0) problems.push('This bill has no parts listed, so there is nothing to put on an e-way bill.');
  if (doc.items.length > 250) problems.push('An e-way bill can hold at most 250 lines. Split this bill.');
  const noHsn = doc.items.filter((item) => ![4, 6, 8].includes(hsnDigits(item.hsn).length)).map((item) => item.description);
  if (noHsn.length > 0) problems.push(`These parts need a 4, 6 or 8 digit HSN code first (Stock → Edit): ${noHsn.join(', ')}.`);
  if (!/^[A-Za-z0-9/-]{1,16}$/.test(invoice.id)) problems.push('The invoice number must be up to 16 letters, digits, "/" or "-".');
  const age = daysBetween(invoice.date, today);
  if (age > EWAY_MAX_DOCUMENT_AGE_DAYS) problems.push(`This bill is ${age} days old. An e-way bill can only be made for a bill up to ${EWAY_MAX_DOCUMENT_AGE_DAYS} days old.`);
  if (!vehicleNo && !transporterId) problems.push('Type the vehicle number, or the transporter ID if a transporter is taking the goods.');
  if (vehicleNo && !isVehicleNo(vehicleNo)) problems.push(`"${vehicleNo}" does not look like a vehicle number. Write it like CH01AB1234.`);
  if (transporterId && !/^[0-9A-Z]{15}$/.test(transporterId)) problems.push('The transporter ID is their 15-character GSTIN or TRANSIN.');
  if (!Number.isFinite(distance) || distance < 0 || distance > 4000 || !Number.isInteger(distance)) problems.push('Distance must be whole kilometres, up to 4000, or left blank.');

  const fromParts = addressParts(seller.lines, seller.state);
  const toParts = addressParts(buyer.lines, buyer.state || seller.state);
  const sellerCode = Number(seller.stateCode) || 0;
  const buyerCode = Number(buyer.stateCode) || sellerCode;
  // Ship To differs from Bill To: the site's "Bill To - Ship To" type, with the delivery address.
  const shipToDiffers = doc.consignee.lines.join('|') !== doc.buyer.lines.join('|');

  const summary: EwayResult['summary'] = {
    from: [seller.name, ...seller.lines].join(', '),
    to: [buyer.name, ...buyer.lines].join(', '),
    taxable, cgst, sgst, igst, total, interState,
    lines: doc.items.map((item, index) => ({ name: item.description, hsn: hsnDigits(item.hsn), qty: Number(item.qty) || 0, taxable: lineTaxable[index] ?? 0 })),
  };

  if (problems.length > 0) return { file: null, problems, needed, summary };

  const itemList: EwayItem[] = doc.items.map((item, index) => ({
    itemNo: index + 1,
    productName: siteText(item.description, 100) || 'Spare part',
    productDesc: siteText(item.partNumber ? `${item.description} ${item.partNumber}` : item.description, 100) || 'Spare part',
    hsnCode: Number(hsnDigits(item.hsn)),
    quantity: Number(item.qty) || 0,
    qtyUnit: 'PCS',
    taxableAmount: lineTaxable[index] ?? 0,
    sgstRate: interState ? 0 : round2(rate / 2),
    cgstRate: interState ? 0 : round2(rate / 2),
    igstRate: interState ? rate : 0,
    cessRate: 0,
    cessNonAdvol: 0,
  }));
  // The HSN code carrying the most value heads the e-way bill.
  const main = itemList.reduce((best, item) => (item.taxableAmount > best.taxableAmount ? item : best), itemList[0]);

  const bill: EwayBill = {
    userGstin: seller.gstin,
    supplyType: 'O',
    subSupplyType: 1,
    subSupplyDesc: '',
    docType: 'INV',
    docNo: invoice.id,
    docDate: siteDate(invoice.date),
    transType: shipToDiffers ? 2 : 1,
    fromGstin: seller.gstin,
    fromTrdName: siteText(seller.name, 100),
    fromAddr1: fromParts.addr1,
    fromAddr2: fromParts.addr2,
    fromPlace: fromParts.place,
    fromPincode: Number(fromPin),
    fromStateCode: sellerCode,
    actualFromStateCode: sellerCode,
    toGstin: doc.buyer.gstin || 'URP',
    toTrdName: siteText(doc.buyer.name, 100),
    toAddr1: toParts.addr1,
    toAddr2: toParts.addr2,
    toPlace: toParts.place,
    toPincode: Number(toPin),
    toStateCode: buyerCode,
    actualToStateCode: buyerCode,
    totalValue: taxable,
    cgstValue: cgst,
    sgstValue: sgst,
    igstValue: igst,
    cessValue: 0,
    TotNonAdvolVal: 0,
    OthValue: roundOff,
    totInvValue: total,
    transMode: 1,
    transDistance: distance,
    transporterName: siteText(options.transporterName, 100),
    transporterId,
    transDocNo: '',
    transDocDate: '',
    vehicleNo,
    vehicleType: 'R',
    mainHsnCode: main.hsnCode,
    itemList,
  };
  return { file: { version: EWAY_FILE_VERSION, billLists: [bill] }, problems, needed, summary };
}

/** The download's file name: the invoice number, with "/" (not allowed in file names) as "_". */
export function ewayFileName(invoiceId: string): string {
  return `EWB_${String(invoiceId).replace(/[^A-Za-z0-9-]/g, '_')}.json`;
}
