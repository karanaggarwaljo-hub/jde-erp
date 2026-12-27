/**
 * Parts Lookup: a supplier's price list kept as a reference, never as stock.
 *
 * The owner (December 2026): "with the help of this list can you make a lookup feature in which it's
 * not added in the inventory but it's added as the reference for me, just to find the product". The
 * list (the JCB dealer price list, ~87,700 parts) is uploaded on the Parts Lookup screen, stored in
 * jde_reference_parts (scripts/reference-price-lists.sql) and searched there by part number or words.
 *
 * Only the rules live here: reading the sheet's columns, the keys a part is found by, and turning a
 * search into words. Part type, machine and 3DX fit come from lib/part-types.ts.
 */

import { fits3dx, machineFor, partType } from '@/lib/part-types';

/** One line of a price list as uploaded, before anything is worked out from it. */
export type ReferenceInput = {
  part_number: string;
  description: string;
  dealer_price: number | null;
  retail_price: number | null;
  mrp: number | null;
  hsn_code: string;
  gst_percent: number | null;
  cat1: string;
  cat2: string;
};

/** A line as stored: the upload plus what it is found by and what kind of part it is. */
export type ReferenceRecord = ReferenceInput & {
  part_key: string;
  search_key: string;
  part_type: string;
  machine: string;
  fits_3dx: string;
};

/** A line as the Lookup screen shows it, with the shop's own names for the part (local_names). */
export type ReferencePart = Omit<ReferenceRecord, 'part_key' | 'search_key'> & { local_names?: string[] };

/** Lines sent to the server per request: well under the request size limit for a list this size. */
export const IMPORT_CHUNK = 4000;
/** Results per page on the Lookup screen. */
export const LOOKUP_PAGE_SIZE = 50;

type Field = keyof ReferenceInput;

/** The headings each column goes by. The JCB list uses Material, Description, DNP, RTL, MRP, HSN, GST,
 *  Cat 1 and Cat 2; the others are what other suppliers' lists call the same thing. */
const HEADINGS: Record<Field, string[]> = {
  part_number: ['material', 'part no', 'part number', 'partno', 'part', 'item code', 'code', 'material no', 'part #'],
  description: ['description', 'material description', 'part description', 'item', 'item name', 'name'],
  dealer_price: ['dnp', 'dealer price', 'dealer net price', 'net price', 'dlp'],
  retail_price: ['rtl', 'retail', 'retail price', 'list price'],
  mrp: ['mrp', 'm.r.p', 'max retail price'],
  hsn_code: ['hsn', 'hsn code', 'hsn/sac'],
  gst_percent: ['gst', 'gst %', 'gst%', 'gst rate', 'tax %'],
  cat1: ['cat 1', 'cat1', 'category 1', 'category'],
  cat2: ['cat 2', 'cat2', 'category 2', 'model'],
};

const heading = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Which column holds what, from a heading row; null when the row has no part number and description
 *  heading, i.e. it is not the heading row. */
export function findColumns(row: readonly unknown[]): Partial<Record<Field, number>> | null {
  const names = row.map(heading);
  const columns: Partial<Record<Field, number>> = {};
  for (const field of Object.keys(HEADINGS) as Field[]) {
    const at = names.findIndex((name, index) => HEADINGS[field].includes(name) && !Object.values(columns).includes(index));
    if (at >= 0) columns[field] = at;
  }
  return columns.part_number !== undefined && columns.description !== undefined ? columns : null;
}

/** A price as a number, or null when the cell holds none. */
export function cleanAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(String(value).replace(/[₹,\s]/g, ''));
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 100) / 100 : null;
}

const text = (value: unknown, max: number) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** The lines of a sheet (rows of cells, as the spreadsheet reader gives them), from the first row
 *  that reads as a heading row. Lines with no part number are left out. */
export function readReferenceSheet(rows: readonly (readonly unknown[])[]): { inputs: ReferenceInput[]; error: string | null } {
  const headerAt = rows.slice(0, 20).findIndex((row) => findColumns(row) !== null);
  if (headerAt < 0) {
    return { inputs: [], error: 'This file has no heading row with a part number and a description (for example "Material" and "Description"). Check it is the price list.' };
  }
  const columns = findColumns(rows[headerAt])!;
  const cell = (row: readonly unknown[], field: Field) => (columns[field] === undefined ? '' : row[columns[field]!]);
  const inputs: ReferenceInput[] = [];
  for (const row of rows.slice(headerAt + 1)) {
    const partNumber = text(cell(row, 'part_number'), 80);
    if (!partNumber) continue;
    inputs.push({
      part_number: partNumber,
      description: text(cell(row, 'description'), 300),
      dealer_price: cleanAmount(cell(row, 'dealer_price')),
      retail_price: cleanAmount(cell(row, 'retail_price')),
      mrp: cleanAmount(cell(row, 'mrp')),
      hsn_code: text(cell(row, 'hsn_code'), 20),
      gst_percent: cleanAmount(cell(row, 'gst_percent')),
      cat1: text(cell(row, 'cat1'), 20),
      cat2: text(cell(row, 'cat2'), 20),
    });
  }
  return inputs.length ? { inputs, error: null } : { inputs, error: 'No parts were found under the heading row of this file.' };
}

/** A part number or text in upper case with everything but letters and digits removed, so 332/Y7055,
 *  332-y7055 and "332 Y7055" are the same, and "PIVOT PIN" is found in "PIVOTPIN". */
