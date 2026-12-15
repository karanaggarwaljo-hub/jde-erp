import { checkCompanyAccess } from '@/lib/auth/dal';
import { dbErrorMessage, getPartOverviewRows } from '@/lib/db';
import { buildPartOverview } from '@/lib/part-overview';
import { findAlternates, type AlternatePart } from '@/lib/part-alternates';
import { catalogPhotoIndex } from '@/lib/part-photos';
import { otherBrandsOf } from '@/lib/part-numbers';

export const dynamic = 'force-dynamic';

/**
 * One part, everything about it: its own details, its stock batches, what it has sold and been
 * bought for, what came back, and which other parts in this company could be used instead.
 *
 * One request rather than six, and the alternates are worked out here because they need the whole
 * catalogue — which is on the server already, and which the browser should not have to sift.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const companyId = params.get('companyId') ?? '';
  const productId = params.get('productId') ?? '';
  if (!companyId || !productId) {
    return Response.json({ error: 'companyId and productId are required.' }, { status: 400 });
  }
  const access = await checkCompanyAccess(companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });

  try {
    const rows = await getPartOverviewRows(companyId, productId);
    if (!rows.product) return Response.json({ error: 'That part is not in this company.' }, { status: 404 });

    const part = rows.product as unknown as AlternatePart;
    // The same part in other brands: its own list, so it is not repeated among the alternates.
    const otherBrands = otherBrandsOf(part, rows.products as unknown as AlternatePart[]).map((other) => ({
      id: other.id,
      part_number: String(other.part_number ?? ''),
      name: String(other.name ?? ''),
      brand: String(other.brand ?? ''),
      current_stock: Number(other.current_stock ?? 0),
      sale_price: Number(other.sale_price ?? 0),
    }));
    const brandIds = new Set(otherBrands.map((other) => other.id));
    const alternates = findAlternates(part, (rows.products as unknown as AlternatePart[]).filter((other) => !brandIds.has(other.id))).map((match) => ({
      id: match.part.id,
      part_number: String(match.part.part_number ?? ''),
      name: String(match.part.name ?? ''),
      brand: String(match.part.brand ?? ''),
      compatibility: String(match.part.compatibility ?? ''),
      current_stock: Number(match.part.current_stock ?? 0),
      sale_price: Number(match.part.sale_price ?? 0),
      why: match.why,
      detail: match.detail,
    }));

    // Shown only when the part has no photo of its own; see lib/part-photos.ts for why only published ones.
    const catalogPhoto = catalogPhotoIndex(rows.catalogRows).get(productId) ?? null;
    // What its Website Catalog listing says it fits, offered when the part itself says nothing —
    // several listings were given a fitment the part never got.
    const catalogFitment = rows.catalogRows
      .map((row) => String((row as { compatibility?: unknown }).compatibility ?? '').trim())
      .find(Boolean) ?? null;
    // Its Website Catalog listing, so the part can be opened there to change what the website shows.
    // A live one first, if a part somehow has more than one.
    const listings = rows.catalogRows as Array<{ id?: unknown; publication_status?: unknown }>;
    const listing = listings.find((row) => row.publication_status === 'published') ?? listings[0];
    const websiteListing = listing?.id ? { id: String(listing.id), live: listing.publication_status === 'published' } : null;
    return Response.json({ part: rows.product, overview: buildPartOverview(rows), alternates, otherBrands, catalogPhoto, catalogFitment, websiteListing });
  } catch (error) {
    console.error('GET /api/inventory/part failed:', error);
    return Response.json({ error: dbErrorMessage(error, 'Could not load this part.') }, { status: 500 });
  }
}
