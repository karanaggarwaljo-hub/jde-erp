'use client';

/**
 * Every bill of one supplier or one customer, opened by clicking the name on the Suppliers or
 * Customers page. The owner (December 2026): "when I click on the supplier a window opens in which I
 * can see all the bills of that particular supplier", then "add the same window for the customers page
 * also". Each bill shows its date, number, what it came to, what is paid and what is still owed; its
 * parts open below it, and the bill itself opens in a new tab. Rules: lib/party-bills.ts.
 * Wrapped by components/suppliers/SupplierBillsDialog.tsx and components/customers/CustomerBillsDialog.tsx.
 */

import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, FileText, ReceiptText } from 'lucide-react';
import { money, wholeMoney } from '@/lib/money';
import { BILL_STATE_LABEL, billTotals, type BillState, type PartyBill } from '@/lib/party-bills';

export type BillLine = { id: string; partNumber: string; name: string; qty: number; rate: number; amount: number };
export type BillLink = { href: string; label: string; title: string };

const STATE_CLASS: Record<BillState, string> = {
  paid: 'badge-success', settled: 'badge-success', part: 'badge-warning', unpaid: 'badge-danger',
  not_received: 'badge-muted', draft: 'badge-muted', cancelled: 'badge-muted',
};

const WORDS = {
  supplier: {
    number: 'Purchase', total: 'Bought', paid: 'Paid', due: 'Still to pay', dueColumn: 'To pay',
    empty: (name: string) => `No bills from ${name} yet`, emptyHint: 'Purchases recorded from this supplier show here.',
    balance: (amount: string) => `The supplier's account shows ₹${amount} payable now: returns, advances and payments not tied to one bill are counted there.`,
    noLink: 'No file', subtitle: 'All bills from this supplier',
  },
  customer: {
    number: 'Bill no.', total: 'Sold', paid: 'Received', due: 'Still to receive', dueColumn: 'To receive',
    empty: (name: string) => `No bills for ${name} yet`, emptyHint: 'Sales bills made for this customer show here.',
    balance: (amount: string) => `The customer's account shows ₹${amount} due now: an opening balance, returns, advances and payments not tied to one bill are counted there.`,
    noLink: '—', subtitle: 'All bills for this customer',
  },
} as const;

