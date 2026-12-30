import { countRecentCatalogEvents, logCatalogEvent } from '@/lib/db';
import { CATALOG_EVENTS_PER_HOUR, catalogEventFromBody } from '@/lib/catalog-event';

export const dynamic = 'force-dynamic';

/** Public, unauthenticated, fire-and-forget analytics beacon (catalog search/view events) from
 *  the client's perspective — a broken or blocked write here must never be visible to a customer,
 *  so every failure is logged and swallowed rather than surfaced. Never trusts a client-supplied
 *  company_id; logCatalogEvent resolves it server-side via the storefront-company flag. What is kept,
 *  and how many an hour, is in lib/catalog-event.ts. */
export async function POST(request: Request) {
  try {
    const event = catalogEventFromBody(await request.text());
    if (event && await countRecentCatalogEvents() < CATALOG_EVENTS_PER_HOUR) await logCatalogEvent(event);
  } catch (error) {
    console.error('catalog-event route failed:', error);
  }
  return new Response(null, { status: 204 });
}
