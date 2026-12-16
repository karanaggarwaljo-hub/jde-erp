'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import GstinCheck from '@/components/GstinCheck';
import { checkGstin, checkedOnLabel, cleanGstin, GST_STATUS_OPTIONS, isGstStatus } from '@/lib/gstin';
import { lookupsLeftText, type GstinDetails, type GstinLookupFailure, type LookupsLeft } from '@/lib/gstin-lookup';
import { shopDay } from '@/lib/logbook';
import { useCompany } from '@/components/CompanyProvider';
import { keepEnterInsideForm, SAVE_SHORTCUT_HINT } from '@/lib/form-keys';

const emptyForm = { name: '', phone: '', email: '', gstin: '', gst_status: '', gst_checked_on: '', address: '', shipping_address: '', type: 'retail', credit_limit: '' };

type Customer = { id: string; company_id: string; name: string; phone: string; email: string; gstin: string; gst_status?: string | null; gst_checked_on?: string | null; address: string; shipping_address?: string | null; type: string; balance: number };

type AddCustomerModalProps = {
  onClose: () => void;
  onSave: (data: Record<string, unknown>) => Promise<Customer>;
  onCreated: (customer: Customer) => void;
  /** Given, the form edits this customer instead of adding one. */
  customer?: Customer & { credit_limit?: number | string | null };
  /** A GST number to start a new customer with, e.g. one typed on a bill. */
  initialGstin?: string;
  /** The customers already saved, so a GST number one of them has is pointed out instead of being
   *  looked up again (a lookup uses a credit) and saved twice. */
  existingCustomers?: ReadonlyArray<{ id: string; name: string; gstin?: string | null }>;
};

/** Fetching a customer's details from the GST records (lib/gstin-lookup.ts, app/api/gstin/lookup). */
type Lookup =
  | { state: 'idle' }
  | { state: 'busy'; gstin: string }
  | { state: 'done'; gstin: string; details: GstinDetails; left: LookupsLeft | null }
  | { state: 'failed'; gstin: string; code: GstinLookupFailure['code'] | 'unknown'; message: string };

const text = (value: unknown) => (value == null ? '' : String(value));

