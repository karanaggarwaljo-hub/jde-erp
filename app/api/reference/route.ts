import { checkCompanyAccess } from '@/lib/auth/dal';
import { activeReferenceList, dbErrorMessage, localNamesFor, referencePartsByKey, searchReferenceParts } from '@/lib/db';
import { LOOKUP_PAGE_SIZE, partKey, searchWords, withoutBrandWords } from '@/lib/reference-parts';
import { MACHINES, PART_TYPES } from '@/lib/part-types';

export const dynamic = 'force-dynamic';

/**
 * Parts Lookup search: the company's price list (a reference only, never stock), by part number,
 * words or the shop's own local names, with filters for part type, machine and 3DX fit. A part number
 * typed exactly is put first.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const companyId = params.get('companyId') ?? '';
  if (!companyId) return Response.json({ error: 'companyId is required.' }, { status: 400 });
  const access = await checkCompanyAccess(companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });

  try {
    const list = await activeReferenceList(companyId);
    if (!list) return Response.json({ list: null, rows: [], total: 0, page: 1, pageSize: LOOKUP_PAGE_SIZE });

    // "jcb boom seal" in a JCB list: every part is JCB's, so the brand word narrows nothing.
    const words = withoutBrandWords(searchWords(params.get('q')), list.brand);
    const partType = PART_TYPES.includes(params.get('type') ?? '') ? params.get('type')! : undefined;
    const machine = MACHINES.includes(params.get('machine') ?? '') ? params.get('machine')! : undefined;
    const fits = ['Yes', 'Check (older 3D)'].includes(params.get('fits') ?? '') ? params.get('fits')! : undefined;
    const page = Math.max(1, Math.min(10_000, Math.floor(Number(params.get('page')) || 1)));

    const { rows, total } = await searchReferenceParts(list.id, { words, partType, machine, fits, offset: (page - 1) * LOOKUP_PAGE_SIZE, limit: LOOKUP_PAGE_SIZE });
    // A part number typed exactly goes to the top of the first page, however the list sorts it.
    let shown = rows;
    const typed = words.length === 1 ? partKey(words[0]) : '';
    if (page === 1 && words.length === 1 && typed.length >= 4) {
      const exact = (await referencePartsByKey(list.id, typed)).filter((part) =>
        (!partType || part.part_type === partType) && (!machine || part.machine.startsWith(machine)) && (!fits || part.fits_3dx === fits));
      const exactNumbers = new Set(exact.map((part) => part.part_number));
      shown = [...exact, ...rows.filter((part) => !exactNumbers.has(part.part_number))];
    }
    // The shop's own names for each part shown (scripts/part-local-names.sql).
    const names = await localNamesFor(companyId, shown.map((part) => partKey(part.part_number)));
    const withNames = shown.map((part) => ({ ...part, local_names: names.get(partKey(part.part_number)) ?? [] }));
    return Response.json({ list, rows: withNames, total, page, pageSize: LOOKUP_PAGE_SIZE });
  } catch (error) {
    console.error('GET /api/reference failed:', error);
    return Response.json({ error: dbErrorMessage(error, 'The price list could not be searched.') }, { status: 500 });
  }
}
