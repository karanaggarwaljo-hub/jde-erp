'use client';

/**
 * The one box a sale is typed into.
 *
 * Replaces a native <datalist>, which only matched the full label character for character — so a
 * part number alone found nothing and a barcode scanner found nothing. The whole point of this
 * control is that a sale can be billed without touching the mouse: type or scan, Enter, type or
 * scan, Enter. Focus never leaves this box, so the next part can start being typed immediately.
 *
 * Enter resolves in the order someone would expect:
 *   1. whatever is highlighted in the list, if the list is open
 *   2. otherwise a part number that matches exactly and unambiguously — this is the barcode path,
 *      because a scanner types the code and sends Enter faster than any list can settle
 *   3. otherwise the single result, if there is only one
 * Nothing is picked on an ambiguous Enter. Billing whichever part happened to sort first is the
 * kind of mistake that reaches a customer.
 */

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, Plus, AlertTriangle } from 'lucide-react';
import { money } from '@/lib/money';
import { isAmbiguousCode, searchParts, scannedPart, type SearchablePart } from '@/lib/part-search';
import { alreadyNamed } from '@/lib/part-names';
import type { LastTraded } from '@/lib/trade-history';
import PartPhoto from '@/components/PartPhoto';

/** Anything this can offer: findable, plus the rate it fills into a new line — the sale price
 *  when selling, the cost when buying. Deliberately structural, so neither screen's row type is
 *  imported here and neither screen constrains the other. */
// `photo` is the part's picture, so the right part can be told apart at a glance while billing.
export type PickablePart = SearchablePart & { price: number; photo?: string | null };

export type PartPickerProps<T extends PickablePart> = {
  parts: T[];
  onPick: (part: T) => void;
  /** Recording something that is not in the catalogue. Omitted hides the option entirely. */
  onCustom?: (description: string) => void;
  /** What that option is called; a quotation does not "bill" it. */
  customLabel?: string;
  /** Adding what was typed to Stock as a new part (components/sales/QuickAddPart.tsx). Omitted
   *  hides the option. Offered first when nothing matches: a real part moves stock and is found
   *  next time, where a one-off line does neither. */
  onCreate?: (typed: string) => void;
  /** Saves the word typed as another name for the part it found (lib/part-names.ts). Given, a
   *  part found under a shop word or a near spelling offers to remember that word. */
  onRememberName?: (part: T, name: string) => Promise<void>;
  /** What this customer or supplier last traded this part at, keyed by part label. */
  lastTraded?: Map<string, LastTraded>;
  /** How that figure is introduced on a row: "last" when selling, "last paid" when buying. */
  lastLabel?: string;
  disabled?: boolean;
  /** Takes focus on open so the first part can be typed without reaching for the mouse. */
  autoFocus?: boolean;
};

const MAX_RESULTS = 8;