export default function AddCustomerModal({ onClose, onSave, onCreated, customer, initialGstin, existingCustomers }: AddCustomerModalProps) {
  const editing = Boolean(customer);
  const { activeCompany } = useCompany();
  const companyId = activeCompany?.id ?? '';
  // Settings → Companies can switch GST status off; what was noted stays saved for when it is on.
  const tracksGstStatus = activeCompany?.gst_status_tracking !== false;
  const [form, setForm] = useState(() => customer ? {
    name: text(customer.name), phone: text(customer.phone), email: text(customer.email), gstin: text(customer.gstin),
    gst_status: isGstStatus(customer.gst_status) ? customer.gst_status : '', gst_checked_on: text(customer.gst_checked_on).slice(0, 10),
    address: text(customer.address), shipping_address: text(customer.shipping_address), type: text(customer.type) || 'retail',
    credit_limit: Number(customer.credit_limit) > 0 ? String(Number(customer.credit_limit)) : '',
  } : { ...emptyForm, gstin: (initialGstin ?? '').toUpperCase() });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // A correct GST number fills in the name, Bill To address and GST status from the GST records, as
  // other billing software does (the owner, December 2026). Only boxes still blank are filled, so
  // nothing typed is lost; the records' own wording can still be used with one tap. An edited
  // customer's saved number is not looked up again by itself (each lookup uses a credit); "Fill from
  // GST records" does it on request.
  const [lookup, setLookup] = useState<Lookup>({ state: 'idle' });
  const asked = useRef('');
  const runLookup = useCallback(async (gstin: string) => {
    if (!companyId) return;
    asked.current = gstin;
    setLookup({ state: 'busy', gstin });
    try {
      const response = await fetch('/api/gstin/lookup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyId, gstin }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        setLookup({ state: 'failed', gstin, code: data?.code ?? 'unknown', message: (typeof data?.error === 'string' && data.error) || 'The GST details could not be fetched. Type them by hand.' });
        return;
      }
      const details = data.details as GstinDetails;
      setForm((current) => {
        if (cleanGstin(current.gstin) !== gstin) return current;
        return {
          ...current,
          name: editing || current.name.trim() ? current.name : details.legalName,
          address: current.address.trim() ? current.address : details.address,
          ...(details.status ? { gst_status: details.status, gst_checked_on: shopDay(new Date()) } : {}),
        };
      });
      setLookup({ state: 'done', gstin, details, left: (data.left as LookupsLeft) ?? null });
    } catch {
      setLookup({ state: 'failed', gstin, code: 'busy', message: 'The GST details could not be fetched. Check the internet, then try again, or type them by hand.' });
    }
  }, [companyId, editing]);

  const gstCheck = checkGstin(form.gstin);
  const savedGstin = cleanGstin(customer?.gstin);
  const alreadySaved = gstCheck.status === 'ok'
    ? existingCustomers?.find((other) => other.id !== customer?.id && cleanGstin(other.gstin) === gstCheck.gstin)
    : undefined;
  const lookFor = gstCheck.status === 'ok' && gstCheck.gstin !== savedGstin && !alreadySaved ? gstCheck.gstin : '';
  useEffect(() => {
    if (!lookFor || asked.current === lookFor) return;
    const timer = setTimeout(() => { void runLookup(lookFor); }, 250);
    return () => clearTimeout(timer);
  }, [lookFor, runLookup]);
  const shownLookup = lookup.state !== 'idle' && gstCheck.status === 'ok' && lookup.gstin === gstCheck.gstin ? lookup : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const creditLimit = Number(form.credit_limit) > 0 ? Number(form.credit_limit) : null;
      // An edit leaves the name alone: bills, payments and the balance find the customer by it.
      const { name, ...details } = form;
      const shippingAddress = form.shipping_address.trim() || null;
      // Blank is "not checked"; a date only goes with a status.
      const gstStatus = isGstStatus(form.gst_status) && form.gstin.trim() ? form.gst_status : null;
      const gstChecked = gstStatus ? form.gst_checked_on || null : null;
      const created = await onSave(editing
        ? { ...details, shipping_address: shippingAddress, credit_limit: creditLimit, gst_status: gstStatus, gst_checked_on: gstChecked }
        : { ...form, name, shipping_address: shippingAddress, credit_limit: creditLimit, gst_status: gstStatus, gst_checked_on: gstChecked, balance: 0 });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save this customer — please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay"><div className="modal-box" role="dialog" aria-modal="true" aria-labelledby="add-customer-modal-title"><form onSubmit={handleSubmit} onKeyDown={(event) => keepEnterInsideForm(event, !saving)}>
      <div className="modal-header"><h3 id="add-customer-modal-title" className="modal-title">{editing ? 'Edit customer' : 'Add Customer Account'}</h3><button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}>✕</button></div>
      <div className="modal-body flex flex-col gap-4">
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <div className="form-group">
          <label className="form-label" htmlFor="customer-gstin">GSTIN</label>
          <input id="customer-gstin" className="form-input" placeholder="Type the GST number: name and address fill in by themselves" maxLength={20} autoFocus={!editing}
            autoComplete="off" value={form.gstin} onChange={(event) => {
            const gstin = event.target.value.toUpperCase();
            // A different number has not been checked: what was noted for the old one no longer applies.
            const sameNumber = gstin.replace(/[\s-]/g, '') === text(customer?.gstin).toUpperCase().replace(/[\s-]/g, '');
            setForm({ ...form, gstin, ...(sameNumber ? {} : { gst_status: '', gst_checked_on: '' }) });
          }} />
          <GstinCheck gstin={form.gstin} variant="field" />
          {alreadySaved && (
            <div className="alert alert-warning text-sm" role="alert" data-testid="gst-already-saved">
              <div>This GSTIN is already saved as <strong>{alreadySaved.name}</strong>. Choose that customer instead of adding it again.</div>
            </div>
          )}
          {shownLookup?.state === 'busy' && (
            <div className="text-sm text-muted" role="status" data-testid="gst-lookup">Getting the name and address from the GST records…</div>
          )}
          {shownLookup?.state === 'done' && (
            <div className={`alert ${shownLookup.details.status && shownLookup.details.status !== 'active' ? 'alert-warning' : 'alert-success'} text-sm`} role="status" data-testid="gst-lookup">
              <div style={{ minWidth: 0 }}>
                <div><strong>From the GST records:</strong> {shownLookup.details.legalName}{shownLookup.details.statusText ? ` · ${shownLookup.details.statusText}` : ''}</div>
                {shownLookup.details.tradeName && <div>Trade name: {shownLookup.details.tradeName}</div>}
                {shownLookup.details.address && <div>{shownLookup.details.address}</div>}
                {shownLookup.details.status && shownLookup.details.status !== 'active' && (
                  <div><strong>This GSTIN is {shownLookup.details.status} on the GST records.</strong> Check with the customer before giving a GST bill.</div>
                )}
                <div className="flex gap-2" style={{ flexWrap: 'wrap', marginTop: 6 }}>
                  {!editing && form.name.trim() !== shownLookup.details.legalName && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setForm((current) => ({ ...current, name: shownLookup.details.legalName }))}>Use this name</button>
                  )}
                  {!editing && shownLookup.details.tradeName && form.name.trim() !== shownLookup.details.tradeName && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setForm((current) => ({ ...current, name: shownLookup.details.tradeName }))}>Use the trade name</button>
                  )}
                  {shownLookup.details.address && form.address.trim() !== shownLookup.details.address && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setForm((current) => ({ ...current, address: shownLookup.details.address }))}>Use this address</button>
                  )}
                </div>
                {lookupsLeftText(shownLookup.left) && <div className="text-muted" style={{ marginTop: 4 }}>{lookupsLeftText(shownLookup.left)}</div>}
              </div>
            </div>
          )}
          {shownLookup?.state === 'failed' && (shownLookup.code === 'not_set_up'
            ? <div className="text-sm text-muted" data-testid="gst-lookup">{shownLookup.message}</div>
            : (
              <div className="alert alert-warning text-sm" role="alert" data-testid="gst-lookup">
                <div>
                  {shownLookup.message}
                  {(shownLookup.code === 'busy' || shownLookup.code === 'failed' || shownLookup.code === 'unknown') && (
                    <button type="button" className="btn btn-secondary btn-sm" style={{ marginLeft: 8 }} onClick={() => void runLookup(shownLookup.gstin)}>
                      <RefreshCw size={13} aria-hidden="true" /> Try again
                    </button>
                  )}
                </div>
              </div>
            ))}
          {gstCheck.status === 'ok' && !shownLookup && !alreadySaved && (
            <div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void runLookup(gstCheck.gstin)}>
                <RefreshCw size={13} aria-hidden="true" /> Fill from GST records
              </button>
            </div>
          )}
          {tracksGstStatus && (
            <div className="flex items-center gap-2 mt-2" style={{ flexWrap: 'wrap' }}>
              <label className="text-sm text-muted" htmlFor="customer-gst-status">GST status on the portal</label>
              <select id="customer-gst-status" className="form-input form-select" style={{ width: 'auto' }} value={form.gst_status}
                disabled={gstCheck.status !== 'ok'}
                onChange={(event) => setForm({ ...form, gst_status: event.target.value, gst_checked_on: event.target.value ? shopDay(new Date()) : '' })}>
                <option value="">Not checked</option>
                {GST_STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              {form.gst_status && form.gst_checked_on && <span className="text-sm text-muted">checked {checkedOnLabel(form.gst_checked_on)}</span>}
              {gstCheck.status !== 'ok' && <span className="text-sm text-muted">Type a correct GSTIN first, then use Check status.</span>}
            </div>
          )}
        </div>
        <div className="form-group"><label className="form-label">Customer / Business Name *</label><input className="form-input" required placeholder="e.g. Acme Motors" value={form.name} disabled={editing} onChange={(event) => setForm({ ...form, name: event.target.value })} />{editing && <span className="text-muted" style={{ fontSize: 12 }}>The name stays as it is: bills and payments are linked to it.</span>}</div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label">Phone</label><input className="form-input" placeholder="10-digit number" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></div>
          <div className="form-group"><label className="form-label">Email</label><input type="email" className="form-input" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></div>
        </div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label">Customer Type</label><select className="form-input form-select" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="dealer">Dealer</option></select></div>
          <div className="form-group"><label className="form-label">Credit limit (₹)</label><input type="number" min="0" step="1" className="form-input" placeholder="Leave blank for no limit" value={form.credit_limit} onChange={(event) => setForm({ ...form, credit_limit: event.target.value })} /><span className="text-muted" style={{ fontSize: 12 }}>The most this customer may owe. Billing warns you before going over it.</span></div>
        </div>
        <div className="form-group"><label className="form-label" htmlFor="customer-address">Bill To address</label><textarea id="customer-address" className="form-input" rows={3} placeholder="Full postal address" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></div>
        <div className="form-group"><label className="form-label" htmlFor="customer-shipping-address">Ship To address (optional)</label><textarea id="customer-shipping-address" className="form-input" rows={3} placeholder="Leave blank if goods go to the Bill To address" value={form.shipping_address} onChange={(event) => setForm({ ...form, shipping_address: event.target.value })} /><span className="text-muted" style={{ fontSize: 12 }}>Left blank, Ship To on the bill shows the Bill To address.</span></div>
      </div>
      <div className="modal-footer"><span className="text-muted text-sm" style={{ marginRight: 'auto' }}>{SAVE_SHORTCUT_HINT}</span><button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Save Customer'}</button></div>
    </form></div></div>
  );
}
