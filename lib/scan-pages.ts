/**
 * A PDF sent to the AI as pictures of its pages, so every AI service that reads photos can read it.
 *
 * Only Google's AI reads a PDF itself. When it is busy, a PDF bill could not be scanned at all while
 * a photo of the same bill could (the owner hit this on 17 December 2026: Google did not answer in
 * time and nothing else could take the file). So the browser now draws each page of a PDF as a
 * picture (lib/pdf-pages.ts) and sends those pictures with it: the AI reads the pictures, which
 * Groq and GLM read as well as Google does, and the PDF itself is still what is kept as the bill.
 *
 * The rules shared by the browser and the scan routes live here: how many pages, how much may be
 * sent, and checking what arrives.
 */

/** Pages read from one PDF. A supplier bill is one or two pages. Three is the most Groq's picture
 *  model (Qwen 3.8) takes in one request, and Groq is the quickest backup when Google is busy. */
export const MAX_SCAN_PAGES = 3;

/** What one request may carry, in base64 characters: the platform refuses a body over about 4.5MB,
 *  so the PDF and its pictures together stay under this. */
export const SCAN_BODY_BUDGET = 4_000_000;

export type PageImage = { base64: string; mimeType: 'image/jpeg' | 'image/png' };

/** How many of these pictures (their sizes in base64 characters, in page order) fit in the budget
 *  left beside the PDF: the leading pages, as many as fit. */
export function pagesThatFit(sizes: readonly number[], budget: number): number {
  let used = 0;
  let count = 0;
  for (const size of sizes.slice(0, MAX_SCAN_PAGES)) {
    if (used + size > budget) break;
    used += size;
    count += 1;
  }
  return count;
}

/** The page pictures a scan request carries, checked: anything that is not a JPEG or PNG picture
 *  is dropped, at most MAX_SCAN_PAGES are kept, and none when they are too large together. */
export function cleanScanPages(value: unknown): PageImage[] {
  if (!Array.isArray(value)) return [];
  const pages: PageImage[] = [];
  for (const item of value.slice(0, MAX_SCAN_PAGES)) {
    if (!item || typeof item !== 'object') continue;
    const { base64, mimeType } = item as { base64?: unknown; mimeType?: unknown };
    if (typeof base64 !== 'string' || !base64 || !/^[A-Za-z0-9+/=]+$/.test(base64.slice(0, 200))) continue;
    if (mimeType !== 'image/jpeg' && mimeType !== 'image/png') continue;
    pages.push({ base64, mimeType });
  }
  const total = pages.reduce((sum, page) => sum + page.base64.length, 0);
  return total > SCAN_BODY_BUDGET ? [] : pages;
}

/** What to add to the AI's instruction when a document comes as several page pictures. */
export function pagesNote(count: number): string {
  return count > 1 ? ` The document is sent as ${count} pictures, one per page, in order: read them together as one document.` : '';
}
