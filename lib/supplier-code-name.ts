/**
 * A readable name for a part a supplier's bill prints only as a code.
 *
 * KRISHNA HYDRAULICS' bills (December 2026) list NOK seal kits only by codes such as
 * `JCB-3DX-2021-22-STAB-400/03292-045-065-PR`: machine (3DX), model years (2021-22), which ram
 * (STAB = stabilizer), the JCB number of the kit it replaces (400/03292), sizes, and PR. Scanned, a
 * new part was made with that code as both its part number and its name, and the owner asked what it
 * was. The code says what the part is, and the JCB price list in Parts Lookup says what the JCB number
 * is ("Spare Seal Kit"), so the new part is named the way the owner names the others, "Stabilizer Seal
 * Kit (3DX 2021-22)", gets the JCB number as its part number, and keeps the supplier's code as one of
 * its other numbers, so the next bill with that code finds it.
 *
 * Only a code with a JCB number the price list knows is renamed: without that, what the part is would
 * be a guess, and the code is kept as it was.
 */

import { partKey } from '@/lib/reference-parts';

/** Which ram or place a code's word stands for, as the owner's own parts call it. */
const PLACES: ReadonlyArray<[RegExp, string]> = [
  [/^STAB/, 'Stabilizer'],
  [/^(BKT|BUCKET)$/, 'Bucket'],
  [/^BOOM$/, 'Boom'],
  [/^(DIPPER|DIP|ARM)$/, 'Dipper'],
  [/^(LIFT|LOADER)$/, 'Loader Lift'],
  [/^(SLEW|SWING)$/, 'Slew'],
  [/^(TILT|SHOVEL)$/, 'Loader Tilt'],
  [/^(STEER|STEERING)$/, 'Steering'],
];

/** A bill's item text that is only a code: one run of letters, digits, dashes and slashes, with
 *  digits and at least one dash or slash, such as `JCB-3DX-EXTRA-LIFT-336/F1985-PR`. */
export function looksLikeCodeOnly(text: unknown): boolean {
  const value = String(text ?? '').trim();
  return value.length >= 10 && !/\s/.test(value) && /\d/.test(value) && /[-/]/.test(value) && /^[A-Za-z0-9/\-_.]+$/.test(value);
}

/** The JCB part number inside a code, written the JCB way ("400/03292", "336/F1480"), or null.
 *  JCB numbers are three digits, then a slash (often left out in codes), then five digits or a
 *  letter or two and digits. */
export function jcbNumberIn(code: unknown): string | null {
  const match = /(?<![0-9A-Z])(\d{3})\/?([A-Z]{1,2}\d{3,5}|\d{5})(?![0-9A-Z])/.exec(String(code ?? '').toUpperCase());
  return match ? `${match[1]}/${match[2]}` : null;
}

export type ReferenceDescription = { part_number: string; description: string };

export type NamedFromCode = {
  /** The JCB number, for the part's own part number. */
  partNumber: string;
  name: string;
  /** What the part fits, for its Fits box ("JCB 3DX 2021-22"). */
  fits: string;
  /** True for a seal kit, which belongs in the Seals category. */
  sealKit: boolean;
};

const titleCase = (text: string) => text.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

/** The name, JCB number and fit for a code-only bill item, or null when the code cannot be read with
 *  confidence (no JCB number in it, or the price list does not have that number). */
export function nameFromSupplierCode(code: string, reference: ReferenceDescription | null | undefined): NamedFromCode | null {
  if (!looksLikeCodeOnly(code)) return null;
  const jcb = jcbNumberIn(code);
  if (!jcb || !reference || partKey(reference.part_number) !== partKey(jcb)) return null;
  const description = String(reference.description ?? '').replace(/\s+/g, ' ').trim();
  if (!description) return null;

  const words = code.toUpperCase().split(/[-_\s]+/).filter(Boolean);
  const place = words.map((word) => PLACES.find(([pattern]) => pattern.test(word))?.[1]).find(Boolean) ?? '';
  const machine = words.find((word) => /^\d[A-Z]{1,2}X?$/.test(word) && /[A-Z]/.test(word)) ?? '';
  const xtra = words.some((word) => word === 'EXTRA' || word === 'XTRA');
  const yearAt = words.findIndex((word) => /^(19|20)\d{2}$/.test(word));
  const years = yearAt >= 0
    ? (/^\d{2}$/.test(words[yearAt + 1] ?? '') ? `${words[yearAt]}-${words[yearAt + 1]}` : words[yearAt])
    : '';

  const sealKit = /seal\s*kit|kit\s*seal/i.test(description);
  const base = sealKit ? `${place ? `${place} ` : ''}Seal Kit` : `${place ? `${place} ` : ''}${titleCase(description)}`;
  const model = [machine, xtra ? 'Xtra' : '', years].filter(Boolean).join(' ');
  return {
    partNumber: jcb,
    name: model ? `${base} (${model})` : base,
    fits: machine ? `JCB ${model}` : '',
    sealKit,
  };
}

/** The price-list line for a JCB number, from Parts Lookup, or null. Browser only. */
export async function referenceFor(companyId: string, jcbNumber: string): Promise<ReferenceDescription | null> {
  if (!companyId || !jcbNumber) return null;
  try {
    const params = new URLSearchParams({ companyId, q: jcbNumber });
    const response = await fetch(`/api/reference?${params}`);
    if (!response.ok) return null;
    const data = (await response.json()) as { rows?: ReferenceDescription[] };
    return (data.rows ?? []).find((row) => partKey(row.part_number) === partKey(jcbNumber)) ?? null;
  } catch {
    return null;
  }
}