export const shortDate = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '—';
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export default function PartyBillsDialog({ kind, party, bills, linesOf, linkOf, onClose, onPay, payLabel }: {
  kind: 'supplier' | 'customer';
  party: { name: string; gstin?: string | null; phone?: string | null; balance?: number | string | null };
  bills: readonly PartyBill[];
  linesOf: (billId: string) => BillLine[];
  /** Where the bill itself opens, or null when there is nothing to open. */
  linkOf: (bill: PartyBill) => BillLink | null;
  onClose: () => void;
  /** Opens the payment window for this supplier or customer; shown while something is owed. */
  onPay?: () => void;
  payLabel?: string;
}) {
  const words = WORDS[kind];
  const showBillNo = kind === 'supplier';
  const totals = billTotals(bills);
  const [open, setOpen] = useState<string | null>(null);
  const balance = Number(party.balance) || 0;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggle = (id: string) => setOpen((current) => (current === id ? null : id));
  const letGo = (bill: PartyBill) => bill.writtenOff > 0 && <div className="text-muted text-sm">₹{money(bill.writtenOff)} let go</div>;
  const gstNote = (bill: PartyBill) => bill.gst > 0 && <div className="text-muted text-sm">GST on this bill: ₹{money(bill.gst)}</div>;
  const openLink = (bill: PartyBill, label?: string) => {
    const link = linkOf(bill);
    if (!link) return null;
    return (
      <a className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" title={link.title} aria-label={`${link.title}: ${bill.id}`} href={link.href}>
        <FileText size={14} /> {label ?? link.label}
      </a>
    );
  };

  return (
    <div className="modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth: '980px', width: '100%' }} role="dialog" aria-modal="true" aria-labelledby="party-bills-title">
        <div className="modal-header">
          <div style={{ minWidth: 0 }}>
            <h3 id="party-bills-title" className="modal-title flex items-center gap-2"><ReceiptText size={18} aria-hidden="true" /> {party.name}</h3>
            <div className="text-muted text-sm" style={{ marginTop: 3 }}>
              {[party.gstin ? `GSTIN ${party.gstin}` : '', party.phone || ''].filter(Boolean).join(' · ') || words.subtitle}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body flex flex-col gap-4">
          <div className="party-bills-summary" data-testid="party-bills-summary">
            <div><span>Bills</span><strong>{totals.count}</strong></div>
            <div><span>{words.total}</span><strong>₹{wholeMoney(totals.total)}</strong></div>
            <div><span>{words.paid}</span><strong>₹{wholeMoney(totals.paid)}</strong></div>
            <div><span>{words.due}</span><strong className={totals.due > 0 ? 'text-warning' : ''}>₹{wholeMoney(totals.due)}</strong>
              {totals.unpaid > 0 && <small>{totals.unpaid} {totals.unpaid === 1 ? 'bill' : 'bills'}</small>}</div>
          </div>
          {Math.abs(balance - totals.due) > 1 && (
            <p className="text-muted text-sm" style={{ margin: 0 }}>{words.balance(wholeMoney(balance))}</p>
          )}

          {bills.length === 0 ? (
            <div className="empty-state"><p className="empty-state-title">{words.empty(party.name)}</p>
              <p className="empty-state-desc">{words.emptyHint}</p></div>
          ) : (
            <>
              <div className="table-wrap party-bills-table" style={{ overflowX: 'auto' }}>
                <table className="erp-table" style={{ minWidth: showBillNo ? 760 : 660 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 28 }} aria-label="Parts" />
                      <th>Date</th><th>{words.number}</th>{showBillNo && <th>Supplier&apos;s bill no.</th>}
                      <th className="text-right">Amount</th><th className="text-right">{words.paid}</th><th className="text-right">{words.dueColumn}</th>
                      <th>Status</th><th>Bill</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bills.map((bill) => {
                      const isOpen = open === bill.id;
                      const lines = isOpen ? linesOf(bill.id) : [];
                      return (
                        <Fragment key={bill.id}>
                          <tr data-testid="party-bill-row" className={`party-bill-row${bill.counted ? '' : ' is-muted'}`} onClick={() => toggle(bill.id)}>
                            <td>
                              <button type="button" className="btn btn-ghost btn-sm" style={{ padding: 2 }} aria-expanded={isOpen}
                                aria-label={`${isOpen ? 'Hide' : 'Show'} the parts of ${bill.id}`} onClick={(event) => { event.stopPropagation(); toggle(bill.id); }}>
                                {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                              </button>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>{shortDate(bill.date)}</td>
                            <td><span className="pn-chip">{bill.id}</span></td>
                            {showBillNo && (
                              <td>{bill.billNo ? <strong>{bill.billNo}</strong> : <span className="text-muted">—</span>}
                                {bill.billDate && bill.billDate !== bill.date && <div className="text-muted text-sm">dated {shortDate(bill.billDate)}</div>}</td>
                            )}
                            <td className="text-right font-semibold">₹{money(bill.total)}</td>
                            <td className="text-right">₹{money(bill.paid)}</td>
                            <td className="text-right font-semibold">{bill.due > 0 ? `₹${money(bill.due)}` : '—'}</td>
                            <td><span className={`badge ${STATE_CLASS[bill.state]}`}>{BILL_STATE_LABEL[bill.state]}</span>{letGo(bill)}</td>
                            <td onClick={(event) => event.stopPropagation()}>{openLink(bill) ?? <span className="text-muted text-sm">{words.noLink}</span>}</td>
                          </tr>
                          {isOpen && (
                            <tr className="party-bill-lines">
                              <td />
                              <td colSpan={showBillNo ? 8 : 7}>
                                {lines.length === 0 ? <span className="text-muted text-sm">No parts recorded on this bill.</span> : (
                                  <table className="party-bill-items" data-testid="party-bill-items">
                                    <thead><tr><th>Part no.</th><th>Part</th><th className="text-right">Qty</th><th className="text-right">Rate</th><th className="text-right">Amount</th></tr></thead>
                                    <tbody>
                                      {lines.map((line) => (
                                        <tr key={line.id}>
                                          <td><span className="pn-chip">{line.partNumber || '—'}</span></td>
                                          <td>{line.name}</td>
                                          <td className="text-right">{money(line.qty)}</td>
                                          <td className="text-right">₹{money(line.rate)}</td>
                                          <td className="text-right">₹{money(line.amount)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                                {gstNote(bill)}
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
              <div className="party-bill-cards">
                {bills.map((bill) => {
                  const isOpen = open === bill.id;
                  const lines = isOpen ? linesOf(bill.id) : [];
                  return (
                    <div key={bill.id} className={`party-bill-card${bill.counted ? '' : ' is-muted'}`} data-testid="party-bill-card">
                      <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
                        <strong>{shortDate(bill.date)}</strong>
                        <span className="pn-chip">{bill.id}</span>
                        <span className={`badge ${STATE_CLASS[bill.state]}`} style={{ marginLeft: 'auto' }}>{BILL_STATE_LABEL[bill.state]}</span>
                      </div>
                      {showBillNo && <div className="text-sm">Bill no. {bill.billNo ? <strong>{bill.billNo}</strong> : <span className="text-muted">not recorded</span>}</div>}
                      <div className="party-bill-card-money">
                        <div><span>Amount</span><strong>₹{money(bill.total)}</strong></div>
                        <div><span>{words.paid}</span><strong>₹{money(bill.paid)}</strong></div>
                        <div><span>{words.dueColumn}</span><strong className={bill.due > 0 ? 'text-warning' : ''}>{bill.due > 0 ? `₹${money(bill.due)}` : '—'}</strong></div>
                      </div>
                      {letGo(bill)}
                      <div className="flex items-center gap-2">
                        <button type="button" className="btn btn-ghost btn-sm" aria-expanded={isOpen} onClick={() => toggle(bill.id)}>
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {isOpen ? 'Hide parts' : 'Parts'}
                        </button>
                        <span style={{ marginLeft: 'auto' }}>{openLink(bill, `${linkOf(bill)?.label ?? ''} bill`)}</span>
                      </div>
                      {isOpen && (
                        <div className="party-bill-card-lines">
                          {lines.length === 0 ? <span className="text-muted text-sm">No parts recorded on this bill.</span>
                            : lines.map((line) => (
                              <div key={line.id}>
                                <div><span className="pn-chip">{line.partNumber || '—'}</span> {line.name}</div>
                                <div className="text-muted text-sm">{money(line.qty)} × ₹{money(line.rate)} = <strong>₹{money(line.amount)}</strong></div>
                              </div>
                            ))}
                          {gstNote(bill)}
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
          {onPay && (balance > 0 || totals.due > 0) && <button type="button" className="btn btn-primary" onClick={onPay}>{payLabel ?? 'Pay'}</button>}
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
