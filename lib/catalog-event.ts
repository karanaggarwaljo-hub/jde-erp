/**
 * What the public catalogue may note about a visitor's search or view (app/api/catalog-event). Anyone
 * on the internet can send one, so it is held to a small size, known fields and a number per hour:
 * otherwise a stranger could fill the ERP's database. Pure.
 */

/** A real event is about a hundred bytes. */
export const CATALOG_EVENT_MAX_BODY = 2000;
export const CATALOG_EVENTS_PER_HOUR = 1000;
const QUERY_MAX = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CatalogEvent = { eventType: 'search' | 'view'; catalogProductId?: string; query?: string; zeroResults?: boolean };

/** The event with only what is kept, or null when it is not one. */
export function catalogEventFromBody(text: string): CatalogEvent | null {
  if (text.length > CATALOG_EVENT_MAX_BODY) return null;
  let body: unknown;
  try { body = JSON.parse(text); } catch { return null; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { eventType, catalogProductId, query, zeroResults } = body as Record<string, unknown>;
  if (eventType !== 'search' && eventType !== 'view') return null;
  const words = typeof query === 'string' ? query.replace(/\s+/g, ' ').trim().slice(0, QUERY_MAX) : '';
  return {
    eventType,
    ...(typeof catalogProductId === 'string' && UUID.test(catalogProductId) ? { catalogProductId } : {}),
    ...(words ? { query: words } : {}),
    ...(typeof zeroResults === 'boolean' ? { zeroResults } : {}),
  };
}
