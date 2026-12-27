'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Printer } from 'lucide-react';
import { useCompany } from '@/components/CompanyProvider';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { tallyDate } from '@/lib/tally-invoice';
import { JOB_STATE_LABELS, jobBill, jobState, type JobBill, type JobCard } from '@/lib/job-cards';

type Invoice = JobBill & { gst_mode?: string | null } & Record<string, unknown>;
type InvoiceItem = { invoice_id: string; name: string; part_number?: string | null; qty: number | string; unit_price: number | string; line_total: number | string } & Record<string, unknown>;

const num = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};
const rupees = (value: number) => `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function safeDecode(value: string): string {
  try { return decodeURIComponent(value); } catch { return value; }
}

/**
 * A job card on paper: for the mechanic's board and for the customer to sign when the machine comes
 * in and when it goes out. The shop's name and address at the top, the machine and complaint, the
 * parts on the job so far, the labour, and signature lines.
 */
export default function JobCardPrintPage() {
  const { id: rawId } = useParams<{ id: string }>();
  const id = safeDecode(rawId);
  const { activeCompany } = useCompany();
  const { rows: jobs, loading } = useCompanyTable<JobCard & Record<string, unknown>>('job_cards');
  const { rows: invoices } = useCompanyTable<Invoice>('invoices');
  const { rows: items } = useCompanyTable<InvoiceItem>('invoice_items');
  const job = jobs.find((row) => row.id === id);

  if (loading && !job) return <div className="empty-state"><p className="empty-state-title">Loading job card…</p></div>;
  if (!job) {
    return (
      <div className="empty-state">
        <p className="empty-state-title">Job card not found</p>
        <Link href="/jobs" className="btn btn-secondary" style={{ marginTop: 14 }}><ArrowLeft size={14} /> Back to Job Cards</Link>
      </div>
    );
  }

  const bill = jobBill(job, new Map(invoices.map((invoice) => [invoice.id, invoice])));
  const state = jobState(job, bill);
  const parts = bill ? items.filter((item) => item.invoice_id === bill.id) : [];
  const partsValue = parts.reduce((sum, item) => sum + num(item.line_total), 0);
  const labour = num(job.labour);
  const gstIncluded = (bill as Invoice | null)?.gst_mode === 'inclusive';
  const rows: Array<[string, string]> = [
    ['Customer', job.customer],
    ['Phone', job.phone ?? ''],
    ['Machine', job.machine],
    ['Machine / vehicle no.', job.machine_no],
    ['Hour meter', job.hour_meter ?? ''],
    ['Mechanic', job.mechanic ?? ''],
    ['Came in on', tallyDate(job.opened_on)],
    ['Promised for', job.promised_on ? tallyDate(job.promised_on) : ''],
    ['Estimate', job.estimate != null && job.estimate !== '' ? rupees(num(job.estimate)) : ''],
    ['Status', JOB_STATE_LABELS[state]],
  ];

  return (
    <div>
      <div className="no-print flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: 8 }}>
        <Link href="/jobs" className="btn btn-ghost btn-sm"><ArrowLeft size={14} /> Back to Job Cards</Link>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}><Printer size={14} /> Print job card</button>
      </div>
      <div className="invoice-sheet" style={{ background: '#fff', color: '#000', padding: 24, overflowX: 'auto' }}>
        <div className="job-sheet" style={{ maxWidth: 780, margin: '0 auto', border: '1px solid #000', fontSize: 12.5, fontFamily: 'Arial, Helvetica, sans-serif' }}>
          <div style={{ textAlign: 'center', borderBottom: '1px solid #000', padding: '10px 8px' }}>
            <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: 1 }}>{(activeCompany?.name ?? '').toUpperCase()}</div>
            {activeCompany?.address && <div>{activeCompany.address}</div>}
            {activeCompany?.contact_phone && <div>Phone: {activeCompany.contact_phone}</div>}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderBottom: '1px solid #000', fontWeight: 700 }}>
            <span style={{ fontSize: 15 }}>JOB CARD</span>
            <span style={{ fontSize: 15 }}>{job.job_no}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: '1px solid #000' }}>
            {rows.map(([label, value], index) => (
              <div key={label} style={{ display: 'flex', gap: 8, padding: '5px 10px', borderTop: index > 1 ? '1px solid #ddd' : undefined, borderLeft: index % 2 ? '1px solid #000' : undefined }}>
                <span style={{ color: '#444', minWidth: 120 }}>{label}</span><b>{value || ' '}</b>
              </div>
            ))}
          </div>
          <div style={{ padding: '8px 10px', borderBottom: '1px solid #000', minHeight: 54 }}>
            <div style={{ color: '#444', fontSize: 11, fontWeight: 700 }}>COMPLAINT / WORK TO DO</div>
            <div>{job.complaint || ' '}</div>
          </div>
          <div style={{ padding: '8px 10px', borderBottom: '1px solid #000', minHeight: 54 }}>
            <div style={{ color: '#444', fontSize: 11, fontWeight: 700 }}>WORK DONE</div>
            <div>{job.work_done || ' '}</div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f0f0f0' }}>
                <th style={{ textAlign: 'left', padding: '5px 10px', borderBottom: '1px solid #000' }}>Parts / labour</th>
                <th style={{ textAlign: 'right', padding: '5px 10px', borderBottom: '1px solid #000', borderLeft: '1px solid #000', width: 70 }}>Qty</th>
                <th style={{ textAlign: 'right', padding: '5px 10px', borderBottom: '1px solid #000', borderLeft: '1px solid #000', width: 120 }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((item, index) => (
                <tr key={`${item.invoice_id}-${index}`}>
                  <td style={{ padding: '4px 10px' }}>{item.name}{item.part_number ? <span style={{ color: '#555' }}> ({item.part_number})</span> : null}</td>
                  <td style={{ padding: '4px 10px', textAlign: 'right', borderLeft: '1px solid #000' }}>{num(item.qty)}</td>
                  <td style={{ padding: '4px 10px', textAlign: 'right', borderLeft: '1px solid #000' }}>{rupees(num(item.line_total))}</td>
                </tr>
              ))}
              {labour > 0 && state !== 'billed' && (
                <tr>
                  <td style={{ padding: '4px 10px' }}>Labour / service charges</td>
                  <td style={{ padding: '4px 10px', textAlign: 'right', borderLeft: '1px solid #000' }}>1</td>
                  <td style={{ padding: '4px 10px', textAlign: 'right', borderLeft: '1px solid #000' }}>{rupees(labour)}</td>
                </tr>
              )}
              {parts.length === 0 && labour <= 0 && Array.from({ length: 6 }).map((_, index) => (
                <tr key={`blank-${index}`}><td style={{ padding: '10px' }}> </td><td style={{ borderLeft: '1px solid #000' }} /><td style={{ borderLeft: '1px solid #000' }} /></tr>
              ))}
              <tr style={{ fontWeight: 700 }}>
                <td style={{ padding: '6px 10px', borderTop: '1px solid #000' }}>Total {gstIncluded ? '(GST included)' : '(before GST)'}</td>
                <td style={{ borderTop: '1px solid #000', borderLeft: '1px solid #000' }} />
                <td style={{ padding: '6px 10px', textAlign: 'right', borderTop: '1px solid #000', borderLeft: '1px solid #000' }}>
                  {parts.length > 0 || labour > 0 ? rupees(state === 'billed' ? num(bill?.total) : partsValue + labour) : ' '}
                </td>
              </tr>
            </tbody>
          </table>
          {job.notes && <div style={{ padding: '6px 10px', borderTop: '1px solid #000' }}><span style={{ color: '#444' }}>Notes: </span>{job.notes}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', borderTop: '1px solid #000', minHeight: 70 }}>
            {['Customer (machine handed over)', 'Mechanic', `For ${activeCompany?.name ?? ''}`].map((label, index) => (
              <div key={label} style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: '8px', borderLeft: index ? '1px solid #000' : undefined, color: '#333', fontSize: 11.5, textAlign: 'center' }}>{label}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
