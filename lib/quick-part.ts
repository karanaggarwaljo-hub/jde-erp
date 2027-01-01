/**
 * Adding a part to Stock from inside a bill, when the part being sold was never entered.
 *
 * Asked for by the owner: "when I am making the bill sometimes the item is not added in the stock,
 * so there should be an option of quick add items". Billing it as a one-off line was the only way
 * out, and that line moves no stock, has no cost, and is never found again. This adds the real
 * part — with what is on the shelf as its opening batch, so its profit and FIFO cost are right
 * from its first sale — and puts it on the bill in the same step.
 *
 * Only the rules live here, away from the DOM: what the typed search text fills in, and what has
 * to be true before the part is saved. The save itself is the same one Stock uses
 * (POST /api/inventory/parts → jde_create_product), so the part number and the opening batch are
 * decided in one database transaction exactly as when a part is added from Stock.
 */

import { cleanHsnCode } from '@/lib/hsn';
import { guessHsn, type HsnPart } from '@/lib/hsn-guess';
import { partLabel } from '@/lib/trade-history';

/** The quick-add form as typed: every box is text until it is checked. */
export type QuickPartForm = {
  name: string;
  partNumber: string;
  brand: string;
  salePrice: string;
  costPrice: string;
  /** How many are on the shelf now, counting the ones about to be sold. */
  stock: string;
  hsn: string;
  category: string;
};

/** What the save needs: the part's fields and its opening batch. */
export type QuickPartInput = {
  product: Record<string, unknown>;
  openingQty: number;
  openingCost: number;
};

/** A part already in Stock, as far as a clash check needs to know it. */
export type ExistingPart = { partNumber: string; name: string; brand: string };

export type QuickPartCheck = { ok: true; input: QuickPartInput } | { ok: false; error: string };

/** Whether one typed word is a part number rather than part of a name: it has a digit, and either a
 *  separator ("32/925694", "GN-U107") or at least four digits ("123456"). "3DX" and "KMP12" are
 *  model words, not part numbers, so they stay in the name. */
function looksLikePartNumber(word: string): boolean {
  if (!/\d/.test(word)) return false;
  if (!/^[a-z0-9][a-z0-9/.\-]*$/i.test(word)) return false;
  return /[/.\-]/.test(word) || (word.match(/\d/g)?.length ?? 0) >= 4;
}

/** What the text typed into the search box fills in, so it is not typed twice. A leading part
 *  number goes in the part number box and the rest is the name; anything else is all name. */
export function quickPartFromTyped(typed: string): Pick<QuickPartForm, 'partNumber' | 'name'> {
  const words = String(typed ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { partNumber: '', name: '' };
  if (looksLikePartNumber(words[0])) {
    return { partNumber: words[0].toUpperCase(), name: words.slice(1).join(' ') };
  }
  return { partNumber: '', name: words.join(' ') };
}

/** A blank form, with the typed search text already placed. One on the shelf is the usual case at
 *  the counter: the part in the customer's hand. A quotation starts at none (`stock`), since a part
 *  is often quoted before it is bought. */
export function emptyQuickPart(typed = '', stock = '1'): QuickPartForm {
  return { ...quickPartFromTyped(typed), brand: '', salePrice: '', costPrice: '', stock, hsn: '', category: '' };
}

/** A typed amount, or null when the box holds something that is not one. Blank reads as null too:
 *  each caller decides whether blank is allowed. */
function amount(value: string): number | null {
  const text = String(value ?? '').replace(/[₹,\s]/g, '');
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** An item quoted without being added to Stock: only what the quotation prints. */
export type OneOffItem = { partNumber: string; name: string; price: number };

/** Checks the same form for an item that goes on the quotation only. The boxes that describe a part
 *  in Stock are not looked at. */
export function checkOneOffItem(form: QuickPartForm): { ok: true; item: OneOffItem } | { ok: false; error: string } {
  const name = form.name.trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, error: "Type the item's name." };
  const price = amount(form.salePrice);
  if (price === null || price <= 0) return { ok: false, error: 'Type the price you are quoting.' };
  return { ok: true, item: { partNumber: form.partNumber.trim().toUpperCase(), name, price } };
}

/** What was typed in the search box, as a one-off item whose rate is still to be filled in. A part
 *  number typed on its own is the item's name: there is nothing else to call it. */
export function oneOffFromTyped(typed: string): OneOffItem {
  const { partNumber, name } = quickPartFromTyped(typed);
  return name ? { partNumber, name, price: 0 } : { partNumber: '', name: partNumber, price: 0 };
}

/** Checks the form and turns it into what the save takes, or says in plain words what to fix.
 *  `known` is the shop's parts with their HSN codes: a blank HSN box is filled from them. */
export function checkQuickPart(form: QuickPartForm, existing: readonly ExistingPart[] = [], known: readonly HsnPart[] = []): QuickPartCheck {
  const name = form.name.trim().replace(/\s+/g, ' ');
  const partNumber = form.partNumber.trim().toUpperCase();
  const brand = form.brand.trim();
  if (!name) return { ok: false, error: "Type the part's name." };

  const salePrice = amount(form.salePrice);
  if (salePrice === null || salePrice <= 0) return { ok: false, error: 'Type the price you are selling it at.' };

  // Cost may be left blank when it is not known; the profit reports then say it is missing.
  const costText = form.costPrice.trim();
  const costPrice = costText ? amount(costText) : 0;
  if (costPrice === null || costPrice < 0) return { ok: false, error: 'Cost price must be a number, or leave it blank.' };

  const stock = amount(form.stock);
  if (stock === null || stock < 0) return { ok: false, error: 'Type how many you have now (0 or more).' };
  if (Math.round(stock * 100) !== stock * 100) return { ok: false, error: 'How many you have can have at most 2 decimals.' };

  // Left blank, it is worked out from the shop's own parts (lib/hsn-guess.ts), never saved empty.
  const hsnText = form.hsn.trim();
  const hsn = hsnText ? cleanHsnCode(hsnText) : guessHsn({ name, category: form.category }, known).code;
  if (!hsn) return { ok: false, error: 'An HSN code is 4, 6 or 8 digits, like 8431. Clear the box to have it filled in for you.' };

  if (partNumber) {
    // The database refuses one number twice for the same brand too; said here first, with the
    // part's name, so the right one can be picked from the list instead.
    const taken = existing.find((part) => same(part.partNumber, partNumber) && (same(part.brand, brand) || same(part.name, name)));
    if (taken) {
      return { ok: false, error: `${taken.partNumber} is already in Stock as ${taken.name}${taken.brand ? ` (${taken.brand})` : ''}. Close this and pick it from the list.` };
    }
  } else {
    // With no number, a part is known by its name. The same name again is almost always the same
    // part, typed in a way the search did not find.
    const taken = existing.find((part) => same(part.name, name) && same(part.brand, brand));
    if (taken) {
      return { ok: false, error: `${name} is already in Stock as ${partLabel(taken.partNumber, taken.name)}. Close this and pick it from the list, or give this one a part number.` };
    }
  }

  return {
    ok: true,
    input: {
      product: {
        // Blank asks the database for the next free SP- code, decided where every code is visible.
        part_number: partNumber,
        name,
        brand,
        category: form.category.trim(),
        hsn_code: hsn,
        sale_price: salePrice,
        cost_price: costPrice,
        mrp: 0,
        min_stock: 0,
        location: '',
        compatibility: '',
        oem_number: '',
        other_numbers: [],
      },
      openingQty: stock,
      openingCost: costPrice,
    },
  };
}
