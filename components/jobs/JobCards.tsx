'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  CheckCircle2, ChevronDown, ChevronRight, FileText, MessageCircle, PackagePlus, Pencil, Phone, Plus, Printer, Receipt,
  RotateCcw, Search, Wrench, XCircle,
} from 'lucide-react';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { useCompany } from '@/components/CompanyProvider';
import { shopDay } from '@/lib/logbook';
import { tallyDate } from '@/lib/tally-invoice';
import { deleteSalesInvoice } from '@/lib/client-sales';
import {
  cleanJobInput,
  daysBetween,
  isOverdue,
  JOB_STATE_LABELS,
  jobBill,
  jobBillLink,
  jobState,
  phoneForLink,
  readyMessage,
  sortJobs,
  type JobBill,
  type JobCard,
  type JobInput,
  type JobState,
} from '@/lib/job-cards';

type Invoice = JobBill & { customer: string; gst_mode?: string | null } & Record<string, unknown>;
type InvoiceItem = { invoice_id: string; name: string; part_number?: string | null; product_id?: string | null; qty: number | string; line_total: number | string } & Record<string, unknown>;
type Customer = { id: string; name: string; phone?: string | null };
type Tab = 'shop' | 'billed' | 'all';
type Form = Required<JobInput>;

const rupees = (value: number) => `₹${value.toLocaleString('en-IN', Number.isInteger(value) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const STATE_BADGE: Record<JobState, string> = { open: 'badge-warning', ready: 'badge-info', billed: 'badge-success', cancelled: 'badge-muted' };
const num = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};
const emptyForm = (): Form => ({
  customer: '', phone: '', machine: '', machine_no: '', hour_meter: '', mechanic: '', complaint: '', work_done: '', notes: '',
  opened_on: shopDay(new Date()), promised_on: '', estimate: '', labour: '',
});

/**
 * Job Cards: machines in for repair. Each job keeps the machine, the complaint, who is on it and
 * when it was promised; the parts the customer takes go on one draft bill (Sales), and the labour
 * is added to that bill when the job is billed. lib/job-cards.ts holds the rules.
 */
export default function JobCards() {
  const { activeCompany } = useCompany();
  const { rows: jobs, loading, create, update } = useCompanyTable<JobCard & Record<string, unknown>>('job_cards');
  const { rows: invoices, reload: reloadInvoices } = useCompanyTable<Invoice>('invoices');
  const { rows: invoiceItems } = useCompanyTable<InvoiceItem>('invoice_items');
  const { rows: customers } = useCompanyTable<Customer>('customers');
  const [tab, setTab] = useState<Tab>('shop');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<JobCard | 'new' | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const today = shopDay(new Date());
  const shop = activeCompany?.name ?? 'our workshop';
  const bills = useMemo(() => new Map(invoices.map((invoice) => [invoice.id, invoice])), [invoices]);
  const rows = useMemo(() => sortJobs(jobs.map((job) => {
    const bill = jobBill(job, bills);
    const parts = bill ? invoiceItems.filter((item) => item.invoice_id === bill.id) : [];
    return { job, bill, parts, state: jobState(job, bill) };
  })), [jobs, bills, invoiceItems]);
  const inShop = rows.filter((row) => row.state === 'open' || row.state === 'ready');
  const overdueCount = rows.filter((row) => isOverdue(row.job, row.state, today)).length;
  const term = search.trim().toLowerCase();
  const shown = (tab === 'shop' ? inShop : tab === 'billed' ? rows.filter((row) => row.state === 'billed') : rows)
    .filter(({ job }) => !term || [job.job_no, job.customer, job.machine, job.machine_no, job.phone, job.mechanic, job.complaint]
      .some((value) => String(value ?? '').toLowerCase().includes(term)));

  const startNew = () => { setForm(emptyForm()); setError(''); setEditing('new'); };
  const startEdit = (job: JobCard) => {
    setForm({
      customer: job.customer, phone: job.phone ?? '', machine: job.machine, machine_no: job.machine_no, hour_meter: job.hour_meter ?? '',
      mechanic: job.mechanic ?? '', complaint: job.complaint, work_done: job.work_done ?? '', notes: job.notes, opened_on: job.opened_on,
      promised_on: job.promised_on ?? '', estimate: job.estimate != null ? String(job.estimate) : '', labour: job.labour != null ? String(job.labour) : '',
    });
    setError('');
    setEditing(job);
  };
  // Choosing a saved customer fills in their phone, unless one is already typed.
  const chooseCustomer = (name: string) => {
    const known = customers.find((customer) => customer.name.toLowerCase() === name.trim().toLowerCase());
    setForm((current) => ({ ...current, customer: name, phone: current.phone || (known?.phone ?? '') }));
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = cleanJobInput(form);
    if (!cleaned.ok) { setError(cleaned.error); return; }
    setSaving(true);
    try {
      if (editing === 'new') {
        const created = await create(cleaned.row);
        setFeedback({ kind: 'ok', text: `${String(created.job_no ?? 'Job card')} opened for ${cleaned.row.customer}. Use "Add parts" whenever they take something.` });
        setOpen(String(created.id ?? ''));
        setTab('shop');
      } else if (editing) {
        await update(editing.id, cleaned.row);
        setFeedback({ kind: 'ok', text: `${editing.job_no} updated.` });
      }
      setEditing(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the job card.');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (job: JobCard, status: JobCard['status'], extra: Partial<JobCard> = {}) => {
    try {
      await update(job.id, { status, ready_on: status === 'ready' ? today : null, ...extra });
      setFeedback({ kind: 'ok', text: status === 'ready' ? `${job.job_no} is ready. Tell ${job.customer}, then bill it when they come to pay.` : status === 'cancelled' ? `${job.job_no} cancelled.` : `${job.job_no} is back in repair.` });
    } catch (cause) {
      setFeedback({ kind: 'error', text: cause instanceof Error ? cause.message : 'Could not change the job.' });
    }
  };

  const markReady = (job: JobCard) => {
    const done = window.prompt(`What work was done on ${job.job_no}? (optional, goes on the job card and the message to the customer)`, job.work_done ?? '');
    if (done === null) return;
    void setStatus(job, 'ready', { work_done: done.trim().slice(0, 1000) });
  };

  /** Cancels a job; a draft bill holding its parts is deleted with it, so the parts go back on the
   *  shelf. A billed job cannot be cancelled here: its bill is cancelled in Sales. */
  const cancelJob = async (job: JobCard, draft: JobBill | null) => {
    const ask = draft
      ? `Cancel ${job.job_no}? Its draft bill ${draft.id} is deleted too, and its parts go back in stock.`
      : `Cancel ${job.job_no}?`;
    if (!window.confirm(ask)) return;
    try {
      if (draft && activeCompany) {
        const customerId = customers.find((customer) => customer.name === job.customer)?.id ?? null;
        await deleteSalesInvoice(activeCompany.id, draft.id, customerId);
        await reloadInvoices();
      }
      await update(job.id, { status: 'cancelled', ready_on: null, ...(draft ? { invoice_id: null } : {}) });
      setFeedback({ kind: 'ok', text: `${job.job_no} cancelled${draft ? ` and its draft bill ${draft.id} deleted` : ''}.` });
    } catch (cause) {
      setFeedback({ kind: 'error', text: cause instanceof Error ? cause.message : 'Could not cancel the job.' });
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Job Cards</h1>
          <p className="page-subtitle">Machines in for repair. Parts the customer takes go on one bill; the labour is added when the job is billed.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={startNew}><Plus size={16} /> New job card</button>
      </div>

      {feedback && (
        <div className={`alert ${feedback.kind === 'ok' ? 'alert-success' : 'alert-danger'} mb-4`} role="status">
          {feedback.kind === 'ok' ? <CheckCircle2 size={16} /> : <XCircle size={16} />}<span>{feedback.text}</span>
        </div>
      )}
      {overdueCount > 0 && (
        <div className="alert alert-warning mb-4" role="status">
          <Wrench size={16} /><span>{overdueCount} job{overdueCount === 1 ? ' is' : 's are'} past the date promised to the customer.</span>
        </div>
      )}

      <div className="flex items-center gap-3 mb-4" style={{ flexWrap: 'wrap' }}>
        <div className="tabs" role="group" aria-label="Which jobs">
          <button type="button" aria-pressed={tab === 'shop'} className={`tab ${tab === 'shop' ? 'active' : ''}`} onClick={() => setTab('shop')}>In the shop<span className="tab-count">{inShop.length}</span></button>
          <button type="button" aria-pressed={tab === 'billed'} className={`tab ${tab === 'billed' ? 'active' : ''}`} onClick={() => setTab('billed')}>Billed<span className="tab-count">{rows.filter((row) => row.state === 'billed').length}</span></button>
          <button type="button" aria-pressed={tab === 'all'} className={`tab ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>All<span className="tab-count">{rows.length}</span></button>
        </div>
        <div className="search-box" style={{ flex: '1 1 220px', maxWidth: 360, position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input className="form-input" style={{ paddingLeft: 32 }} placeholder="Find a job, customer, machine no. or phone" aria-label="Find a job"
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
      </div>

      {loading && <div className="skeleton" style={{ height: 160, width: '100%' }} />}

      {!loading && shown.length === 0 && (
        <div className="card"><div className="empty-state">
          <div className="empty-state-icon"><Wrench size={22} /></div>
          <p className="empty-state-title">{term ? 'No job matches that' : tab === 'shop' ? 'No machines in the shop' : 'No job cards here yet'}</p>
          <p className="empty-state-desc">When a machine comes in for repair, open a job card. Add the parts the customer takes day by day, then bill the whole job, parts and labour, when they pay.</p>
          {!term && <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: 12 }} onClick={startNew}><Plus size={14} /> New job card</button>}
        </div></div>
      )}

      {!loading && shown.map(({ job, bill, parts, state }) => {
        const expanded = open === job.id;
        const partsValue = parts.reduce((sum, item) => sum + num(item.line_total), 0);
        const labour = num(job.labour);
        const estimate = job.estimate != null && job.estimate !== '' ? num(job.estimate) : null;
        const pieces = parts.reduce((sum, item) => sum + num(item.qty), 0);
        const days = daysBetween(job.opened_on, state === 'ready' && job.ready_on ? job.ready_on : today);
        const active = state === 'open' || state === 'ready';
        const overdue = isOverdue(job, state, today);
        const draft = bill && state !== 'billed' ? bill : null;
        const billGone = Boolean(job.invoice_id) && !bill && state !== 'billed';
        const gstIncluded = (bill as Invoice | null)?.gst_mode === 'inclusive';
        const phone = phoneForLink(job.phone);
        const whatsapp = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(readyMessage(job, partsValue, shop, gstIncluded))}` : null;
        return (
          <div key={job.id} className="card mb-3" data-testid={`job-${job.job_no}`}>
            <div className="card-header" style={{ flexWrap: 'wrap', gap: 10, cursor: 'pointer' }} onClick={() => setOpen(expanded ? null : job.id)}>
              <div className="flex items-center gap-2" style={{ minWidth: 0, flex: '1 1 280px' }}>
                {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>{job.job_no} · {job.customer}</div>
                  <div className="text-muted text-sm">
                    {[job.machine, job.machine_no].filter(Boolean).join(' · ') || 'Machine not noted'}
                    {' · '}in {tallyDate(job.opened_on)}{active ? ` (${days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'}`})` : ''}
                    {job.mechanic ? ` · ${job.mechanic}` : ''}
                    {active && job.promised_on ? ` · promised ${tallyDate(job.promised_on)}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3" style={{ flexWrap: 'wrap' }}>
                <span className="text-sm">
                  {state === 'billed' ? rupees(num(bill?.total)) : parts.length > 0 || labour > 0 ? rupees(partsValue + labour) : <span className="text-muted">No parts yet</span>}
                </span>
                {overdue && <span className="badge badge-danger">Overdue</span>}
                <span className={`badge ${STATE_BADGE[state]}`}>{JOB_STATE_LABELS[state]}</span>
              </div>
            </div>

            {expanded && (
              <div style={{ padding: '0 16px 16px' }}>
                <div className="job-facts text-sm mb-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '6px 16px' }}>
                  <div><span className="text-muted">Phone: </span>{job.phone || <span className="text-muted">not noted</span>}</div>
                  <div><span className="text-muted">Hour meter: </span>{job.hour_meter || <span className="text-muted">-</span>}</div>
                  <div><span className="text-muted">Mechanic: </span>{job.mechanic || <span className="text-muted">-</span>}</div>
                  <div><span className="text-muted">Promised: </span>{job.promised_on ? tallyDate(job.promised_on) : <span className="text-muted">-</span>}</div>
                  <div><span className="text-muted">Estimate: </span>{estimate !== null ? rupees(estimate) : <span className="text-muted">-</span>}</div>
                  {job.ready_on && <div><span className="text-muted">Ready on: </span>{tallyDate(job.ready_on)}</div>}
                </div>
                {(job.complaint || job.work_done || job.notes) && (
                  <div className="text-sm mb-3">
                    {job.complaint && <div><span className="text-muted">Complaint: </span>{job.complaint}</div>}
                    {job.work_done && <div><span className="text-muted">Work done: </span>{job.work_done}</div>}
                    {job.notes && <div><span className="text-muted">Notes: </span>{job.notes}</div>}
                  </div>
                )}
                {billGone && (
                  <p className="text-sm text-muted mb-3">Its draft bill {job.invoice_id} was deleted, so this job has no parts on it now. &quot;Add parts&quot; starts a new bill.</p>
                )}

                {parts.length > 0 || labour > 0 ? (
                  <div className="table-wrap mb-3">
                    <table className="erp-table">
                      <thead><tr><th>Part taken</th><th className="text-right">Qty</th><th className="text-right">Amount</th></tr></thead>
                      <tbody>
                        {parts.map((item, index) => (
                          <tr key={`${item.invoice_id}-${index}`}>
                            <td><div style={{ fontWeight: 600 }}>{item.name}</div>{item.part_number && <span className="pn-chip">{item.part_number}</span>}</td>
                            <td className="text-right">{num(item.qty)}</td>
                            <td className="text-right">{rupees(num(item.line_total))}</td>
                          </tr>
                        ))}
                        {labour > 0 && state !== 'billed' && (
                          <tr><td><div style={{ fontWeight: 600 }}>Labour / service charges</div><span className="text-muted text-sm">Added to the bill when you bill the job</span></td><td /><td className="text-right">{rupees(labour)}</td></tr>
                        )}
                      </tbody>
                    </table>
                    <p className="text-sm text-muted" style={{ marginTop: 6 }}>
                      {pieces} piece{pieces === 1 ? '' : 's'} {rupees(partsValue)}{labour > 0 && state !== 'billed' ? ` + labour ${rupees(labour)} = ${rupees(partsValue + labour)}` : ''}
                      {gstIncluded ? ' (GST included)' : ' before GST'}
                      {estimate !== null && state !== 'billed' ? `; estimate was ${rupees(estimate)}${partsValue + labour > estimate ? `, now ${rupees(partsValue + labour - estimate)} over` : ''}` : ''}
                      {state !== 'billed' ? '. Nothing is billed until you press "Bill & take payment".' : '.'}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-muted mb-3">No parts on this job yet. Press &quot;Add parts&quot; when the customer takes something. They go on one draft bill for this job.</p>
                )}

                <div className="flex gap-2" style={{ flexWrap: 'wrap' }}>
                  {active && <Link className="btn btn-secondary btn-sm" href={jobBillLink(job, 'parts')}><PackagePlus size={14} /> Add parts</Link>}
                  {active && <Link className="btn btn-primary btn-sm" href={jobBillLink(job, 'bill')}><Receipt size={14} /> Bill &amp; take payment</Link>}
                  {state === 'open' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => markReady(job)}><CheckCircle2 size={14} /> Repair done</button>}
                  {state === 'ready' && whatsapp && <a className="btn btn-secondary btn-sm" href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} /> Tell customer on WhatsApp</a>}
                  {phone && <a className="btn btn-ghost btn-sm" href={`tel:+${phone}`}><Phone size={14} /> Call</a>}
                  <Link className="btn btn-ghost btn-sm" href={`/jobs/${encodeURIComponent(job.id)}`}><Printer size={14} /> Print job card</Link>
                  {state === 'ready' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus(job, 'open')}><RotateCcw size={14} /> Back in repair</button>}
                  {state === 'billed' && bill && <Link className="btn btn-secondary btn-sm" href={`/sales/invoice/${encodeURIComponent(bill.id)}`}><FileText size={14} /> View bill {bill.id}</Link>}
                  {state !== 'cancelled' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(job)}><Pencil size={14} /> Edit details</button>}
                  {active && <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--color-danger)' }} onClick={() => void cancelJob(job, draft)}><XCircle size={14} /> Cancel job</button>}
                  {state === 'cancelled' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus(job, 'open')}><RotateCcw size={14} /> Reopen</button>}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {editing && (
        <div className="modal-overlay"><div className="modal-box" style={{ maxWidth: 620 }} role="dialog" aria-modal="true" aria-labelledby="job-form-title">
          <form onSubmit={save}>
            <div className="modal-header">
              <h3 id="job-form-title" className="modal-title">{editing === 'new' ? 'New job card' : `Edit ${editing.job_no}`}</h3>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={() => setEditing(null)}>✕</button>
            </div>
            <div className="modal-body flex flex-col gap-3">
              {error && <div className="alert alert-danger" role="alert">{error}</div>}
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="job-customer">Customer *</label>
                  <input id="job-customer" className="form-input" list="job-customers" required autoFocus placeholder="Choose or type a name"
                    value={form.customer} onChange={(event) => chooseCustomer(event.target.value)} disabled={editing !== 'new' && Boolean(editing.invoice_id) && Boolean(bills.get(String(editing.invoice_id)))} />
                  <datalist id="job-customers">{customers.map((customer) => <option key={customer.id} value={customer.name} />)}</datalist>
                </div>
                <div className="form-group"><label className="form-label" htmlFor="job-phone">Phone</label><input id="job-phone" className="form-input" inputMode="tel" placeholder="e.g. 98765 43210" maxLength={20} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></div>
              </div>
              <div className="form-grid-2">
                <div className="form-group"><label className="form-label" htmlFor="job-machine">Machine</label><input id="job-machine" className="form-input" placeholder="e.g. JCB 3DX" maxLength={120} value={form.machine} onChange={(event) => setForm({ ...form, machine: event.target.value })} /></div>
                <div className="form-group"><label className="form-label" htmlFor="job-machine-no">Machine / vehicle no.</label><input id="job-machine-no" className="form-input" placeholder="e.g. PB65 AB 1234" maxLength={60} value={form.machine_no} onChange={(event) => setForm({ ...form, machine_no: event.target.value })} /></div>
              </div>
              <div className="form-grid-2">
                <div className="form-group"><label className="form-label" htmlFor="job-hours">Hour meter reading</label><input id="job-hours" className="form-input" placeholder="e.g. 6540 hrs" maxLength={20} value={form.hour_meter} onChange={(event) => setForm({ ...form, hour_meter: event.target.value })} /></div>
                <div className="form-group"><label className="form-label" htmlFor="job-mechanic">Mechanic</label><input id="job-mechanic" className="form-input" placeholder="Who is working on it" maxLength={60} value={form.mechanic} onChange={(event) => setForm({ ...form, mechanic: event.target.value })} /></div>
              </div>
              <div className="form-group"><label className="form-label" htmlFor="job-complaint">Complaint / work to do</label><textarea id="job-complaint" className="form-input" rows={2} maxLength={500} placeholder="e.g. Hydraulic leak, bucket pin worn" value={form.complaint} onChange={(event) => setForm({ ...form, complaint: event.target.value })} /></div>
              <div className="form-grid-2">
                <div className="form-group"><label className="form-label" htmlFor="job-date">Came in on</label><input id="job-date" type="date" className="form-input" value={form.opened_on} onChange={(event) => setForm({ ...form, opened_on: event.target.value })} /></div>
                <div className="form-group"><label className="form-label" htmlFor="job-promised">Promised for</label><input id="job-promised" type="date" className="form-input" value={form.promised_on} min={form.opened_on} onChange={(event) => setForm({ ...form, promised_on: event.target.value })} /></div>
              </div>
              <div className="form-grid-2">
                <div className="form-group"><label className="form-label" htmlFor="job-estimate">Estimate given (₹)</label><input id="job-estimate" className="form-input" inputMode="decimal" placeholder="Optional" value={form.estimate} onChange={(event) => setForm({ ...form, estimate: event.target.value })} /></div>
                <div className="form-group"><label className="form-label" htmlFor="job-labour">Labour charges (₹)</label><input id="job-labour" className="form-input" inputMode="decimal" placeholder="Added to the bill" value={form.labour} onChange={(event) => setForm({ ...form, labour: event.target.value })} /></div>
              </div>
              {editing !== 'new' && (
                <div className="form-group"><label className="form-label" htmlFor="job-work-done">Work done</label><textarea id="job-work-done" className="form-input" rows={2} maxLength={1000} placeholder="What was repaired or replaced" value={form.work_done} onChange={(event) => setForm({ ...form, work_done: event.target.value })} /></div>
              )}
              <div className="form-group"><label className="form-label" htmlFor="job-notes">Notes</label><textarea id="job-notes" className="form-input" rows={2} maxLength={1000} placeholder="Optional" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : editing === 'new' ? 'Open job card' : 'Save'}</button>
            </div>
          </form>
        </div></div>
      )}
    </div>
  );
}
