import { after } from 'next/server';
import { findPurchaseByFileHash } from '@/lib/db';
import { checkCompanyAccess } from '@/lib/auth/dal';
import { recordAudit } from '@/lib/audit-log';
import { isBillMimeType, isFileHash, keepBill } from '@/lib/purchase-bills';
import { generateJson } from '@/lib/ai/generate';
import { aiScanErrorResponse } from '@/lib/ai/scan-error';
import { cleanScanPages, pagesNote } from '@/lib/scan-pages';

export const dynamic = 'force-dynamic';
// Reading a document is the slowest AI call in the app — the layer allows a provider 45s for an
// attachment before failing over. Without this the platform's own default could cut the function
// off first, turning a slow-but-working scan into an unexplained failure.
export const maxDuration = 60;

const NULLABLE_STRING = { anyOf: [{ type: 'string' }, { type: 'null' }] };
const NULLABLE_NUMBER = { anyOf: [{ type: 'number' }, { type: 'null' }] };

const SCAN_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    supplier_name: { ...NULLABLE_STRING, description: 'The supplier/vendor company name as printed on the document. Null if not legible.' },
    supplier_gstin: { ...NULLABLE_STRING, description: 'The supplier/vendor’s own GSTIN (15-character GST registration number, e.g. 04AAUPG7442A1ZT) as printed on the document — not the buyer’s GSTIN. Null if not present or not legible.' },
    // The owner asked for these (December 2026): they fill in the supplier's details.
    supplier_phone: { ...NULLABLE_STRING, description: 'The supplier/vendor’s own phone or mobile number as printed in their letterhead or footer (Ph, Mob, Tel, Contact). The first one if several are printed. Not the buyer’s number. Null if none is printed.' },
    supplier_email: { ...NULLABLE_STRING, description: 'The supplier/vendor’s own email address as printed on the document. Not the buyer’s. Null if none is printed.' },
    buyer_name: { ...NULLABLE_STRING, description: 'Buyer as printed in Bill To. Null if absent.' },
    printed_gst: { anyOf: [{ type:'number' }, { type:'null' }], description: 'Total tax amount printed on the bill in rupees. Add the listed tax components once. Null if absent.' },
    po_date: { ...NULLABLE_STRING, description: 'Invoice or order date in YYYY-MM-DD format. Null if not present.' },
    // The supplier's own number for this bill. Without it, the same bill re-typed or photographed
    // again is unrecognisable as a duplicate — the file hash only catches the identical file.
    supplier_invoice_no: { ...NULLABLE_STRING, description: 'The supplier’s own number for this document, exactly as printed — usually labelled Invoice No, Bill No, Challan No or Doc No. Not our own purchase order number, and not the GSTIN. Null if the document carries no such number.' },
    expected_delivery: { ...NULLABLE_STRING, description: 'Expected delivery date in YYYY-MM-DD format, if stated. Null otherwise.' },
    // GST, so a purchase is recorded at what the bill actually asks for (the owner, December 2026:
    // "it does not add the GST in the price of the items"). See lib/purchase-gst.ts.
    bill_gst_percent: { ...NULLABLE_NUMBER, description: 'The total GST rate charged on the whole bill as a percent, when one rate applies to every item: CGST + SGST added together (9% + 9% = 18), or the IGST rate. Null if the bill shows no GST, or different rates for different items.' },
    prices_include_gst: { anyOf: [{ type: 'boolean' }, { type: 'null' }], description: 'false when GST is added on top of the item amounts (the bill shows a taxable value, then CGST/SGST or IGST added below it). true when the item rates printed already include GST (the bill says rates are inclusive of tax, and no GST is added on top). Null if it cannot be told.' },
    bill_total: { ...NULLABLE_NUMBER, description: 'The grand total payable printed on the bill, after GST and any round-off, as a plain number. Null if not legible.' },
    // Discounts and charges change what each part really cost (the owner, December 2026: "it does
    // not read the bill discount, and the final amount was completely different").
    bill_discount: { ...NULLABLE_NUMBER, description: 'A discount taken off the whole bill, in rupees, before GST: Cash Discount, Trade Discount, Special Discount, Less, Disc. If it is printed as a percent of the bill, work out the rupee amount. Do not repeat the discounts already shown on the item lines. Null if there is none.' },
    other_charges: { ...NULLABLE_NUMBER, description: 'Freight, cartage, transport, packing, forwarding or other charges added to the bill before GST, in rupees, added together. Not GST, not round-off. Null if there are none.' },
    items: {
      type: 'array',
      description: 'Only the actual line items being ordered/billed. Never include letterhead text, terms and conditions, bank details, or signatures.',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          description: { type: 'string', description: 'The item description as printed, without the part/OEM number when those appear in their own columns.' },
          quantity: { type: 'number' },
          unit_price: { type: 'number', description: 'The rate for one unit exactly as printed in the item’s rate column (usually before GST). Not the line amount.' },
          gst_percent: { ...NULLABLE_NUMBER, description: 'This line’s own total GST rate as a percent, when the bill prints one per line (CGST + SGST added together, or IGST), e.g. 18. Null if the line shows no rate of its own.' },
          discount_percent: { ...NULLABLE_NUMBER, description: 'This line’s own discount as a percent, from its Disc %, Dis%, Less % or Discount column (e.g. 10). If the line shows a discount in rupees instead, give it as a percent of quantity × rate. Null if the line has no discount.' },
          line_amount: { ...NULLABLE_NUMBER, description: 'This line’s amount as printed in its Amount / Taxable Value column (after its own discount, before GST). Null if not printed.' },
          // These identify the part far more reliably than its description does: two suppliers
          // will write the same physical part under different names, but the number stays put.
          part_number: { ...NULLABLE_STRING, description: 'The supplier’s part/catalogue/item code for this line, as printed — often in its own column headed Part No, Item Code, Cat No, or printed alongside the description. Null if the document does not show one for this line.' },
          oem_number: { ...NULLABLE_STRING, description: 'The OEM / original-equipment number for this line, if the document prints one separately from the supplier’s own part number. Null otherwise.' },
          brand: { ...NULLABLE_STRING, description: 'The manufacturer or brand named on this specific line (e.g. Bosch, Tata, JCB). Null if the line does not name one — never infer it from the supplier’s own company name.' },
          // The owner asked for every scanned item's HSN code (December 2026). Many GST bills print
          // it only in the HSN-wise tax summary at the foot; with one code on the whole bill, that
          // code is every line's.
          hsn_code: { ...NULLABLE_STRING, description: 'The HSN/SAC code for this line, digits only (e.g. 84314990). Read it from the line’s own HSN/SAC column. If the lines carry none but the bill’s HSN/SAC-wise tax summary shows exactly one HSN code for the whole bill, use that code for every line. Null if it cannot be told which code belongs to this line.' },
        },
        required: ['description', 'quantity', 'unit_price', 'gst_percent', 'discount_percent', 'line_amount', 'part_number', 'oem_number', 'brand', 'hsn_code'],
      },
    },
  },
  required: ['supplier_name', 'supplier_gstin', 'supplier_phone', 'supplier_email', 'supplier_invoice_no', 'buyer_name', 'printed_gst', 'po_date', 'expected_delivery', 'bill_gst_percent', 'prices_include_gst', 'bill_total', 'bill_discount', 'other_charges', 'items'],
};

