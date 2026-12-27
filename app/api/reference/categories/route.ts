import { checkCompanyAccess } from '@/lib/auth/dal';
import { activeReferenceList, dbErrorMessage, refreshReferenceCategories } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Refresh the active company's existing reference categories in bounded, retryable batches. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const companyId = typeof body?.companyId === 'string' ? body.companyId : '';
  if (!companyId) return Response.json({ error: 'companyId is required.' }, { status: 400 });
  const access = await checkCompanyAccess(companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
  const afterId = body?.afterId ?? 0;
  if (!Number.isSafeInteger(afterId) || afterId < 0) {
    return Response.json({ error: 'Invalid category refresh cursor.' }, { status: 400 });
  }
  try {
    const list = await activeReferenceList(companyId);
    if (!list || list.id !== body?.listId) {
      return Response.json({ error: 'The active price list changed. Refresh the page and try again.' }, { status: 409 });
    }
    return Response.json(await refreshReferenceCategories(companyId, list.id, afterId));
  } catch (error) {
    console.error('POST /api/reference/categories failed:', error);
    return Response.json({ error: dbErrorMessage(error, 'Categories could not be refreshed. You can safely try again.') }, { status: 500 });
  }
}
