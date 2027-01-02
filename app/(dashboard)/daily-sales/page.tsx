'use client';

/**
 * Daily Sales: every sale of the day in one list, and a quick form at the top for a sale with no bill
 * given (the owner, January 2027). The rules are in lib/counter-sale.ts.
 */

import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { FileText, NotebookPen, PackagePlus, Pencil, Trash2, X } from 'lucide-react';
import AddCustomerModal from '@/components/AddCustomerModal';
import PartPicker from '@/components/PartPicker';
import RowMenu from '@/components/RowMenu';
import SummaryLine from '@/components/SummaryLine';
import QuickAddPart from '@/components/sales/QuickAddPart';
import { makeBillFor, saveCounterSale } from '@/lib/client-counter-sale';
import { createPart } from '@/lib/client-inventory';
import { deleteSalesInvoice } from '@/lib/client-sales';
import { COUNTER_GST_PERCENT, counterSaleTotals, isCounterSale, PAID_BY, paidByOf, prepareCounterSale, salesSummary, type PaidBy } from '@/lib/counter-sale';
import { entryLink } from '@/lib/entry-intent';
import { keepEnterInsideForm } from '@/lib/form-keys';
import { invoiceBalanceDue } from '@/lib/invoice-balance';
import { shopDay } from '@/lib/logbook';
import { money, paise } from '@/lib/money';
import { cleanOtherNames } from '@/lib/part-names';
import { oneOffFromTyped, type OneOffItem, type QuickPartInput } from '@/lib/quick-part';
import { addOneOffLine, addPartToLines, partLabeler, partOptionOf } from '@/lib/sale-entry';
import { isCountedSale, namedCustomer, type Customer, type Invoice, type InvoiceItem, type InvoiceLine, type PartOption, type Product } from '@/lib/sales-types';
import { indexProductsById, savedLineLabel } from '@/lib/trade-history';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { usePartPhotos } from '@/lib/usePartPhotos';