const SYSTEM_PROMPT =
  'You are extracting structured purchase order / supplier invoice data from a scanned document or photo for an auto spare ' +
  'parts trading ERP. Extract ONLY what is clearly legible and relevant: the supplier name, the supplier’s own GSTIN (not ' +
  'the buyer’s), the supplier’s own phone number and email from their letterhead or footer (not the buyer’s), the order/invoice date, the expected delivery date if stated, and the line items actually being ordered ' +
  'or billed (description, quantity, unit price as printed in the rate column). Also read the GST: the rate charged (CGST + SGST added together, or IGST), whether the item rates ' +
  'already include GST or GST is added on top of them, every discount (each line’s Disc %, and any discount on the whole bill), freight or other charges, and the grand total payable. For every line item also capture the part/item code, OEM number, brand and ' +
  'HSN code when the document actually prints them (HSN codes are also often in an HSN/SAC-wise tax summary near the totals) — these are what let the ERP recognise a part it already stocks even when ' +
  'this supplier names it differently, so read the line’s own columns carefully. Never guess one: a wrong part number is far ' +
  'worse than a null. Apart from the supplier’s name, GSTIN, phone and email, do not extract or fabricate letterhead boilerplate, terms and conditions, ' +
  'bank/payment details, signatures, stamps, or any text unrelated to the order. If a field is not clearly present or ' +
  'legible, return null for it rather than guessing. Never invent a number or item that is not actually visible in the document.';

