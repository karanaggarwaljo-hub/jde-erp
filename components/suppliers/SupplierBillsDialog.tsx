'use client';

/**
 * Every bill of one supplier, opened by clicking the supplier on the Suppliers page. The owner
 * (December 2026): "when I click on the supplier a window opens in which I can see all the bills of
 * that particular supplier". Each bill shows its date, the supplier's bill number, what it came to,
 * what is paid and what is still owed; its parts open below it, and its scanned bill opens in a new
 * tab where one was kept. Rules: lib/supplier-bills.ts.
 */

import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FileText, ReceiptText } from 'lucide-react';
import { money, wholeMoney } from '@/lib/money';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { BILL_STATE_LABEL, billTotals, supplierBills, type SupplierPurchase } from '@/lib/supplier-bills';

type PoItem = { id: string; po_id: string; part_number: string; name: string; qty: number | string; unit_cost: number | string; line_total: number | string };
type KeptBill = { inDrive: boolean; fileName: string };

const STATE_CLASS = { paid: 'badge-success', part: 'badge-warning', unpaid: 'badge-danger', not_received: 'badge-muted' } as const;

const shortDate = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '—';
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export default function SupplierBillsDialog({ companyId, supplier, purchases, onClose, onPay }: {
  companyId: string;
  supplier: { name: string; gstin?: string | null; phone?: string | null; balance?: number | string | null };
  purchases: readonly SupplierPurchase[];
  onClose: () => void;
  /** Opens the payment window for this supplier. */
  onPay?: () => void;
}) {
  const { rows: poItems } = useCompanyTable<PoItem>('po_items');
  const bills = useMemo(() => supplierBills(purchases, supplier.name), [purchases, supplier.name]);
  const totals = billTotals(bills);
  const [open, setOpen] = useState<string | null>(null);
  const [kept, setKept] = useState<Record<string, KeptBill>>({});

  // Which purchases have their supplier bill kept as a file (a scan or an attached photo or PDF).
  useEffect(() => {
    let alive = true;
    fetch(`/api/purchases/bill?companyId=${encodeURIComponent(companyId)}&list=1`)
      .then((response) => (response.ok ? response.json() : {}))
      .then((data) => { if (alive && data && typeof data === 'object') setKept(data as Record<string, KeptBill>); })
      .catch(() => {});
    return () => { alive = false; };
  }, [companyId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const itemsOf = (purchaseId: string) => poItems.filter((item) => item.po_id === purchaseId);
  const payable = Number(supplier.balance) || 0;

  return (
    <div className="modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth: '980px', width: '100%' }} role="dialog" aria-modal="true" aria-labelledby="supplier-bills-title">
        <div className="modal-header">
          <div style={{ minWidth: 0 }}>
            <h3 id="supplier-bills-title" className="modal-title flex items-center gap-2"><ReceiptText size={18} aria-hidden="true" /> {supplier.name}</h3>
            <div className="text-muted text-sm" style={{ marginTop: 3 }}>
              {[supplier.gstin ? `GSTIN ${supplier.gstin}` : '', supplier.phone || ''].filter(Boolean).join(' · ') || 'All bills from this supplier'}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body flex flex-col gap-4">
          <div className="supplier-bills-summary" data-testid="supplier-bills-summary">
            <div><span>Bills</span><strong>{totals.count}</strong></div>
            <div><span>Bought</span><strong>₹{wholeMoney(totals.total)}</strong></div>
            <div><span>Paid</span><strong>₹{wholeMoney(totals.paid)}</strong></div>
            <div><span>Still to pay</span><strong className={totals.due > 0 ? 'text-warning' : ''}>₹{wholeMoney(totals.due)}</strong>
              {totals.unpaid > 0 && <small>{totals.unpaid} {totals.unpaid === 1 ? 'bill' : 'bills'}</small>}</div>
          </div>
          {Math.abs(payable - totals.due) > 1 && (
            <p className="text-muted text-sm" style={{ margin: 0 }}>
              The supplier&apos;s account shows ₹{wholeMoney(payable)} payable now: returns, advances and payments not tied to one bill are counted there.
            </p>
          )}

          {bills.length === 0 ? (
            <div className="empty-state"><p className="empty-state-title">No bills from {supplier.name} yet</p>
              <p className="empty-state-desc">Purchases recorded from this supplier show here.</p></div>
          ) : (
            <>
            <div className="table-wrap supplier-bills-table" style={{ overflowX: 'auto' }}>
              <table className="erp-table" style={{ minWidth: 760 }}>
                <thead>
                  <tr>
                    <th style={{ width: 28 }} aria-label="Parts" />
                    <th>Date</th><th>Purchase</th><th>Supplier&apos;s bill no.</th>
                    <th className="text-right">Amount</th><th className="text-right">Paid</th><th className="text-right">To pay</th>
                    <th>Status</th><th>Bill</th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map((bill) => {
                    const lines = itemsOf(bill.id);
                    const isOpen = open === bill.id;
                    return (
                      <Fragment key={bill.id}>
                        <tr data-testid="supplier-bill-row" className="supplier-bill-row" onClick={() => setOpen(isOpen ? null : bill.id)} style={{ cursor: 'pointer' }}>
                          <td>
                            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: 2 }} aria-expanded={isOpen}
                              aria-label={`${isOpen ? 'Hide' : 'Show'} the parts of ${bill.id}`} onClick={(event) => { event.stopPropagation(); setOpen(isOpen ? null : bill.id); }}>
                              {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            </button>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>{shortDate(bill.date)}</td>
                          <td><span className="pn-chip">{bill.id}</span></td>
                          <td>{bill.billNo ? <strong>{bill.billNo}</strong> : <span className="text-muted">—</span>}
                            {bill.billDate && bill.billDate !== bill.date && <div className="text-muted text-sm">dated {shortDate(bill.billDate)}</div>}</td>
                          <td className="text-right font-semibold">₹{money(bill.total)}</td>
                          <td className="text-right">₹{money(bill.paid)}</td>
                          <td className="text-right font-semibold">{bill.due > 0 ? `₹${money(bill.due)}` : '—'}</td>
                          <td><span className={`badge ${STATE_CLASS[bill.state]}`}>{BILL_STATE_LABEL[bill.state]}</span></td>
                          <td onClick={(event) => event.stopPropagation()}>
                            {kept[bill.id] ? (
                              <a className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" aria-label={`Open the supplier bill of ${bill.id}`}
                                href={`/api/purchases/bill?companyId=${encodeURIComponent(companyId)}&purchaseId=${encodeURIComponent(bill.id)}`}>
                                <FileText size={14} /> Open
                              </a>
                            ) : <span className="text-muted text-sm">No file</span>}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="supplier-bill-lines">
                            <td />
                            <td colSpan={8}>
                              {lines.length === 0 ? <span className="text-muted text-sm">No parts recorded on this bill.</span> : (
                                <table className="supplier-bill-items" data-testid="supplier-bill-items">
                                  <thead><tr><th>Part no.</th><th>Part</th><th className="text-right">Qty</th><th className="text-right">Rate</th><th className="text-right">Amount</th></tr></thead>
                                  <tbody>
                                    {lines.map((line) => (
                                      <tr key={line.id}>
                                        <td><span className="pn-chip">{line.part_number || '—'}</span></td>
                                        <td>{line.name}</td>
                                        <td className="text-right">{money(Number(line.qty))}</td>
                                        <td className="text-right">₹{money(Number(line.unit_cost))}</td>
                                        <td className="text-right">₹{money(Number(line.line_total))}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                              {bill.gst > 0 && <div className="text-muted text-sm" style={{ marginTop: 4 }}>GST on this bill: ₹{money(bill.gst)}</div>}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Phones: one card per bill, so the amounts are not pushed off the right edge. */}
            <div className="supplier-bill-cards">
              {bills.map((bill) => {
                const isOpen = open === bill.id;
                return (
                  <div key={bill.id} className="supplier-bill-card" data-testid="supplier-bill-card">
                    <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
                      <strong>{shortDate(bill.date)}</strong>
                      <span className="pn-chip">{bill.id}</span>
                      <span className={`badge ${STATE_CLASS[bill.state]}`} style={{ marginLeft: 'auto' }}>{BILL_STATE_LABEL[bill.state]}</span>
                    </div>
                    <div className="text-sm">Bill no. {bill.billNo ? <strong>{bill.billNo}</strong> : <span className="text-muted">not recorded</span>}</div>
                    <div className="supplier-bill-card-money">
                      <div><span>Amount</span><strong>₹{money(bill.total)}</strong></div>
                      <div><span>Paid</span><strong>₹{money(bill.paid)}</strong></div>
                      <div><span>To pay</span><strong className={bill.due > 0 ? 'text-warning' : ''}>{bill.due > 0 ? `₹${money(bill.due)}` : '—'}</strong></div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : bill.id)}>
                        {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {isOpen ? 'Hide parts' : 'Parts'}
                      </button>
                      {kept[bill.id] && (
                        <a className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" style={{ marginLeft: 'auto' }}
                          href={`/api/purchases/bill?companyId=${encodeURIComponent(companyId)}&purchaseId=${encodeURIComponent(bill.id)}`}>
                          <FileText size={14} /> Open bill
                        </a>
                      )}
                    </div>
                    {isOpen && (
                      <div className="supplier-bill-card-lines">
                        {itemsOf(bill.id).length === 0 ? <span className="text-muted text-sm">No parts recorded on this bill.</span>
                          : itemsOf(bill.id).map((line) => (
                            <div key={line.id}>
                              <div><span className="pn-chip">{line.part_number || '—'}</span> {line.name}</div>
                              <div className="text-muted text-sm">{money(Number(line.qty))} × ₹{money(Number(line.unit_cost))} = <strong>₹{money(Number(line.line_total))}</strong></div>
                            </div>
                          ))}
                        {bill.gst > 0 && <div className="text-muted text-sm">GST on this bill: ₹{money(bill.gst)}</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            </>
          )}
        </div>

        <div className="modal-footer">
          <span className="text-muted text-sm" style={{ marginRight: 'auto' }}>Click a bill to see its parts.</span>
          {onPay && payable > 0 && <button type="button" className="btn btn-primary" onClick={onPay}>Pay {supplier.name.split(' ')[0]}</button>}
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
