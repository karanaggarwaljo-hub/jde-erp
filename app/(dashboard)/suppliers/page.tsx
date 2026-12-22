'use client';

import { Fragment, FormEvent, useMemo, useState } from 'react';
import GstinCheck from '@/components/GstinCheck';
import { Plus, Search, Phone, Mail, Sparkles, Truck, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import SummaryLine from '@/components/SummaryLine';
import { money, wholeMoney } from '@/lib/money';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { useEntryIntent } from '@/lib/use-entry-intent';
import { keepEnterInsideForm, SAVE_SHORTCUT_HINT } from '@/lib/form-keys';
import PaymentReminderModal from '@/components/PaymentReminderModal';
import PaySupplierDialog, { type SupplierPaid } from '@/components/money/PaySupplierDialog';
import SupplierBillsDialog from '@/components/suppliers/SupplierBillsDialog';

type Supplier = { id: string; company_id: string; name: string; category: string; phone: string; email: string; gstin: string; terms: number; balance: number };
type PurchaseOrder = { id: string; supplier: string; date: string; total: number; paid: number; status: string; items?: number; supplier_invoice_no?: string | null; supplier_invoice_date?: string | null; gst_amount?: number | null };

type LedgerFilter = 'all' | 'balance' | 'settled';

/** Suggestions only: a category is typed freely (the owner could not add his own when this was a
 *  fixed list of six). The categories already given to suppliers are suggested too. */
const SUGGESTED_CATEGORIES = ['JCB parts', 'Hydraulics', 'Engine', 'Transmission', 'Axle', 'Pins & bushes', 'Seals', 'Bearings', 'Filters', 'Oils & lubricants', 'Electrical', 'Brakes', 'Hardware', 'Tyres', 'Attachments', 'General'];
const emptySupplierForm = () => ({ name: '', category: '', phone: '', email: '', gstin: '', terms: 30 });

const PAGE_SIZE = 12;

// Categorical hues only, and never green / amber / rose: on this screen those three already mean
// settled / outstanding, and a category dot must not borrow that meaning.
const CATEGORY_CHIP_COLORS = [
  'var(--chart-blue)',
  'var(--chart-teal)',
  'var(--chart-violet)',
  'var(--chart-orange)',
  'var(--chart-pink)',
];

// Same category always gets the same dot, without storing anything — a reading aid, not data.
const categoryChipColor = (category: string) => {
  let hash = 0;
  for (let i = 0; i < category.length; i += 1) hash = (hash * 31 + category.charCodeAt(i)) % 100003;
  return CATEGORY_CHIP_COLORS[hash % CATEGORY_CHIP_COLORS.length];
};

// Forms the Day Book's Record tiles can open on arrival (see lib/entry-intent.ts).
const SUPPLIER_ENTRY_KINDS = ['payment'] as const;

export default function SuppliersPage() {
  const { rows: suppliers, loading, create, update, reload: reloadSuppliers, activeCompany } = useCompanyTable<Supplier>('suppliers');
  const { rows: purchaseOrders, reload: reloadPurchaseOrders } = useCompanyTable<PurchaseOrder>('purchase_orders');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  // The payment window: open for one supplier (their Pay button), or open asking which ('' — from
  // Home's or the Day Book's "Pay a supplier"). See components/money/PaySupplierDialog.tsx.
  const [paying, setPaying] = useState<string | null>(null);
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [supplierError, setSupplierError] = useState('');
  const [reminderSupplier, setReminderSupplier] = useState<Supplier | null>(null);
  // The supplier whose bills are open in a window (clicking a supplier's name).
  const [billsSupplier, setBillsSupplier] = useState<Supplier | null>(null);
  const [feedback, setFeedback] = useState('');
  const [paymentWarning, setPaymentWarning] = useState('');
  const [form, setForm] = useState(emptySupplierForm);
  // The supplier being edited, or null when adding one. Its name stays as it is: purchases and
  // payments are filed under it.
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const categoryChoices = Array.from(new Set([
    ...suppliers.map((supplier) => (supplier.category ?? '').trim()).filter(Boolean),
    ...SUGGESTED_CATEGORIES,
  ])).sort((a, b) => a.localeCompare(b));
  const openAddSupplier = () => { setEditingSupplier(null); setForm(emptySupplierForm()); setSupplierError(''); setShowModal(true); };
  const openEditSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setForm({ name: supplier.name, category: supplier.category ?? '', phone: supplier.phone ?? '', email: supplier.email ?? '', gstin: supplier.gstin ?? '', terms: Number(supplier.terms) || 0 });
    setSupplierError('');
    setShowModal(true);
  };
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [page, setPage] = useState(1);

  function overdueContext(supplierName: string): string {
    const overdue = purchaseOrders
      .filter((po) => po.supplier === supplierName && po.status === 'received' && Number(po.total) > Number(po.paid))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (overdue.length === 0) return '';
    return `${overdue.length} unpaid purchase order${overdue.length > 1 ? 's' : ''}, oldest ${overdue[0].id} dated ${overdue[0].date}.`;
  }

  const filteredSuppliers = suppliers.filter((supplier) => {
    const query = search.toLowerCase();
    return (
      supplier.name.toLowerCase().includes(query) ||
      (supplier.category ?? '').toLowerCase().includes(query) ||
      (supplier.phone ?? '').toLowerCase().includes(query) ||
      (supplier.email ?? '').toLowerCase().includes(query) ||
      (supplier.gstin ?? '').toLowerCase().includes(query)
    );
  });

  const saveSupplier = async (event: FormEvent) => {
    event.preventDefault();
    if (savingSupplier) return;
    setSupplierError('');
    setSavingSupplier(true);
    const cleaned = { ...form, name: form.name.trim(), category: form.category.trim().replace(/\s+/g, ' ').slice(0, 60), phone: form.phone.trim(), email: form.email.trim(), gstin: form.gstin.trim() };
    try {
      if (editingSupplier) {
        // The name is not sent: it is what purchases and payments are filed under.
        const { name: _name, ...details } = cleaned;
        void _name;
        await update(editingSupplier.id, details);
        setFeedback(`${editingSupplier.name} updated.`);
      } else {
        if (suppliers.some((supplier) => supplier.name.trim().toLowerCase() === cleaned.name.toLowerCase())) {
          setSupplierError(`${cleaned.name} is already in your suppliers. Use Edit on that supplier instead.`);
          return;
        }
        await create({ ...cleaned, balance: 0 });
        setFeedback(`${cleaned.name} added to the supplier directory.`);
      }
      setShowModal(false);
      setEditingSupplier(null);
      setForm(emptySupplierForm());
    } catch (error) {
      setSupplierError(error instanceof Error ? error.message : editingSupplier ? 'Failed to save this supplier.' : 'Failed to add this supplier.');
    } finally {
      setSavingSupplier(false);
    }
  };

  const openPayment = (supplier: Supplier) => setPaying(supplier.id);

  // Saved: the window has already written the payment (and any cheques) in one go.
  const paymentDone = async (paid: SupplierPaid) => {
    setPaying(null);
    setPaymentWarning(paid.warning ?? '');
    await Promise.all([reloadSuppliers(), reloadPurchaseOrders()]);
    if (paid.warning) { setFeedback(''); return; }
    setFeedback(
      `₹${paid.amount.toLocaleString('en-IN')} paid to ${paid.supplierName}` +
        (paid.cheques > 0 ? ` with ${paid.cheques} ${paid.cheques === 1 ? 'cheque' : 'cheques'}, now in the Cheques list` : '') +
        (paid.ordersPaid > 0 ? `, against ${paid.ordersPaid} purchase order${paid.ordersPaid > 1 ? 's' : ''}.` : '.'),
    );
    finishEntry();
  };

  // How many purchase orders this vendor still has open. Counted with exactly the same test the
  // payment flow above uses, off orders this page already loads — nothing estimated.
  const unpaidOrderCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const po of purchaseOrders) {
      if (po.status === 'received' && Number(po.total) > Number(po.paid)) counts.set(po.supplier, (counts.get(po.supplier) ?? 0) + 1);
    }
    return counts;
  }, [purchaseOrders]);

  const balanceOf = (supplier: Supplier) => Number(supplier.balance) || 0;

  // Headline figures — a straight roll-up of the supplier rows this page already loaded. There is
  // no month-on-month movement here because the page holds no historical series to compare with.
  const owing = suppliers.filter((supplier) => balanceOf(supplier) > 0);
  // For the title line: what is owed, and apart from it what was paid in advance. Netted together,
  // an advance to one supplier would hide a debt to another.
  const youOwe = suppliers.reduce((sum, supplier) => sum + Math.max(0, balanceOf(supplier)), 0);
  const paidAhead = suppliers.reduce((sum, supplier) => sum + Math.max(0, -balanceOf(supplier)), 0);
  const largestCreditor = owing.reduce<Supplier | null>(
    (top, supplier) => (!top || balanceOf(supplier) > balanceOf(top) ? supplier : top),
    null,
  );

  const selectFilter = (next: LedgerFilter) => {
    setFilter(next);
    setPage(1);
  };

  // Arriving from Home's or the Day Book's "Pay a supplier" opens the payment window straight away,
  // asking which supplier. Saving it brings the owner back to where they came from.
  const { finishEntry } = useEntryIntent(SUPPLIER_ENTRY_KINDS, () => {
    selectFilter('balance');
    setPaying('');
  });

  // Tab counts are taken from the search result rather than the whole directory, so the number on
  // a tab is always exactly how many rows clicking it will show.
  const searchedOwing = filteredSuppliers.filter((supplier) => balanceOf(supplier) > 0);
  const searchedSettled = filteredSuppliers.filter((supplier) => balanceOf(supplier) <= 0);
  const filtered = filter === 'balance' ? searchedOwing : filter === 'settled' ? searchedSettled : filteredSuppliers;

  // Paging is clamped rather than reset by an effect: paying off the last vendor on page 3 lands
  // the view on the new last page instead of showing an empty table.
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const firstIndex = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(firstIndex, firstIndex + PAGE_SIZE);
  const pagePayable = visible.reduce((sum, supplier) => sum + balanceOf(supplier), 0);
  const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1).filter(
    (number) => number === 1 || number === totalPages || Math.abs(number - currentPage) <= 1,
  );

  return <div>
    <div className="page-header">
      <div>
        <h1 className="page-title">Suppliers</h1>
        {/* The headline figures, as one line where three number boxes and a warning strip used to be. */}
        {suppliers.length > 0 ? (
          <SummaryLine facts={[
            { value: String(suppliers.length), label: suppliers.length === 1 ? 'supplier' : 'suppliers' },
            { value: `₹${wholeMoney(youOwe)}`, label: 'to pay', tone: youOwe > 0 ? 'warn' : 'good', hint: 'What you owe suppliers, added up' },
            ...(paidAhead > 0 ? [{ value: `₹${wholeMoney(paidAhead)}`, label: 'paid ahead', hint: 'Suppliers you have paid more than they billed' }] : []),
            ...(owing.length > 0 ? [{
              value: String(owing.length),
              label: owing.length === 1 ? 'is waiting to be paid' : 'are waiting to be paid',
              hint: largestCreditor ? `Most: ${largestCreditor.name}, ₹${money(balanceOf(largestCreditor))}` : undefined,
            }] : []),
          ]} />
        ) : (
          <p className="page-subtitle">The companies you buy parts from, and what you owe each one</p>
        )}
      </div>
      <button className="btn btn-primary" onClick={openAddSupplier}><Plus size={16} /> Add a supplier</button>
    </div>

    {feedback && <div className="alert alert-success mb-4" role="status">{feedback}</div>}
    {paymentWarning && <div className="alert alert-warning mb-4" role="alert">{paymentWarning}</div>}

    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div className="tbl-toolbar">
        <div className="tbl-toolbar-title">
          <strong>All suppliers</strong>
          <small>What you owe each one, their credit terms and how to reach them</small>
        </div>
        <div className="tbl-tools">
          <div className="tabs" role="tablist" aria-label="Filter suppliers">
            <button type="button" role="tab" aria-selected={filter === 'all'} className={`tab ${filter === 'all' ? 'active' : ''}`} onClick={() => selectFilter('all')}>
              All <span className="tab-count">{filteredSuppliers.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={filter === 'balance'} className={`tab ${filter === 'balance' ? 'active' : ''}`} onClick={() => selectFilter('balance')}>
              With balance <span className="tab-count">{searchedOwing.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={filter === 'settled'} className={`tab ${filter === 'settled' ? 'active' : ''}`} onClick={() => selectFilter('settled')}>
              Settled <span className="tab-count">{searchedSettled.length}</span>
            </button>
          </div>

          <div className="search-bar" style={{ minWidth: '240px' }}>
            <Search className="search-bar-icon" size={16} />
            <input
              type="text"
              placeholder="Search by name, phone, email, GSTIN..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
        </div>
      </div>

      {suppliers.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon"><Truck size={22} /></div>
          <div className="empty-state-title">{loading ? 'Loading suppliers…' : 'No suppliers yet'}</div>
          <p className="empty-state-desc">
            {loading ? 'Fetching suppliers for the active company.' : 'Add your first supplier to get started.'}
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-title">Nothing in this view</div>
          <p className="empty-state-desc">
            {search
              ? 'No supplier matches this search in the selected tab.'
              : filter === 'balance'
                ? 'No supplier is carrying a balance right now.'
                : 'Every supplier on file is carrying a balance.'}
          </p>
        </div>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table className="erp-table" style={{ minWidth: '1040px' }}>
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Contact</th>
                  <th>GSTIN</th>
                  <th>Category</th>
                  <th>Terms</th>
                  <th className="text-right" style={{ textAlign: 'right' }}>Payable</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((supplier) => {
                  const balance = balanceOf(supplier);
                  const openOrders = unpaidOrderCount.get(supplier.name) ?? 0;
                  return (
                    <tr key={supplier.id}>
                      <td>
                        <button type="button" className="supplier-name-link" title={`See all bills from ${supplier.name}`}
                          aria-label={`See all bills from ${supplier.name}`} onClick={() => setBillsSupplier(supplier)}>{supplier.name}</button>
                      </td>
                      <td>
                        <div className="directory-details">
                          <div className="flex items-center gap-2"><Phone size={13} /><span>{supplier.phone || 'No phone'}</span></div>
                          <div className="flex items-center gap-2"><Mail size={13} /><span className="truncate" style={{ maxWidth: '190px' }}>{supplier.email || 'No email'}</span></div>
                        </div>
                      </td>
                      <td>
                        <GstinCheck gstin={supplier.gstin} />
                      </td>
                      <td>
                        {supplier.category
                          ? <span className="brand-chip" style={{ '--brand-chip-color': categoryChipColor(supplier.category) } as React.CSSProperties}>{supplier.category}</span>
                          : <span className="text-muted text-sm">—</span>}
                      </td>
                      <td><span className="badge badge-muted">{supplier.terms} days</span></td>
                      <td className="text-right">
                        {balance > 0 ? (
                          <>
                            <strong>₹{balance.toLocaleString()}</strong>
                            {openOrders > 0 && (
                              <div className="text-muted text-sm">{openOrders} unpaid order{openOrders > 1 ? 's' : ''}</div>
                            )}
                          </>
                        ) : (
                          <span className="text-muted">₹0</span>
                        )}
                      </td>
                      <td>
                        {balance > 0
                          ? <span className="badge badge-warning">Outstanding</span>
                          : <span className="badge badge-success">Settled</span>}
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <button className="btn btn-secondary btn-sm" disabled={!supplier.balance} onClick={() => openPayment(supplier)}>Pay</button>
                          <button className="btn btn-ghost btn-sm" aria-label={`Edit ${supplier.name}`} title="Edit this supplier" onClick={() => openEditSupplier(supplier)}><Pencil size={14} /> Edit</button>
                          <button className="btn btn-ghost btn-sm" aria-label={`Draft payment follow-up for ${supplier.name}`} title="Draft a payment follow-up message" disabled={!supplier.balance} onClick={() => setReminderSupplier(supplier)}><Sparkles size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pager">
            <div className="pager-info">
              Showing <strong>{firstIndex + 1}–{firstIndex + visible.length}</strong> of <strong>{filtered.length}</strong> suppliers
              {pagePayable > 0 && <> · <strong>₹{pagePayable.toLocaleString()}</strong> payable on this page</>}
            </div>
            {totalPages > 1 && (
              <div className="pager-controls">
                <button type="button" className="pager-btn" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={15} /></button>
                {pageNumbers.map((number, index) => (
                  <Fragment key={number}>
                    {index > 0 && number - pageNumbers[index - 1] > 1 && <span className="pager-info">…</span>}
                    <button type="button" className={`pager-btn ${number === currentPage ? 'active' : ''}`} aria-current={number === currentPage ? 'page' : undefined} onClick={() => setPage(number)}>{number}</button>
                  </Fragment>
                ))}
                <button type="button" className="pager-btn" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={15} /></button>
              </div>
            )}
          </div>
        </>
      )}
    </div>

    {showModal && <div className="modal-overlay"><div className="modal-box" role="dialog" aria-modal="true" aria-labelledby="supplier-modal-title"><form onSubmit={saveSupplier} onKeyDown={(event) => keepEnterInsideForm(event, !savingSupplier)}>
      <div className="modal-header"><h3 id="supplier-modal-title" className="modal-title">{editingSupplier ? `Edit ${editingSupplier.name}` : 'Add Supplier Profile'}</h3><button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={() => setShowModal(false)}>✕</button></div>
      <div className="modal-body flex flex-col gap-4"><div className="form-group"><label className="form-label">Supplier Company Name *</label><input className="form-input" required value={form.name} disabled={Boolean(editingSupplier)} onChange={(event) => setForm({ ...form, name: event.target.value })} />{editingSupplier && <span className="text-muted text-sm">The name stays as it is: purchases and payments are filed under it.</span>}</div>
        <div className="form-grid-2"><div className="form-group"><label className="form-label" htmlFor="supplier-category">Category</label><input id="supplier-category" className="form-input" list="supplier-category-options" maxLength={60} placeholder="Type or choose, e.g. Hydraulics" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /><datalist id="supplier-category-options">{categoryChoices.map((c) => <option key={c} value={c} />)}</datalist></div><div className="form-group"><label className="form-label">Credit Terms (Days)</label><input type="number" min="0" className="form-input" value={form.terms} onChange={(event) => setForm({ ...form, terms: Number(event.target.value) })} /></div></div>
        <div className="form-grid-2"><div className="form-group"><label className="form-label">Phone</label><input className="form-input" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></div><div className="form-group"><label className="form-label">Email</label><input type="email" className="form-input" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></div></div>
        <div className="form-group"><label className="form-label" htmlFor="supplier-gstin">GSTIN</label><input id="supplier-gstin" className="form-input" maxLength={20} value={form.gstin} onChange={(event) => setForm({ ...form, gstin: event.target.value.toUpperCase() })} /><GstinCheck gstin={form.gstin} variant="field" /></div>
        {supplierError && <p className="form-error" role="alert">{supplierError}</p>}
      </div><div className="modal-footer"><span className="text-muted text-sm" style={{ marginRight: 'auto' }}>{SAVE_SHORTCUT_HINT}</span><button type="button" className="btn btn-secondary" disabled={savingSupplier} onClick={() => setShowModal(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={savingSupplier}>{savingSupplier ? 'Saving…' : editingSupplier ? 'Save changes' : 'Save Supplier'}</button></div>
    </form></div></div>}

    {paying !== null && activeCompany && (
      <PaySupplierDialog
        key={activeCompany.id}
        companyId={activeCompany.id}
        suppliers={suppliers}
        supplierId={paying || undefined}
        onClose={() => setPaying(null)}
        onPaid={(paid) => { void paymentDone(paid); }}
      />
    )}

    {billsSupplier && activeCompany && (
      <SupplierBillsDialog
        companyId={activeCompany.id}
        supplier={suppliers.find((s) => s.id === billsSupplier.id) ?? billsSupplier}
        purchases={purchaseOrders}
        onClose={() => setBillsSupplier(null)}
        onPay={() => { const id = billsSupplier.id; setBillsSupplier(null); setPaying(id); }}
      />
    )}

    {reminderSupplier && (
      <PaymentReminderModal
        direction="payable"
        name={reminderSupplier.name}
        balance={reminderSupplier.balance}
        context={overdueContext(reminderSupplier.name)}
        onClose={() => setReminderSupplier(null)}
      />
    )}
  </div>;
}
