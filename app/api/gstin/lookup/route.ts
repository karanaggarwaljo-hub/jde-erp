import { checkCompanyAccess } from '@/lib/auth/dal';
import { recordAudit } from '@/lib/audit-log';
import { lookupGstin } from '@/lib/gstin-lookup';

export const dynamic = 'force-dynamic';

/**
 * A customer's name, address and GST status from their GST number (lib/gstin-lookup.ts), for the
 * customer form to fill itself in. The key (GSTIN_API_KEY, set in Vercel by the owner) stays here
 * on the server. Each successful lookup uses one of the owner's lookup credits, so each is written
 * to the Log Book.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const companyId = typeof body?.companyId === 'string' ? body.companyId : '';
  if (!companyId) return Response.json({ error: 'companyId is required.' }, { status: 400 });
  const access = await checkCompanyAccess(companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });

  // GSTIN_API_URL is only for a test run against a pretend service; it is not set in Vercel.
  const result = await lookupGstin(String(body?.gstin ?? ''), process.env.GSTIN_API_KEY, fetch, process.env.GSTIN_API_URL || undefined);
  if (!result.ok) {
    if (result.code === 'bad_key' || result.code === 'busy' || result.code === 'failed') {
      console.error(`[gstin] lookup failed: ${result.code}`);
    }
    return Response.json({ ok: false, code: result.code, error: result.message });
  }
  await recordAudit({
    companyId, action: 'customers.gst_lookup', entity: 'customers', entityId: result.details.gstin,
    summary: `Fetched the GST details of ${result.details.gstin}: ${result.details.legalName}`,
    details: { gstin: result.details.gstin, legal_name: result.details.legalName, status: result.details.statusText },
  });
  return Response.json(result);
}