const today = () => shopDay(new Date());
const dayBefore = (iso: string) => {
  const day = new Date(`${iso}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
};
const niceDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const gap = { gap: 8, flexWrap: 'wrap' as const };

type Period = 'today' | 'yesterday' | 'month' | 'day';

export default function DailySalesPage() {
  const { rows: products, loading: productsLoading, reload: reloadProducts, update: updateProduct, activeCompany } = useCompanyTable<Product>('products');
  const { rows: customers, create: createCustomer, reload: reloadCustomers } = useCompanyTable<Customer>('customers');
  const { rows: invoices, loading, reload: reloadInvoices } = useCompanyTable<Invoice>('invoices');
  const { rows: invoiceItems, reload: reloadItems } = useCompanyTable<InvoiceItem>('invoice_items');
  const photoFor = usePartPhotos();

  const labelOf = useMemo(() => partLabeler(products), [products]);
  const parts = useMemo(() => products.map((product) => partOptionOf(product, labelOf(product), photoFor(product)?.url ?? null)), [products, labelOf, photoFor]);
  const partByLabel = useMemo(() => new Map(parts.map((part) => [part.value, part])), [parts]);

  // ── The sale being written ────────────────────────────────────────────────
  const [editingId, setEditingId] = useState<string | null>(null);
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [date, setDate] = useState(today);
  const [customerId, setCustomerId] = useState('');
  const [paidBy, setPaidBy] = useState<PaidBy>('cash');
  const [receivedNow, setReceivedNow] = useState('');
  const [newItem, setNewItem] = useState<string | null>(null);
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const form = useRef<HTMLFormElement>(null);

  const saleLines = lines.map((line) => {
    const part = partByLabel.get(line.part);
    return {
      product_id: part?.id ?? null,
      part_number: part?.partNumber ?? line.oneOff?.partNumber ?? '',
      name: part?.name ?? line.oneOff?.name ?? line.part,
      qty: Number(line.qty), unit_price: Number(line.price),
    };
  });
  const { total, gstAmount } = counterSaleTotals(saleLines);
  const customer = customers.find((row) => row.id === customerId);

  // The cursor goes where the next thing is typed: the price of a part that has none saved, else back
  // to the search box for the next item. After the picker has taken the focus back for itself.
  const focusPicker = () => window.setTimeout(() => form.current?.querySelector<HTMLInputElement>('.part-picker input')?.focus(), 0);
  const focusPrice = () => window.setTimeout(() => {
    const prices = form.current?.querySelectorAll<HTMLInputElement>('input[data-price]');
    prices?.[prices.length - 1]?.select();
  }, 0);
  const addPart = (part: PartOption) => {
    const isNew = !lines.some((line) => line.part === part.value);
    setLines((current) => addPartToLines(current, part).lines);
    if (isNew && !part.price) focusPrice();
  };
  const addOneOff = (item: OneOffItem) => {
    setLines((current) => addOneOffLine(current, item).lines);
    if (item.price) focusPicker(); else focusPrice();
  };
  const changeLine = (index: number, patch: Partial<InvoiceLine>) => setLines((current) => current.map((line, at) => at === index ? { ...line, ...patch } : line));
  // Enter after a quantity or price means "next item", as it does on the search box.
  const enterToPicker = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) { event.preventDefault(); focusPicker(); }
  };

  const clearForm = () => {
    setEditingId(null); setLines([]); setDate(today()); setCustomerId(''); setPaidBy('cash'); setReceivedNow(''); setError('');
  };

  const addToStock = async (input: QuickPartInput) => {
    if (!activeCompany) throw new Error('No company is active. Reload the page and try again.');
    const created = await createPart({ companyId: activeCompany.id, ...input }) as unknown as Product;
    await reloadProducts();
    addPart(partOptionOf(created, partLabeler([...products, created])(created), null));
    setNewItem(null);
    focusPicker();
  };
  const rememberName = async (part: PartOption, name: string) => {
    const product = products.find((row) => row.id === part.id);
    if (!product) throw new Error('That part was not found in Stock.');
    await updateProduct(product.id, { other_names: cleanOtherNames([...(product.other_names ?? []), name], product.name) });
  };

  // ── The list ──────────────────────────────────────────────────────────────
  const [period, setPeriod] = useState<Period>('today');
  const [day, setDay] = useState(today);
  const shownDay = period === 'today' ? today() : period === 'yesterday' ? dayBefore(today()) : day;
  const shownMonth = today().slice(0, 7);
  const sales = invoices
    .filter((row) => isCountedSale(row) && (period === 'month' ? row.date.startsWith(shownMonth) : row.date === shownDay))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, undefined, { numeric: true }));
  const summary = salesSummary(sales);
  const itemsOf = (id: string) => invoiceItems.filter((item) => item.invoice_id === id);

  const reloadAll = () => Promise.all([reloadInvoices(), reloadItems(), reloadProducts(), reloadCustomers()]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeCompany || saving) return;
    const sale = { date, customerId: customerId || null, lines: saleLines, paidBy, receivedNow: Number(receivedNow) || 0 };
    const checked = prepareCounterSale(sale, today());
    if (!checked.ok) { setError(checked.error); return; }
    setError(''); setFeedback(''); setSaving(true);
    try {
      const saved = await saveCounterSale(activeCompany.id, editingId, sale);
      await reloadAll();
      setFeedback(`${editingId ? 'Changed' : 'Saved'} ${saved.id}: ₹${money(checked.sale.total)}${checked.sale.paid < checked.sale.total ? `, ₹${money(checked.sale.total - checked.sale.paid)} still to get from ${saved.customer}` : ''}.`);
      // The list shows the day it was written for, so it is there to be seen.
      if (date !== shownDay && period !== 'month') {
        if (date === today()) setPeriod('today'); else { setDay(date); setPeriod('day'); }
      }
      clearForm();
      focusPicker();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'The sale was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const edit = (sale: Invoice) => {
    const byId = indexProductsById(products);
    setEditingId(sale.id);
    setLines(itemsOf(sale.id).map((item) => ({
      part: savedLineLabel(item, byId), qty: Number(item.qty), price: Number(item.unit_price), discount: 0, custom: !item.product_id,
      ...(!item.product_id && item.part_number ? { oneOff: { partNumber: item.part_number, name: item.name } } : {}),
    })));
    setDate(sale.date);
    setCustomerId(customers.find((row) => row.name === sale.customer)?.id ?? '');
    const unpaid = invoiceBalanceDue(sale) > 0;
    setPaidBy(unpaid ? 'later' : paidByOf(sale.mode));
    setReceivedNow(unpaid && Number(sale.paid) > 0 ? String(Number(sale.paid)) : paidByOf(sale.mode) === 'later' ? String(Number(sale.paid)) : '');
    setError(''); setFeedback('');
    form.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // The quick form knows one price per item with GST inside it. A sale given a discount or other GST in
  // Sales is changed there, or saving it here would lose them.
  const editBlocked = (sale: Invoice) => (sale.gst_mode !== 'inclusive' || Number(sale.discount_amount) > 0 || Number(sale.gst_percent) !== COUNTER_GST_PERCENT || itemsOf(sale.id).some((item) => Number(item.discount_amount) > 0)
    ? 'Changed in Sales: edit it there' : undefined);

  const remove = async (sale: Invoice) => {
    if (!activeCompany || !window.confirm(`Delete ${sale.id} (₹${money(Number(sale.total))})? Its parts go back into Stock.`)) return;
    setError(''); setFeedback('');
    try {
      await deleteSalesInvoice(activeCompany.id, sale.id, customers.find((row) => row.name === sale.customer)?.id ?? null);
      await reloadAll();
      if (editingId === sale.id) clearForm();
      setFeedback(`${sale.id} deleted. Its parts are back in Stock.`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'It was not deleted. Try again.');
    }
  };

  // ── Making a bill for a sale ──────────────────────────────────────────────
  const [billing, setBilling] = useState<Invoice | null>(null);
  const [billNumber, setBillNumber] = useState('');
  const [billError, setBillError] = useState('');
  const [makingBill, setMakingBill] = useState(false);
  // The highest plain number used, as a reminder only: bills are also written outside the ERP.
  const lastBill = invoices.reduce((highest, row) => /^\d{1,9}$/.test(row.id) ? Math.max(highest, Number(row.id)) : highest, 0);
  const makeBill = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeCompany || !billing || makingBill) return;
    setBillError(''); setMakingBill(true);
    try {
      const made = await makeBillFor(activeCompany.id, billing.id, billNumber);
      await reloadAll();
      if (editingId === billing.id) clearForm();
      setFeedback(`Bill ${made.id} made for ${billing.id}. It has opened in a new tab, ready to print.`);
      setBilling(null);
      window.open(`/sales/invoice/${encodeURIComponent(made.id)}`, '_blank');
    } catch (problem) {
      setBillError(problem instanceof Error ? problem.message : 'The bill was not made. Try again.');
    } finally {
      setMakingBill(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title flex items-center gap-2"><NotebookPen size={20} aria-hidden="true" /> Daily Sales</h1>
          <p className="page-subtitle">Write down every sale, with a bill or without one.</p>
        </div>
        <Link href={entryLink('sale', 'dailysales')} prefetch={false} className="btn btn-secondary"><FileText size={15} aria-hidden="true" /> Make a bill</Link>
      </div>

      {feedback && <div className="alert alert-success mb-4" role="status">{feedback}</div>}

      <form ref={form} className="card mb-4" onSubmit={save} onKeyDown={(event) => keepEnterInsideForm(event, !saving)} style={{ scrollMarginTop: 80 }} aria-labelledby="quick-sale-title">
        <div className="flex justify-between items-center mb-4" style={gap}>
          <div>
            <h2 id="quick-sale-title" className="card-title">{editingId ? `Change ${editingId}` : 'Sale without a bill'}</h2>
            <p className="text-muted text-sm">Type the price the customer pays. GST is counted inside it.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" disabled={saving} onClick={() => setNewItem('')}><PackagePlus size={14} aria-hidden="true" /> New item</button>
        </div>
        {error && <div className="alert alert-danger mb-4" role="alert">{error}</div>}

        {/* Not before Stock has loaded: a part typed too soon would look like one that is not in it. */}
        {productsLoading && products.length === 0
          ? <p className="text-muted text-sm" role="status">Loading your parts…</p>
          : <PartPicker parts={parts} onPick={addPart} onCreate={setNewItem} onCustom={(typed) => addOneOff(oneOffFromTyped(typed))} customLabel="Only on this sale" onRememberName={rememberName} disabled={saving} autoFocus />}

        {lines.map((line, index) => {
          const part = partByLabel.get(line.part);
          const short = part && Number(line.qty) > part.stock;
          return (
            <div key={`${line.part}-${index}`} className="flex items-center" style={{ ...gap, padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
                  {(part?.partNumber || line.oneOff) && <span className="pn-chip">{part?.partNumber ?? line.oneOff?.partNumber}</span>}
                  <strong>{part?.name ?? line.oneOff?.name ?? line.part}</strong>
                </div>
                <div className={`text-sm ${short ? 'text-warning' : 'text-muted'}`}>
                  {part ? `${part.stock} in stock${short ? ': this takes it below zero' : ''}` : 'Not in Stock, so no stock moves'}
                </div>
              </div>
              <label className="text-muted text-sm flex items-center gap-2">Qty
                <input type="number" inputMode="decimal" min="0" step="any" className="form-input" style={{ width: 78, textAlign: 'right' }} aria-label={`Quantity of item ${index + 1}`} value={line.qty || ''} onKeyDown={enterToPicker} onChange={(event) => changeLine(index, { qty: Number(event.target.value) })} />
              </label>
              <label className="text-muted text-sm flex items-center gap-2">Price each (₹)
                <input data-price type="number" inputMode="decimal" min="0" step="any" className="form-input" style={{ width: 118, textAlign: 'right' }} aria-label={`Price of item ${index + 1}`} value={line.price || ''} onKeyDown={enterToPicker} onChange={(event) => changeLine(index, { price: Number(event.target.value) })} />
              </label>
              <strong style={{ minWidth: 92, textAlign: 'right' }}>₹{paise((Number(line.qty) || 0) * (Number(line.price) || 0))}</strong>
              <button type="button" className="btn btn-ghost btn-sm text-danger" aria-label={`Remove item ${index + 1}`} title="Remove" disabled={saving} onClick={() => setLines((current) => current.filter((_, at) => at !== index))}><X size={15} /></button>
            </div>
          );
        })}

        <div className="flex items-end mt-4" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div className="form-group" style={{ flex: '1 1 260px' }}>
            <label className="form-label" htmlFor="quick-sale-customer">Customer {paidBy !== 'later' && <span className="text-muted" style={{ fontWeight: 400 }}>(optional)</span>}</label>
            <div className="flex gap-2">
              <select id="quick-sale-customer" className="form-input form-select" style={{ minWidth: 0 }} value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
                <option value="">No name</option>
                {customers.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </select>
              <button type="button" className="btn btn-secondary btn-sm" aria-label="New customer" disabled={saving} onClick={() => setAddingCustomer(true)}>+ New</button>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="quick-sale-date">Date</label>
            <input id="quick-sale-date" type="date" required max={today()} className="form-input" value={date} onChange={(event) => setDate(event.target.value)} />
          </div>
          <div className="form-group">
            <span className="form-label" id="quick-sale-paid">How was it paid?</span>
            <div className="flex" style={gap} role="group" aria-labelledby="quick-sale-paid">
              {PAID_BY.map((way) => <button key={way.value} type="button" aria-pressed={paidBy === way.value} className={`btn ${paidBy === way.value ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setPaidBy(way.value)}>{way.label}</button>)}
            </div>
          </div>
          {paidBy === 'later' && (
            <div className="form-group">
              <label className="form-label" htmlFor="quick-sale-received">Received now (₹)</label>
              <input id="quick-sale-received" type="number" inputMode="decimal" min="0" step="any" className="form-input" style={{ width: 130 }} placeholder="0" value={receivedNow} onChange={(event) => setReceivedNow(event.target.value)} />
            </div>
          )}
        </div>
        {customer?.gstin && <p className="text-warning text-sm mt-2">{customer.name} has a GST number, so they will need a bill. Use Make a bill above.</p>}

        <div className="flex justify-between items-center mt-4" style={gap}>
          <div><span className="text-muted">Total </span><strong className="invoice-total">₹{paise(total)}</strong>{total > 0 && <span className="text-muted text-sm"> (GST inside: ₹{paise(gstAmount)})</span>}</div>
          <div className="flex gap-2">
            {(editingId || lines.length > 0) && <button type="button" className="btn btn-secondary" disabled={saving} onClick={clearForm}>{editingId ? 'Cancel' : 'Clear'}</button>}
            <button type="submit" className="btn btn-primary" disabled={saving || lines.length === 0}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Save sale'}</button>
          </div>
        </div>
      </form>

      <section className="card" aria-labelledby="sales-list-title">
        <div className="flex justify-between items-center mb-4" style={gap}>
          <h2 id="sales-list-title" className="card-title">{period === 'month' ? 'This month' : niceDay(shownDay)}</h2>
          <div className="flex items-center" style={gap} role="group" aria-label="Which sales to show">
            {([['today', 'Today'], ['yesterday', 'Yesterday'], ['month', 'This month']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={period === value} className={`btn btn-sm ${period === value ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setPeriod(value)}>{label}</button>)}
            <input type="date" className="form-input" style={{ width: 'auto' }} aria-label="Show another day" max={today()} value={period === 'month' ? '' : shownDay} onChange={(event) => { if (event.target.value) { setDay(event.target.value); setPeriod('day'); } }} />
          </div>
        </div>
        <SummaryLine facts={[
          { value: `₹${money(summary.total)}`, label: `sold in ${summary.count} ${summary.count === 1 ? 'sale' : 'sales'}` },
          ...(summary.due > 0 ? [{ value: `₹${money(summary.due)}`, label: 'still to get', tone: 'bad' as const }] : []),
          { value: `₹${money(summary.withBill.total)}`, label: `with a bill (${summary.withBill.count})` },
          { value: `₹${money(summary.noBill.total)}`, label: `without a bill (${summary.noBill.count})` },
        ]} />
        {summary.noBill.cash + summary.noBill.upi > 0 && <p className="text-muted text-sm" style={{ marginTop: 4 }}>Taken on sales without a bill: ₹{money(summary.noBill.cash)} in cash, ₹{money(summary.noBill.upi)} by UPI / bank.</p>}
        <div style={{ height: 12 }} />

        {sales.length === 0 && <div className="empty-state"><p className="empty-state-title">{loading ? 'Loading sales…' : 'No sales written yet'}</p>{!loading && <p className="empty-state-desc">A sale appears here as soon as it is saved.</p>}</div>}
        {sales.map((sale) => {
          const noBill = isCounterSale(sale.id);
          const due = invoiceBalanceDue(sale);
          return (
            <div key={sale.id} className="flex items-center" style={{ ...gap, padding: '12px 0', borderTop: '1px solid var(--line)' }} data-testid="sale-row">
              <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
                  <span className="pn-chip">{sale.id}</span>
                  <span className={`badge ${noBill ? 'badge-muted' : 'badge-info'}`}>{noBill ? 'No bill' : 'Bill'}</span>
                  {namedCustomer(sale.customer) && <strong>{sale.customer}</strong>}
                  {period === 'month' && <span className="text-muted text-sm">{niceDay(sale.date)}</span>}
                </div>
                <div className="text-muted text-sm" style={{ marginTop: 3 }}>{itemsOf(sale.id).map((item) => `${item.name} × ${money(Number(item.qty))}`).join(', ') || '—'}</div>
              </div>
              <div style={{ textAlign: 'right', minWidth: 110 }}>
                <strong>₹{money(Number(sale.total))}</strong>
                <div className={`text-sm ${due > 0 ? 'text-danger' : 'text-muted'}`}>{due > 0 ? `₹${money(due)} to get` : noBill && paidByOf(sale.mode) !== 'later' ? PAID_BY.find((way) => way.value === paidByOf(sale.mode))?.label : 'Paid'}</div>
              </div>
              <div className="flex items-center gap-1">
                {noBill ? <>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setBilling(sale); setBillNumber(''); setBillError(''); }}>Make bill</button>
                  <RowMenu label={`More for ${sale.id}`} items={[
                    { label: 'Edit', icon: <Pencil size={15} />, onSelect: () => edit(sale), disabledReason: editBlocked(sale) },
                    { label: 'Delete', icon: <Trash2 size={15} />, onSelect: () => void remove(sale), danger: true },
                  ]} />
                </> : <a className="btn btn-ghost btn-sm" href={`/sales/invoice/${encodeURIComponent(sale.id)}`} target="_blank" rel="noopener noreferrer">View bill</a>}
              </div>
            </div>
          );
        })}
        <p className="text-muted text-sm mt-4">Sales without a bill count in your stock, profit and GST like any other. GST rules ask for a bill on a sale of ₹200 or more.</p>
      </section>

      {/* Outside the sale's <form>, so their own Enter never saves the sale. */}
      {newItem !== null && (
        <QuickAddPart
          typed={newItem} paper="sale" existing={parts}
          known={parts.map((part) => ({ name: part.name, category: part.category, hsn_code: part.hsn }))}
          categories={[...new Set(parts.map((part) => (part.category ?? '').trim()).filter(Boolean))].sort()}
          onSave={addToStock}
          onOneOff={(item) => { setNewItem(null); addOneOff(item); }}
          onClose={() => { setNewItem(null); focusPicker(); }}
        />
      )}
      {addingCustomer && (
        <AddCustomerModal existingCustomers={customers} onClose={() => setAddingCustomer(false)} onSave={createCustomer} onCreated={(made) => { setCustomerId(made.id); setAddingCustomer(false); }} />
      )}
      {billing && (
        <div className="modal-overlay"><div className="modal-box" style={{ maxWidth: '420px' }} role="dialog" aria-modal="true" aria-labelledby="make-bill-title">
          <form onSubmit={makeBill}>
            <div className="modal-header"><h3 id="make-bill-title" className="modal-title">Make a bill for {billing.id}</h3><button type="button" className="btn btn-ghost btn-sm" aria-label="Close" disabled={makingBill} onClick={() => setBilling(null)}>✕</button></div>
            <div className="modal-body flex flex-col gap-4">
              {billError && <div className="alert alert-danger" role="alert">{billError}</div>}
              <div className="form-group">
                <label className="form-label" htmlFor="make-bill-number">Bill number</label>
                <input id="make-bill-number" className="form-input" required autoFocus autoComplete="off" maxLength={16} value={billNumber} onChange={(event) => setBillNumber(event.target.value.toUpperCase())} />
                {lastBill > 0 && <small className="text-muted">The highest bill number in the ERP is {lastBill}.</small>}
              </div>
            </div>
            <div className="modal-footer"><button type="button" className="btn btn-secondary" disabled={makingBill} onClick={() => setBilling(null)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={makingBill}>{makingBill ? 'Making…' : 'Make the bill'}</button></div>
          </form>
        </div></div>
      )}
    </div>
  );
}
