'use client';

import { FormEvent, useState } from 'react';
import GstinCheck from '@/components/GstinCheck';
import { checkGstin, checkedOnLabel, GST_STATUS_OPTIONS, isGstStatus } from '@/lib/gstin';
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
};

const text = (value: unknown) => (value == null ? '' : String(value));

export default function AddCustomerModal({ onClose, onSave, onCreated, customer }: AddCustomerModalProps) {
  const editing = Boolean(customer);
  // Settings → Companies can switch GST status off; what was noted stays saved for when it is on.
  const tracksGstStatus = useCompany().activeCompany?.gst_status_tracking !== false;
  const [form, setForm] = useState(() => customer ? {
    name: text(customer.name), phone: text(customer.phone), email: text(customer.email), gstin: text(customer.gstin),
    gst_status: isGstStatus(customer.gst_status) ? customer.gst_status : '', gst_checked_on: text(customer.gst_checked_on).slice(0, 10),
    address: text(customer.address), shipping_address: text(customer.shipping_address), type: text(customer.type) || 'retail',
    credit_limit: Number(customer.credit_limit) > 0 ? String(Number(customer.credit_limit)) : '',
  } : emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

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
        <div className="form-group"><label className="form-label">Customer / Business Name *</label><input className="form-input" required placeholder="e.g. Acme Motors" value={form.name} disabled={editing} onChange={(event) => setForm({ ...form, name: event.target.value })} />{editing && <span className="text-muted" style={{ fontSize: 12 }}>The name stays as it is: bills and payments are linked to it.</span>}</div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label">Phone</label><input className="form-input" placeholder="10-digit number" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></div>
          <div className="form-group"><label className="form-label">Email</label><input type="email" className="form-input" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></div>
        </div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label" htmlFor="customer-gstin">GSTIN</label><input id="customer-gstin" className="form-input" placeholder="GST Number" maxLength={20} value={form.gstin} onChange={(event) => {
            const gstin = event.target.value.toUpperCase();
            // A different number has not been checked: what was noted for the old one no longer applies.
            const sameNumber = gstin.replace(/[\s-]/g, '') === text(customer?.gstin).toUpperCase().replace(/[\s-]/g, '');
            setForm({ ...form, gstin, ...(sameNumber ? {} : { gst_status: '', gst_checked_on: '' }) });
          }} /><GstinCheck gstin={form.gstin} variant="field" />
          {tracksGstStatus && (
            <div className="flex items-center gap-2 mt-2" style={{ flexWrap: 'wrap' }}>
              <label className="text-sm text-muted" htmlFor="customer-gst-status">GST status on the portal</label>
              <select id="customer-gst-status" className="form-input form-select" style={{ width: 'auto' }} value={form.gst_status}
                disabled={checkGstin(form.gstin).status !== 'ok'}
                onChange={(event) => setForm({ ...form, gst_status: event.target.value, gst_checked_on: event.target.value ? shopDay(new Date()) : '' })}>
                <option value="">Not checked</option>
                {GST_STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              {form.gst_status && form.gst_checked_on && <span className="text-sm text-muted">checked {checkedOnLabel(form.gst_checked_on)}</span>}
              {checkGstin(form.gstin).status !== 'ok' && <span className="text-sm text-muted">Type a correct GSTIN first, then use Check status.</span>}
            </div>
          )}</div>
          <div className="form-group"><label className="form-label">Customer Type</label><select className="form-input form-select" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="dealer">Dealer</option></select></div>
        </div>
        <div className="form-group"><label className="form-label">Credit limit (₹)</label><input type="number" min="0" step="1" className="form-input" placeholder="Leave blank for no limit" value={form.credit_limit} onChange={(event) => setForm({ ...form, credit_limit: event.target.value })} /><span className="text-muted" style={{ fontSize: 12 }}>The most this customer may owe. Billing warns you before going over it.</span></div>
        <div className="form-group"><label className="form-label" htmlFor="customer-address">Bill To address</label><textarea id="customer-address" className="form-input" rows={3} placeholder="Full postal address" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></div>
        <div className="form-group"><label className="form-label" htmlFor="customer-shipping-address">Ship To address (optional)</label><textarea id="customer-shipping-address" className="form-input" rows={3} placeholder="Leave blank if goods go to the Bill To address" value={form.shipping_address} onChange={(event) => setForm({ ...form, shipping_address: event.target.value })} /><span className="text-muted" style={{ fontSize: 12 }}>Left blank, Ship To on the bill shows the Bill To address.</span></div>
      </div>
      <div className="modal-footer"><span className="text-muted text-sm" style={{ marginRight: 'auto' }}>{SAVE_SHORTCUT_HINT}</span><button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Save Customer'}</button></div>
    </form></div></div>
  );
}
