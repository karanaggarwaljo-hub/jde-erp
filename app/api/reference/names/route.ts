import { checkCompanyAccess } from '@/lib/auth/dal';
import { addLocalName, dbErrorMessage, localNamesFor, refreshReferenceSearchKeys, removeLocalName } from '@/lib/db';
import { recordAudit } from '@/lib/audit-log';
import { MAX_LOCAL_NAMES, cleanLocalName, partKey, wordKey } from '@/lib/reference-parts';

export const dynamic = 'force-dynamic';

type NameRequest = { companyId: string; partNumber: string; key: string; name: string | null };

async function readRequest(request: Request): Promise<NameRequest | { error: string; status: number }> {
  const body = await request.json().catch(() => null);
  const companyId = typeof body?.companyId === 'string' ? body.companyId : '';
  if (!companyId) return { error: 'companyId is required.', status: 400 };
  const partNumber = String(body?.partNumber ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const key = partKey(partNumber);
  if (!key) return { error: 'Which part? The part number is missing.', status: 400 };
  return { companyId, partNumber, key, name: cleanLocalName(body?.name) };
}

/**
 * The shop's own (local) names for a part in Parts Lookup: "kamani", "bucket wala pin". The owner
 * (December 2026): "in the parts lookup add the option of different name as the items in the local
 * slangs are called differently". A name is kept by part number, so it stays when a new price list is
 * uploaded, and the Lookup search finds the part by it. POST adds a name, DELETE takes one off; both
 * answer with the part's names as they now are.
 */
export async function POST(request: Request) {
  const input = await readRequest(request);
  if ('error' in input) return Response.json({ error: input.error }, { status: input.status });
  const access = await checkCompanyAccess(input.companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
  if (!input.name) return Response.json({ error: 'Type the name the part is called by.' }, { status: 400 });

  try {
    const before = (await localNamesFor(input.companyId, [input.key])).get(input.key) ?? [];
    const nameKey = wordKey(input.name);
    if (before.some((name) => wordKey(name) === nameKey)) {
      return Response.json({ names: before, added: false });
    }
    if (before.length >= MAX_LOCAL_NAMES) {
      return Response.json({ error: `A part can have up to ${MAX_LOCAL_NAMES} local names. Remove one first.` }, { status: 400 });
    }
    const added = await addLocalName(input.companyId, { partKey: input.key, partNumber: input.partNumber, name: input.name, nameKey, addedBy: access.user.email });
    const names = (await localNamesFor(input.companyId, [input.key])).get(input.key) ?? [];
    await refreshReferenceSearchKeys(input.companyId, input.key, names);
    if (added) {
      await recordAudit({
        companyId: input.companyId, action: 'reference.local_name', entity: 'part_local_names', entityId: input.key,
        summary: `Parts Lookup: ${input.partNumber} is also called "${input.name}"`,
        details: { part_number: input.partNumber, added: input.name },
      });
    }
    return Response.json({ names, added });
  } catch (error) {
    console.error('POST /api/reference/names failed:', error);
    return Response.json({ error: dbErrorMessage(error, 'The name could not be saved. Try again.') }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const input = await readRequest(request);
  if ('error' in input) return Response.json({ error: input.error }, { status: input.status });
  const access = await checkCompanyAccess(input.companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
  if (!input.name) return Response.json({ error: 'Which name? It is missing.' }, { status: 400 });

  try {
    const removed = await removeLocalName(input.companyId, input.key, wordKey(input.name));
    const names = (await localNamesFor(input.companyId, [input.key])).get(input.key) ?? [];
    await refreshReferenceSearchKeys(input.companyId, input.key, names);
    if (removed) {
      await recordAudit({
        companyId: input.companyId, action: 'reference.local_name', entity: 'part_local_names', entityId: input.key,
        summary: `Parts Lookup: removed the name "${input.name}" from ${input.partNumber}`,
        details: { part_number: input.partNumber, removed: input.name },
      });
    }
    return Response.json({ names, removed });
  } catch (error) {
    console.error('DELETE /api/reference/names failed:', error);
    return Response.json({ error: dbErrorMessage(error, 'The name could not be removed. Try again.') }, { status: 500 });
  }
}
