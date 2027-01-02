import { after } from 'next/server';
import { money, recordAudit } from '@/lib/audit-log';
import { checkCompanyAccess } from '@/lib/auth/dal';
import { isCounterSale, prepareCounterSale, type CounterSaleInput } from '@/lib/counter-sale';
import { dbErrorMessage, getRow, isBusinessRuleError, renameSalesInvoice, saveCounterSale, setInvoicePlaceOfSupply } from '@/lib/db';
import { supplyTax } from '@/lib/gst-supply';
import { keepInvoicePdf } from '@/lib/invoice-drive';
import { cleanInvoiceNumber, invoiceNumberProblem } from '@/lib/invoice-number';
import { shopDay } from '@/lib/logbook';

export const dynamic = 'force-dynamic';

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * Daily Sales (lib/counter-sale.ts). `action: 'save'` records a sale with no bill given, or changes one;
 * `action: 'make-bill'` gives it a bill number, which makes it an ordinary bill. The figures are worked
 * out here from the items, never taken from the browser.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const companyId = text(body?.companyId);
  if (!companyId) return Response.json({ error: 'companyId is required.' }, { status: 400 });
  const access = await checkCompanyAccess(companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
  const saleId = text(body?.saleId) || null;
  if (saleId && !isCounterSale(saleId)) return Response.json({ error: `${saleId} has a bill, so change it in Sales.` }, { status: 400 });

  try {
    if (body?.action === 'make-bill') {
      const number = cleanInvoiceNumber(body.billNumber as string);
      if (!saleId) return Response.json({ error: 'Choose the sale.' }, { status: 400 });
      const problem = !number ? 'Type the bill number.' : isCounterSale(number) ? 'CS- numbers are for sales without a bill. Type your bill number.' : invoiceNumberProblem(number);
      if (problem) return Response.json({ error: problem }, { status: 400 });
      const billId = await renameSalesInvoice(companyId, saleId, number);
      await recordAudit({
        companyId, action: 'invoice.renumber', entity: 'invoices', entityId: billId,
        summary: `Made bill ${billId} for the sale ${saleId}`, details: { from: saleId, to: billId },
      });
      after(() => keepInvoicePdf(companyId, billId));
      return Response.json({ id: billId });
    }

    if (body?.action !== 'save') return Response.json({ error: 'Unknown action.' }, { status: 400 });
    const checked = prepareCounterSale(body.sale as CounterSaleInput ?? { date: '', lines: [] }, shopDay(new Date()));
    if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });
    const { sale } = checked;
    const before = saleId ? await getRow('invoices', saleId) : null;
    const saved = await saveCounterSale(companyId, saleId, sale);
    const id = String(saved.id);

    // The state the goods are supplied to, as a bill works it out: the customer's GSTIN, else the shop's.
    // The sale is already saved by now, so a failure here is logged and never reported as an unsaved
    // sale: a second press would record it twice.
    try {
      const [company, customer] = await Promise.all([getRow('companies', companyId), sale.customerId ? getRow('customers', sale.customerId) : null]);
      const place = supplyTax(text(company?.gstin), text(customer?.gstin), null, text(company?.state_code)).placeCode;
      await setInvoicePlaceOfSupply(companyId, id, place || null);
    } catch (error) {
      console.error(`Setting the place of supply of ${id} failed:`, error);
    }
    await recordAudit({
      companyId, action: saleId ? 'invoice.edit' : 'invoice.create', entity: 'invoices', entityId: id,
      summary: saleId
        ? `Changed the sale ${id}${before && Number(before.total) !== sale.total ? ` from ${money(Number(before.total ?? 0))} to ${money(sale.total)}` : ''}`
        : `Recorded the sale ${id} (no bill given) for ${String(saved.customer ?? '')} at ${money(sale.total)}`,
      details: { ...(before ? { before: { total: before.total, paid: before.paid, status: before.status, mode: before.mode } } : {}), after: { total: sale.total, paid: sale.paid, status: sale.status, mode: sale.mode } },
    });
    after(() => keepInvoicePdf(companyId, id));
    return Response.json(saved, { status: saleId ? 200 : 201 });
  } catch (error) {
    console.error('POST /api/sales/counter-sale failed:', error);
    if (isBusinessRuleError(error)) return Response.json({ error: dbErrorMessage(error, 'This sale was refused.') }, { status: 422 });
    return Response.json({ error: dbErrorMessage(error, 'The sale could not be saved.') }, { status: 500 });
  }
}
