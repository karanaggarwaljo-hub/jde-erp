'use client';

/**
 * "Add a new part" over an open bill or quotation: the part being sold is not in Stock yet.
 *
 * Kept to what a counter sale needs — the name, the price, how many are on the shelf — with the
 * rest optional and folded beneath. It saves the part to Stock the same way Stock does (with its
 * opening batch), and the bill puts it on as a line straight after, so the sale carries on from
 * where it stopped. The rules are in lib/quick-part.ts.
 *
 * On a quotation it can also go on the quotation only (`onOneOff`), for something priced for a
 * customer that the shop may never keep. Daily Sales offers the same, for a sale.
 */

import { useId, useState, type FormEvent } from 'react';
import { PackagePlus } from 'lucide-react';
import { keepEnterInsideForm, SAVE_SHORTCUT_HINT } from '@/lib/form-keys';
import { checkOneOffItem, checkQuickPart, emptyQuickPart, type ExistingPart, type OneOffItem, type QuickPartForm, type QuickPartInput } from '@/lib/quick-part';
import { guessHsn, type HsnPart } from '@/lib/hsn-guess';

export type QuickAddPartProps = {
  /** What was typed in the part search box, placed into the part number and name boxes. */
  typed: string;
  /** Parts already in Stock, so one already there is named instead of added twice. */
  existing: readonly ExistingPart[];
  /** The categories in use, offered as suggestions. */
  categories: readonly string[];
  /** The shop's parts with their HSN codes, to fill the HSN box when it is left blank. */
  known: readonly HsnPart[];
  /** Saves the part and puts it on the bill. Throws with a message the person can act on. */
  onSave: (input: QuickPartInput) => Promise<void>;
  /** Given on a quotation or a daily sale: puts the item on it without adding it to Stock. */
  onOneOff?: (item: OneOffItem) => void;
  /** What the item is being put on, in the window's own words. */
  paper?: 'bill' | 'quotation' | 'sale';
  onClose: () => void;
};

export default function QuickAddPart({ typed, existing, categories, known, onSave, onOneOff, paper = 'bill', onClose }: QuickAddPartProps) {
  // Nothing leaves the shelf for a quotation; a bill or a sale takes the part with it.
  const quoting = paper === 'quotation';
  const [form, setForm] = useState<QuickPartForm>(() => emptyQuickPart(typed, quoting ? '0' : '1'));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const id = useId();
  const field = (key: keyof QuickPartForm) => ({
    id: `${id}-${key}`,
    value: form[key],
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value })),
  });
  // The first box still empty takes the cursor: the name when a part number was typed, the price
  // when the name was.
  const firstEmpty: keyof QuickPartForm = form.name.trim() ? 'salePrice' : 'name';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const checked = checkQuickPart(form, existing, known);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave(checked.input);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'This part was not added. Try again.');
      setSaving(false);
    }
  };

  const oneOffOnly = () => {
    const checked = checkOneOffItem(form);
    if (checked.ok) onOneOff?.(checked.item);
    else setError(checked.error);
  };

  const stock = Number(form.stock);
  // A blank HSN box shows the code it will be saved with, worked out as the name is typed.
  const hsnGuess = form.hsn.trim() ? null : guessHsn({ name: form.name, category: form.category }, known);

  return (
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: '560px' }} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <form
          onSubmit={submit}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !saving) { event.preventDefault(); onClose(); return; }
            keepEnterInsideForm(event, !saving);
          }}
        >
          <div className="modal-header">
            <div>
              <h3 id={`${id}-title`} className="modal-title flex items-center gap-2"><PackagePlus size={18} aria-hidden="true" /> {onOneOff ? 'Add a new item' : 'Add a new part'}</h3>
              <div className="text-muted text-sm" style={{ marginTop: '3px' }}>{onOneOff ? `Save it in Stock too, or put it on this ${paper} only.` : `It is saved in Stock and put on this ${paper}.`}</div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose} disabled={saving}>✕</button>
          </div>
          <div className="modal-body flex flex-col gap-4">
            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            <div className="form-group">
              <label className="form-label" htmlFor={`${id}-name`}>Part name *</label>
              <input className="form-input" required autoComplete="off" placeholder="e.g. Spider kit (cross)" autoFocus={firstEmpty === 'name'} {...field('name')} />
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor={`${id}-salePrice`}>Selling price (₹) *</label>
                <input className="form-input" required inputMode="decimal" autoComplete="off" placeholder={`Rate on this ${paper}`} autoFocus={firstEmpty === 'salePrice'} {...field('salePrice')} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`${id}-stock`}>How many you have now *</label>
                <input className="form-input" required inputMode="decimal" autoComplete="off" {...field('stock')} />
                {quoting
                  ? <span className="text-muted text-sm">0 if you do not have it yet.</span>
                  : (
                    <span className={stock === 0 && form.stock.trim() !== '' ? 'text-warning text-sm' : 'text-muted text-sm'}>
                      {stock === 0 && form.stock.trim() !== ''
                        ? `With 0, this ${paper} takes it below zero.`
                        : `Count the ones on this ${paper} too.`}
                    </span>
                  )}
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor={`${id}-partNumber`}>Part number</label>
                <input className="form-input" autoComplete="off" placeholder="Automatic if blank" {...field('partNumber')} onChange={(event) => setForm((current) => ({ ...current, partNumber: event.target.value.toUpperCase() }))} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`${id}-costPrice`}>Cost price (₹)</label>
                <input className="form-input" inputMode="decimal" autoComplete="off" placeholder="What you paid" {...field('costPrice')} />
                <span className="text-muted text-sm">For profit. Leave blank if you don&apos;t know.</span>
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor={`${id}-hsn`}>HSN code</label>
                <input className="form-input" inputMode="numeric" autoComplete="off" maxLength={14} {...field('hsn')} value={form.hsn || hsnGuess?.code || ''} />
                {hsnGuess && <span className="text-muted text-sm">Filled in: {hsnGuess.why}.</span>}
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`${id}-brand`}>Brand</label>
                <input className="form-input" autoComplete="off" placeholder="e.g. JCB" {...field('brand')} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor={`${id}-category`}>Category</label>
              <input className="form-input" autoComplete="off" list={`${id}-categories`} placeholder="e.g. Filters" {...field('category')} />
              <datalist id={`${id}-categories`}>{categories.map((category) => <option key={category} value={category} />)}</datalist>
            </div>
          </div>
          <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
            {/* No room beside three buttons. */}
            {!onOneOff && <span className="text-muted text-sm" style={{ marginRight: 'auto' }}>{SAVE_SHORTCUT_HINT}</span>}
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
            {onOneOff && <button type="button" className="btn btn-secondary" onClick={oneOffOnly} disabled={saving}>Only on this {paper}</button>}
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Adding…' : `Add to Stock & ${paper}`}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
