import { countRecentCatalogLeads, dbErrorMessage, getPublishedCatalogProduct, insertCatalogLead } from '@/lib/db';
import { RFQ_MAX_BODY, checkRfqRequest, rfqLimitReached } from '@/lib/catalog-rfq';

export const dynamic = 'force-dynamic';

/** Public, unauthenticated: submits a "Request a Quote" lead from the public catalog or the company
 *  website. Never trusts a client-supplied company_id — insertCatalogLead resolves it server-side
 *  via the storefront-company flag. The request is checked by the same rules the website uses
 *  (lib/catalog-rfq.ts); the part's title and number come from the published catalogue row, never
 *  from the request; and a mobile number, or everyone together, can only send so many. */
export async function POST(request: Request) {
  const text = await request.text().catch(() => '');
  if (text.length > RFQ_MAX_BODY) return Response.json({ error: 'This request is too large.' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: 'Could not read your request. Please try again.' }, { status: 400 });
  }
  const checked = checkRfqRequest(body);
  if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });
  const input = checked.value;

  try {
    const part = await getPublishedCatalogProduct(input.catalogProductId);
    const partTitle = typeof part?.title === 'string' ? part.title.trim() : '';
    const partNumber = typeof part?.part_number === 'string' ? part.part_number.trim() : '';
    if (!partTitle) return Response.json({ error: 'This part is not in the catalogue any more. Please call or WhatsApp us.' }, { status: 404 });
    if (rfqLimitReached(await countRecentCatalogLeads(input.customerPhone))) {
      return Response.json({ error: 'We already have your recent requests. Please wait a while, or call or WhatsApp us.' }, { status: 429 });
    }
    await insertCatalogLead({ ...input, partTitle, partNumber });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error('catalog-rfq route failed:', error);
    return Response.json({ error: dbErrorMessage(error, 'Could not submit your request. Please try again.') }, { status: 400 });
  }
}