export default function PartPicker<T extends PickablePart>({ parts, onPick, onCustom, customLabel = 'Bill it as a one-off line', onCreate, onRememberName, lastTraded, lastLabel = 'last', disabled, autoFocus }: PartPickerProps<T>) {
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const [open, setOpen] = useState(false);
  // Whether the person has actually pointed at a row, with the arrow keys or the mouse. Only
  // then may Enter resolve a part number that several products share.
  const [chose, setChose] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  // The list closes a moment after the box loses focus (so a click on a result still lands). That
  // close is called off if the box is back in use first, or it would shut the list just opened.
  const closeTimer = useRef<number | undefined>(undefined);
  const keepOpen = () => { window.clearTimeout(closeTimer.current); setOpen(true); };
  // Offered after a part was found under a word it is not called by (a shop word or a near
  // spelling): one click saves that word as another name for it, so next time it is found as
  // typed. Stays until it is answered, dismissed, or the next part is picked.
  const [offer, setOffer] = useState<{ part: T; name: string } | null>(null);
  const [offerState, setOfferState] = useState<'ask' | 'saving' | 'saved' | 'failed'>('ask');

  const matches = useMemo(() => searchParts(query, parts, MAX_RESULTS), [query, parts]);
  // A picture column only once any part has a picture; until then it would be a row of empty boxes.
  const showPhotos = useMemo(() => parts.some((part) => Boolean(part.photo)), [parts]);

  // Clamped on read rather than corrected from an effect. The list can shrink out from under the
  // highlight whenever the query or the catalogue changes, and fixing that in an effect would
  // leave one render in which Enter pointed at a row that is no longer on screen.
  const active = matches.length > 0 ? Math.min(highlight, matches.length - 1) : 0;

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const pick = (part: T) => {
    const typed = query.trim();
    const match = matches.find((candidate) => candidate.part === part);
    if (onRememberName && part.id && match?.why === 'similar' && typed.length >= 3 && !alreadyNamed(typed, part.name, part.otherNames)) {
      setOffer({ part, name: typed });
      setOfferState('ask');
    } else {
      setOffer(null);
    }
    onPick(part);
    setQuery('');
    setOpen(false);
    setChose(false);
    // Straight back to an empty box, still focused, ready for the next part.
    inputRef.current?.focus();
  };

  const commit = () => {
    // A part number several products share must never be resolved by a keystroke. SP-258 is on
    // three different products in the live catalogue, and a scan followed by Enter would other-
    // wise bill whichever happened to sort first. The list stays open and waits for a real
    // choice — made with the arrow keys or the mouse, which is what `chose` records.
    if (!chose && isAmbiguousCode(query, parts)) {
      setOpen(true);
      return;
    }
    if (open && matches[active]) return pick(matches[active].part);
    const scanned = scannedPart(query, parts);
    if (scanned) return pick(scanned);
    if (matches.length === 1) return pick(matches[0].part);
    // Nothing in Stock by that name or number — a part never entered, or a barcode never seen.
    // Enter offers to add it, the same as the button under the box.
    const typed = query.trim();
    if (onCreate && matches.length === 0 && typed.length >= 2) {
      setQuery('');
      setOpen(false);
      onCreate(typed);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    // This control lives inside the invoice <form>. Enter here must never reach the form and
    // submit the invoice — which is what a barcode scanner used to do, saving a half-typed sale.
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setChose(true);
      setHighlight(matches.length === 0 ? 0 : (active + 1) % matches.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setChose(true);
      setHighlight(matches.length === 0 ? 0 : (active - 1 + matches.length) % matches.length);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (open) setOpen(false);
      else setQuery('');
    }
  };

  const showList = open && query.trim().length > 0;
  const nothingFound = showList && matches.length === 0;

  return (
    <div className="part-picker">
      <div className="part-picker-field">
        <Search size={15} aria-hidden="true" className="text-muted" />
        <input
          ref={inputRef}
          type="text"
          className="form-input"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && matches[active] ? `${listId}-${active}` : undefined}
          placeholder="Scan a barcode, or type a part number or name…"
          autoComplete="off"
          disabled={disabled}
          value={query}
          onChange={(event) => { setQuery(event.target.value); setHighlight(0); setChose(false); keepOpen(); }}
          onKeyDown={onKeyDown}
          onFocus={keepOpen}
          // A click on a result would otherwise be lost to the blur that closes the list first.
          onBlur={() => { closeTimer.current = window.setTimeout(() => setOpen(false), 120); }}
        />
      </div>

      {showList && (
        <ul className="part-picker-list" id={listId} role="listbox" aria-label="Matching parts">
          {matches.map((match, index) => {
            const part = match.part;
            const previous = lastTraded?.get(part.value);
            const outOfStock = part.stock <= 0;
            return (
              <li
                key={part.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={'part-picker-option' + (index === active ? ' is-active' : '')}
                onMouseEnter={() => { setHighlight(index); setChose(true); }}
                onMouseDown={(event) => { event.preventDefault(); pick(part); }}
              >
                <div className="part-picker-main">
                  {showPhotos && <PartPhoto url={part.photo} name={part.name} size={32} />}
                  <span className="pn-chip">{part.partNumber}</span>
                  <span className="part-picker-name">{part.name}</span>
                  {/* The brand as a tag, so the same part in two brands is told apart at a glance. */}
                  {part.brand && <span className="badge badge-info">{part.brand}</span>}
                  {match.via && <span className="text-muted text-sm">{match.why === 'similar' ? match.via : `found as ${match.via}`}</span>}
                </div>
                <div className="part-picker-meta">
                  <span className={outOfStock ? 'text-danger text-sm' : 'text-muted text-sm'}>
                    {outOfStock ? 'none on shelf' : `${part.stock} in stock`}
                  </span>
                  <strong>₹{money(part.price)}</strong>
                  {/* Only ever the rate on a real past invoice to this same customer. */}
                  {previous && (
                    <span className="text-muted text-sm">{lastLabel}: ₹{money(previous.rate)}</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {offer && (
        <div className="part-picker-remember text-sm" role="status">
          {offerState === 'saved'
            ? <span>Saved. Typing “{offer.name}” now finds {offer.part.name}.</span>
            : offerState === 'failed'
              ? <span className="text-danger">“{offer.name}” was not saved. Add it in Stock under the part&apos;s other names.</span>
              : (
                <>
                  <span>Customers call it “{offer.name}”?</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={offerState === 'saving'}
                    onClick={async () => {
                      setOfferState('saving');
                      try {
                        await onRememberName?.(offer.part, offer.name);
                        setOfferState('saved');
                      } catch {
                        setOfferState('failed');
                      }
                    }}
                  >{offerState === 'saving' ? 'Saving…' : `Remember it for ${offer.part.name}`}</button>
                </>
              )}
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={() => setOffer(null)}>✕</button>
        </div>
      )}

      {nothingFound && (
        <div className="part-picker-list part-picker-empty">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-muted" aria-hidden="true" />
            <span className="text-muted text-sm">Nothing in Stock matches “{query.trim()}”.</span>
          </div>
          {(onCreate || onCustom) && (
            <div className="flex gap-2 mt-2" style={{ flexWrap: 'wrap' }}>
              {onCreate && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    const typed = query.trim();
                    setQuery('');
                    setOpen(false);
                    onCreate(typed);
                  }}
                ><Plus size={13} /> Add “{query.trim()}” to Stock</button>
              )}
              {onCustom && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    onCustom(query.trim());
                    setQuery('');
                    setOpen(false);
                    inputRef.current?.focus();
                  }}
                ><Plus size={13} /> {customLabel}</button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