export async function POST(request: Request) {
  // Kept in scope for the catch block, which gives PDFs their own advice — they are the one
  // file type with no backup provider to fall back to.
  let mimeType = '';
  // What the AI was given: the page pictures when a PDF came with them, else the file itself.
  let readAs = '';

  try {
    const body = await request.json();
    const { base64, fileHash, companyId } = body;
    mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
    if (!base64 || !mimeType) {
      return Response.json({ error: 'Missing file data.' }, { status: 400 });
    }

    // Checked before spending an AI call: the exact same file already recorded as a purchase
    // can't be scanned again either, not just re-recorded — cheaper and faster to reject here.
    if (fileHash && companyId) {
      const existingPoId = await findPurchaseByFileHash(companyId, fileHash);
      if (existingPoId) {
        return Response.json(
          { error: `This exact invoice file has already been recorded as purchase ${existingPoId} — it cannot be scanned or recorded again.` },
          { status: 409 }
        );
      }
    }

    // A PDF comes with pictures of its pages, drawn in the browser (lib/scan-pages.ts): the AI
    // reads those, so Groq and GLM can take a PDF bill when Google is busy, as they do a photo.
    // The PDF itself is still what is kept as the bill below. Without pictures (a PDF that could
    // not be drawn), only Google reads it, and its failure gets the message in lib/ai/scan-error.
    const pages = cleanScanPages(body.pages);
    readAs = pages.length ? pages[0].mimeType : mimeType;
    const { data } = await generateJson({
      system: SYSTEM_PROMPT,
      prompt: `Extract the purchase order / supplier invoice details from this document.${pagesNote(pages.length)}`,
      schema: SCAN_JSON_SCHEMA,
      schemaName: 'purchase_document',
      attachments: pages.length ? pages : [{ base64, mimeType }],
    });

    // The bill itself is kept, so it can be opened from the purchase later on any device and go
    // to Google Drive. Done after the answer: reading the bill is already the slow part. A scan
    // that never becomes a purchase is cleared a week later (lib/purchase-bills.ts).
    if (typeof companyId === 'string' && companyId && isFileHash(fileHash) && isBillMimeType(mimeType)) {
      const access = await checkCompanyAccess(companyId);
      if (access.ok) {
        const fileName = typeof body.fileName === 'string' ? body.fileName : '';
        const lines = Array.isArray((data as { items?: unknown[] })?.items) ? (data as { items: unknown[] }).items.length : 0;
        after(async () => {
          try {
            await keepBill({ companyId, fileHash, bytes: new Uint8Array(Buffer.from(base64, 'base64')), mimeType, fileName, by: access.user.email });
          } catch (error) {
            console.error('Keeping a scanned supplier bill failed:', error);
          }
          await recordAudit({
            companyId, action: 'bill.scan', entity: 'purchase_bills', entityId: null,
            summary: `Read a supplier bill with AI${fileName ? ` ("${fileName}")` : ''}: ${lines} line${lines === 1 ? '' : 's'} found`,
          });
        });
      }
    }

    return Response.json(data);
  } catch (error) {
    console.error('purchases/import-scan failed:', error);
    return aiScanErrorResponse(error, readAs || mimeType, 'Unknown error scanning document.');
  }
}
