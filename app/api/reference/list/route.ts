import { checkCompanyAccess } from '@/lib/auth/dal';
import { dbErrorMessage, setReferenceListBrand } from '@/lib/db';
import { recordAudit } from '@/lib/audit-log';
import { cleanBrand } from '@/lib/reference-parts';

export const dynamic = 'force-dynamic';

/**
 * Changes whose price list the Parts Lookup list in use is (JCB, CAT, HYVA...), shown as a tag on
 * every part in it (scripts/reference-list-brand.sql). The owner (December 2026): "in the parts lookup
 * you have to add the tag of JCB to every part".
 */
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const companyId = typeof body?.companyId === 'string' ? body.companyId : '';
  if (!companyId) return Response.json({ error: 'companyId is required.' }, { status: 400 });
  const access = await checkCompanyAccess(companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
  const brand = cleanBrand(body?.brand);
  if (!brand) return Response.json({ error: 'Type the brand of this price list, for example JCB.' }, { status: 400 });

  try {
    const list = await setReferenceListBrand(companyId, brand);
    if (!list) return Response.json({ error: 'There is no price list loaded yet.' }, { status: 404 });
    await recordAudit({
      companyId, action: 'reference.brand', entity: 'reference_lists', entityId: list.id,
      summary: `Parts Lookup: "${list.name}" is now tagged ${brand}`,
      details: { brand },
    });
    return Response.json({ list });
  } catch (error) {
    console.error('PATCH /api/reference/list failed:', error);
    return Response.json({ error: dbErrorMessage(error, 'The brand could not be saved. Try again.') }, { status: 500 });
  }
}