export function partKey(value: unknown): string {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Text reduced like partKey, but keeping letters of every script (with their vowel signs), so a
 *  local name typed in Hindi is kept whole. For English text and part numbers it is the same as
 *  partKey. */
export function wordKey(value: unknown): string {
  return String(value ?? '').toUpperCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
}

/** What a line is found by: its part number and description, then each local name of the part after
 *  a "|". A search word never contains "|", so a word cannot match across the end of one name and the
 *  start of the next. */
export function searchKeyFor(part: { part_number: string; description: string }, localNames: readonly string[] = []): string {
  return partKey(`${part.part_number} ${part.description}`) + localNames.map((name) => `|${wordKey(name)}`).join('');
}

/** A line as stored, with its keys, part type, machine and 3DX fit worked out. localNames are the
 *  shop's own names for its part number, which the search also finds it by. */
export function toReferenceRecord(input: ReferenceInput, localNames: readonly string[] = []): ReferenceRecord {
  return {
    ...input,
    part_key: partKey(input.part_number),
    search_key: searchKeyFor(input, localNames),
    part_type: partType(input.description),
    machine: machineFor(input.cat1, input.cat2),
    fits_3dx: fits3dx(input.cat1, input.cat2, input.description),
  };
}

/** A line sent by the browser, checked: anything that is not a line of a price list is dropped. */
export function cleanReferenceInput(value: unknown): ReferenceInput | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const partNumber = text(row.part_number, 80);
  if (!partNumber) return null;
  return {
    part_number: partNumber,
    description: text(row.description, 300),
    dealer_price: cleanAmount(row.dealer_price),
    retail_price: cleanAmount(row.retail_price),
    mrp: cleanAmount(row.mrp),
    hsn_code: text(row.hsn_code, 20),
    gst_percent: cleanAmount(row.gst_percent),
    cat1: text(row.cat1, 20),
    cat2: text(row.cat2, 20),
  };
}

/** A search as the words every result must contain, each reduced like the search key. At most six. */
export function searchWords(query: unknown): string[] {
  const words = String(query ?? '').split(/\s+/).map(wordKey).filter(Boolean);
  return [...new Set(words)].slice(0, 6);
}

/** Where to see photos of a part: an image search for its part number and description. The owner
 *  asked for a photo link on each part "as it will be easy for me to identify the items quickly"
 *  (December 2026). The JCB list itself has no pictures, and an image search on the exact JCB number
 *  shows the part as dealers and sellers have photographed it. Opened by the owner's click only. */
export function photoSearchUrl(part: { part_number: string; description?: string | null }, brand: string = DEFAULT_BRAND): string {
  const words = `${cleanBrand(brand) || DEFAULT_BRAND} ${part.part_number} ${String(part.description ?? '').replace(/\s+/g, ' ').trim()}`.trim();
  return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(words)}`;
}

/** The brand a price list is taken to be when nothing says otherwise: the lists uploaded so far are
 *  JCB's dealer price list. */
export const DEFAULT_BRAND = 'JCB';

/** Makers whose name in an uploaded file's name says whose price list it is. */
const KNOWN_BRANDS: ReadonlyArray<[RegExp, string]> = [
  [/\bJCB\b/i, 'JCB'],
  [/\b(CAT|CATERPILLAR)\b/i, 'CAT'],
  [/\bHYVA\b/i, 'HYVA'],
  [/\bKOMATSU\b/i, 'KOMATSU'],
  [/\bVOLVO\b/i, 'VOLVO'],
  [/\bHYUNDAI\b/i, 'HYUNDAI'],
  [/\bTATA\b/i, 'TATA'],
  [/\bCASE\b/i, 'CASE'],
  [/\bSANY\b/i, 'SANY'],
  [/\b(L\s*&\s*T|LNT)\b/i, 'L&T'],
  [/\bESCORTS\b/i, 'ESCORTS'],
  [/\bACE\b/i, 'ACE'],
  [/\bBULL\b/i, 'BULL'],
];

/** A brand as the Lookup shows it: trimmed, one space between words, in capitals, at most 40
 *  characters; '' when there is none. */
export function cleanBrand(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 40).trim();
}

/** Whose price list a file is, from its name ("CAT_Price_List_2027.xlsx" is CAT's); JCB otherwise.
 *  The owner can change it on the Lookup screen. */
export function brandFromFileName(fileName: unknown): string {
  const name = String(fileName ?? '').replace(/[_.\-]+/g, ' ');
  return KNOWN_BRANDS.find(([pattern]) => pattern.test(name))?.[1] ?? DEFAULT_BRAND;
}

/** The search words without the list's own brand: every part in a JCB list is a JCB part, and the
 *  owner types "jcb boom seal kit" out of habit, while the descriptions rarely say JCB. */
export function withoutBrandWords(words: readonly string[], brand: unknown): string[] {
  const key = wordKey(cleanBrand(brand));
  return key ? words.filter((word) => word !== key) : [...words];
}

/** Local names a part may have. */
export const MAX_LOCAL_NAMES = 10;
/** The longest local name. */
export const LOCAL_NAME_MAX = 60;

/** The shop's own name for a part, the way it is said at the counter ("kamani", "bucket wala pin"),
 *  tidied; null when it has no letter or digit in it. The owner asked for it (December 2026): "add the
 *  option of different name as the items in the local slangs are called differently". */
export function cleanLocalName(value: unknown): string | null {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, LOCAL_NAME_MAX).trim();
  return wordKey(name) ? name : null;
}

/** A list's name from its file name: "Oct_2026_Dealer_Price_List.xlsx" is "Oct 2026 Dealer Price List". */
export function listNameFromFile(fileName: string): string {
  const name = fileName.replace(/\.[a-z0-9]+$/i, '').replace(/^[0-9a-f]{8}-/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (name || 'Price list').slice(0, 200);
}
