import { after } from 'next/server';
import { dbErrorMessage, getRow, setInvoiceDispatch } from '@/lib/db';
import { checkCompanyAccess } from '@/lib/auth/dal';
import { recordAudit } from '@/lib/audit-log';
import { keepInvoicePdf } from '@/lib/invoice-drive';
import { cleanEwayBillNo, cleanVehicleNo, formatEwayBillNo, isVehicleNo } from '@/lib/eway-bill';

export const dynamic = 'force-dynamic';

/**
 * Writes the e-way bill number the government's site gave back onto a sales invoice, so it prints
 * on the bill (lib/eway-bill.ts). A blank number takes it off. When the bill's "Dispatched through"
 * is empty, the vehicle the e-way bill was made for goes there too. Neither moves stock or money, so
 * this is a plain update; the saved PDF is redrawn because the bill now reads differently.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const companyId = typeof body?.companyId === 'string' ? body.companyId : '';
  const invoiceId = typeof body?.invoiceId === 'string' ? body.invoiceId : '';
  const typed = typeof body?.ewayBillNo === 'string' ? body.ewayBillNo.trim() : '';
  const vehicleNo = cleanVehicleNo(typeof body?.vehicleNo === 'string' ? body.vehicleNo : '');
  if (!companyId) return Response.json({ error: 'companyId is required' }, { status: 400 });
  const access = await checkCompanyAccess(companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
  if (!invoiceId) return Response.json({ error: 'invoiceId is required' }, { status: 400 });
  const ewayBillNo = cleanEwayBillNo(typed);
  if (typed && !ewayBillNo) return Response.json({ error: 'An e-way bill number is 12 digits, like 1234 5678 9012.' }, { status: 400 });

  try {
    const before = await getRow('invoices', invoiceId);
    if (!before || before.company_id !== companyId) return Response.json({ error: 'This bill was not found.' }, { status: 404 });
    // Stored as the site prints it (1234 5678 9012), so the bill shows it the same way.
    const change: Record<string, string | null> = { eway_bill_no: ewayBillNo ? formatEwayBillNo(ewayBillNo) : null };
    if (ewayBillNo && vehicleNo && isVehicleNo(vehicleNo) && !String(before.dispatched_through ?? '').trim()) {
      change.dispatched_through = `By road, ${vehicleNo}`;
    }
    await setInvoiceDispatch(companyId, invoiceId, change);
    await recordAudit({
      companyId, action: 'invoice.eway_bill', entity: 'invoices', entityId: invoiceId,
      summary: ewayBillNo ? `E-way bill ${ewayBillNo} added to ${invoiceId}` : `E-way bill number taken off ${invoiceId}`,
      details: { before: before.eway_bill_no ?? null, after: ewayBillNo || null },
    });
    after(() => keepInvoicePdf(companyId, invoiceId));
    return Response.json({ ok: true, ewayBillNo: change.eway_bill_no, dispatchedThrough: change.dispatched_through ?? null });
  } catch (error) {
    console.error('POST /api/sales/eway-bill failed:', error);
    return Response.json({ error: dbErrorMessage(error, 'The e-way bill number could not be saved.') }, { status: 500 });
  }
}
