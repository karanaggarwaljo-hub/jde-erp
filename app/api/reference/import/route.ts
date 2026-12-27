import { checkCompanyAccess } from '@/lib/auth/dal';
import { allLocalNames, createReferenceList, dbErrorMessage, finishReferenceList, insertReferenceParts, loadingReferenceList } from '@/lib/db';
import { recordAudit } from '@/lib/audit-log';
import { IMPORT_CHUNK, brandFromFileName, cleanBrand, cleanReferenceInput, partKey, toReferenceRecord, type ReferenceInput } from '@/lib/reference-parts';

export const dynamic = 'force-dynamic';
// Each step handles up to 4,000 lines, and finishing deletes the old list (~87,700 rows): room for both.
export const maxDuration = 60;

/**
 * Loading a price list into Parts Lookup, in three steps so a list of ~87,700 lines fits in requests
 * of a usable size: "start" makes an empty list, "rows" adds lines to it, "finish" swaps it in for the
 * old one. Until "finish" the old list stays in use, so a failed upload changes nothing.
 * Nothing here touches Stock: the list is a reference only.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const companyId = typeof body?.companyId === 'string' ? body.companyId : '';
  if (!companyId) return Response.json({ error: 'companyId is required.' }, { status: 400 });
  const access = await checkCompanyAccess(companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });

  try {
    if (body.action === 'start') {
      const name = String(body.name ?? '').trim().slice(0, 200);
      if (!name) return Response.json({ error: 'The price list needs a name.' }, { status: 400 });
      const fileName = String(body.fileName ?? '').slice(0, 300);
      // Whose price list it is: as sent, else read from the file's name, else JCB (lib/reference-parts.ts).
      const brand = cleanBrand(body.brand) || brandFromFileName(fileName);
      const listId = await createReferenceList(companyId, name, fileName, access.user.email, brand);
      return Response.json({ listId }, { status: 201 });
    }

    const listId = typeof body.listId === 'string' ? body.listId : '';
    const list = listId ? await loadingReferenceList(companyId, listId) : null;
    if (!list) return Response.json({ error: 'That upload has already finished or was not started. Upload the file again.' }, { status: 409 });

    if (body.action === 'rows') {
      if (!Array.isArray(body.rows) || body.rows.length > IMPORT_CHUNK) {
        return Response.json({ error: `Send up to ${IMPORT_CHUNK} lines at a time.` }, { status: 400 });
      }
      const inputs = (body.rows as unknown[]).map(cleanReferenceInput).filter((row): row is ReferenceInput => row !== null);
      // The shop's local names for a part number stay with it when a new list comes in.
      const localNames = await allLocalNames(companyId);
      await insertReferenceParts(companyId, listId, inputs.map((input) => toReferenceRecord(input, localNames.get(partKey(input.part_number)))));
      return Response.json({ added: inputs.length });
    }

    if (body.action === 'finish') {
      const count = await finishReferenceList(companyId, listId);
      await recordAudit({
        companyId, action: 'reference.upload', entity: 'reference_lists', entityId: listId,
        summary: `Loaded the price list "${list.name}" into Parts Lookup: ${count.toLocaleString('en-IN')} parts`,
        details: { parts: count },
      });
      return Response.json({ listId, count });
    }

    return Response.json({ error: 'Unknown step.' }, { status: 400 });
  } catch (error) {
    console.error('POST /api/reference/import failed:', error);
    return Response.json({ error: dbErrorMessage(error, 'The price list could not be loaded. Try again.') }, { status: 500 });
  }
}
