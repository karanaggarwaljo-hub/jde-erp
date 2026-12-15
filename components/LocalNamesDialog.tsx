'use client';

/**
 * The shop's own (local) names for a part in Parts Lookup: what customers and mechanics call it at the
 * counter, such as "kamani" or "bucket wala pin". The owner (December 2026): "in the parts lookup add
 * the option of different name as the items in the local slangs are called differently". The Lookup
 * search finds the part by these names, and they stay when a new price list is uploaded.
 * Server: app/api/reference/names. Rules: lib/reference-parts.ts cleanLocalName.
 */

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Languages, Plus, X } from 'lucide-react';
import { LOCAL_NAME_MAX, MAX_LOCAL_NAMES, cleanLocalName, wordKey } from '@/lib/reference-parts';

type Props = {
  companyId: string;
  part: { part_number: string; description: string; local_names?: string[] };
  onClose: () => void;
  /** The part's names as the server now holds them. */
  onChange: (names: string[]) => void;
};

export default function LocalNamesDialog({ companyId, part, onClose, onChange }: Props) {
  const id = useId();
  const [names, setNames] = useState<string[]>(part.local_names ?? []);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);

  // Escape closes the box wherever the focus is: a pressed button is disabled while it saves, which
  // drops the focus out of the box.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const send = async (method: 'POST' | 'DELETE', name: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/reference/names', {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId, partNumber: part.part_number, name }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error((data && typeof data.error === 'string' && data.error) || 'That did not save. Try again.');
      const now = Array.isArray(data?.names) ? (data.names as string[]) : names;
      setNames(now);
      onChange(now);
      return data as { added?: boolean; removed?: boolean };
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That did not save. Try again.');
      return null;
    } finally {
      setBusy(false);
      setTimeout(() => input.current?.focus(), 0);
    }
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const name = cleanLocalName(typed);
    if (!name) { setError('Type the name the part is called by.'); return; }
    if (names.some((existing) => wordKey(existing) === wordKey(name))) { setNotice(`"${name}" is already one of its names.`); setTyped(''); return; }
    const done = await send('POST', name);
    if (done) { setTyped(''); setNotice(`Saved. Searching "${name}" now finds this part.`); }
  };

  const full = names.length >= MAX_LOCAL_NAMES;

  return (
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: '480px' }} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <div className="modal-header">
          <div style={{ minWidth: 0 }}>
            <h3 id={`${id}-title`} className="modal-title flex items-center gap-2"><Languages size={18} aria-hidden="true" /> Local names</h3>
            <div className="text-muted text-sm" style={{ marginTop: '3px' }}>
              <span className="pn-chip">{part.part_number}</span> {part.description}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose} disabled={busy}>✕</button>
        </div>
        <form className="modal-body flex flex-col gap-4" onSubmit={add}>
          <p className="text-sm text-muted" style={{ margin: 0 }}>
            Add the names customers and mechanics use for this part, in English or Hindi, e.g. <em>kamani</em> or <em>bucket wala pin</em>.
            Parts Lookup search will then find it by them. They stay when you upload a new price list.
          </p>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          {notice && <div className="alert alert-success" role="status">{notice}</div>}

          <div className="lookup-names" aria-label="Names for this part">
            {names.length === 0 && <span className="text-muted text-sm">No local names yet.</span>}
            {names.map((name) => (
              <span key={name} className="lookup-name-chip">
                {name}
                <button type="button" aria-label={`Remove the name ${name}`} disabled={busy}
                  onClick={() => { void send('DELETE', name).then((done) => { if (done) setNotice(`Removed "${name}".`); }); }}>
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor={`${id}-name`}>New name</label>
            <div className="flex gap-2">
              <input ref={input} id={`${id}-name`} className="form-input" autoFocus autoComplete="off" maxLength={LOCAL_NAME_MAX}
                placeholder={full ? `Up to ${MAX_LOCAL_NAMES} names: remove one first` : 'e.g. kamani'} disabled={busy || full}
                value={typed} onChange={(event) => setTyped(event.target.value)} />
              <button type="submit" className="btn btn-primary" disabled={busy || full || !typed.trim()}>
                <Plus size={15} aria-hidden="true" /> {busy ? 'Saving…' : 'Add'}
              </button>
            </div>
          </div>
        </form>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>Done</button>
        </div>
      </div>
    </div>
  );
}
