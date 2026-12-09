/**
 * Job cards: a machine in for repair over several days. The customer takes parts while it is in;
 * once it is repaired they pay for the whole job at once.
 *
 * A job card holds only the job's own details (customer, machine, complaint). Its parts are kept on
 * one draft bill, linked by `invoice_id`: the bill form already reserves a draft's stock, lets parts
 * be added day by day, and turns the draft into the final tax invoice when the customer pays. So a
 * job is never billed twice and its stock is never counted twice.
 *
 * Pure; the screen is app/(dashboard)/jobs, the table jde_job_cards (scripts/job-cards.sql).
 */

import { CANCELLED_STATUS, DRAFT_STATUS } from './sales-types';

export type JobCard = {
  id: string;
  job_no: string;
  customer: string;
  machine: string;
  machine_no: string;
  complaint: string;
  notes: string;
  status: 'open' | 'ready' | 'cancelled';
  opened_on: string;
  ready_on: string | null;
  invoice_id: string | null;
  created_at?: string;
  /** Workshop details (scripts/job-card-details.sql); all optional. */
  phone?: string;
  hour_meter?: string;
  mechanic?: string;
  promised_on?: string | null;
  estimate?: number | string | null;
  /** Labour charge: added to the job's bill as its own line when the job is billed. */
  labour?: number | string | null;
  work_done?: string;
};

export type JobBill = { id: string; status: string; total: number | string; paid: number | string };

export type JobState = 'open' | 'ready' | 'billed' | 'cancelled';

export const JOB_STATE_LABELS: Record<JobState, string> = {
  open: 'In repair',
  ready: 'Ready, not billed',
  billed: 'Billed',
  cancelled: 'Cancelled',
};

/** The bill linked to a job, if it still exists (a deleted draft leaves the job with no parts). */
export function jobBill(job: JobCard, bills: Map<string, JobBill>): JobBill | null {
  return job.invoice_id ? bills.get(job.invoice_id) ?? null : null;
}

/** Where a job stands. Billed is read from its bill rather than stored: once the draft is confirmed
 *  the job is billed, whatever the job card itself last said. */
export function jobState(job: JobCard, bill: JobBill | null): JobState {
  if (bill && bill.status !== DRAFT_STATUS && bill.status !== CANCELLED_STATUS) return 'billed';
  if (job.status === 'cancelled') return 'cancelled';
  return job.status === 'ready' ? 'ready' : 'open';
}

/** Whole days between two YYYY-MM-DD dates, never negative. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${to.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.round((b - a) / 86_400_000)) : 0;
}

/** "Other Reference" on the bill, so the customer's invoice names the job and the machine. */
export function jobReference(job: Pick<JobCard, 'job_no' | 'machine' | 'machine_no'>): string {
  const machine = [job.machine.trim(), job.machine_no.trim()].filter(Boolean).join(' ');
  return (machine ? `Job ${job.job_no}, ${machine}` : `Job ${job.job_no}`).slice(0, 120);
}

/** The Sales address that opens a job's bill: to add parts (kept as a draft) or to bill it. */
export function jobBillLink(job: Pick<JobCard, 'id'>, purpose: 'parts' | 'bill'): string {
  return `/sales?job=${encodeURIComponent(job.id)}&for=${purpose}`;
}

/** What a Sales address asks of a job, or null when it names none. */
export function readJobLink(search: string): { jobId: string; purpose: 'parts' | 'bill' } | null {
  const params = new URLSearchParams(search);
  const jobId = params.get('job');
  if (!jobId) return null;
  return { jobId, purpose: params.get('for') === 'bill' ? 'bill' : 'parts' };
}

/** Open jobs first (oldest first, the ones waiting longest), then ready, then billed and
 *  cancelled (newest first). */
export function sortJobs<T extends { job: JobCard; state: JobState }>(rows: T[]): T[] {
  const rank: Record<JobState, number> = { open: 0, ready: 1, billed: 2, cancelled: 3 };
  return [...rows].sort((a, b) => rank[a.state] - rank[b.state]
    || (a.state === 'open' || a.state === 'ready'
      ? a.job.opened_on.localeCompare(b.job.opened_on)
      : b.job.opened_on.localeCompare(a.job.opened_on))
    || a.job.job_no.localeCompare(b.job.job_no));
}

export type JobInput = {
  customer: string; machine: string; machine_no: string; complaint: string; notes: string; opened_on: string;
  phone?: string; hour_meter?: string; mechanic?: string; promised_on?: string; estimate?: string; labour?: string; work_done?: string;
};

/** A rupee box: blank is none, otherwise a number of at most 2 decimals, never negative. */
function money(value: string | undefined): number | null | 'bad' {
  const text = String(value ?? '').replace(/[,₹\s]/g, '');
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : 'bad';
}

/** A new job card's fields, cleaned to what the table accepts. Null with a reason when unusable. */
export function cleanJobInput(input: JobInput):
  { ok: true; row: Omit<JobCard, 'id' | 'job_no' | 'status' | 'ready_on' | 'invoice_id' | 'created_at'> } | { ok: false; error: string } {
  const customer = input.customer.trim().slice(0, 120);
  if (!customer) return { ok: false, error: 'Choose or type the customer.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.opened_on)) return { ok: false, error: 'Pick the date the machine came in.' };
  const promised = String(input.promised_on ?? '').trim();
  if (promised && !/^\d{4}-\d{2}-\d{2}$/.test(promised)) return { ok: false, error: 'Pick the promised date from the calendar, or leave it blank.' };
  if (promised && promised < input.opened_on) return { ok: false, error: 'The promised date cannot be before the machine came in.' };
  const estimate = money(input.estimate);
  if (estimate === 'bad') return { ok: false, error: 'The estimate must be an amount in rupees, like 15000.' };
  const labour = money(input.labour);
  if (labour === 'bad') return { ok: false, error: 'Labour must be an amount in rupees, like 2500.' };
  return {
    ok: true,
    row: {
      customer,
      machine: input.machine.trim().slice(0, 120),
      machine_no: input.machine_no.trim().slice(0, 60),
      complaint: input.complaint.trim().slice(0, 500),
      notes: input.notes.trim().slice(0, 1000),
      opened_on: input.opened_on,
      phone: String(input.phone ?? '').replace(/[^0-9+ ]/g, '').trim().slice(0, 20),
      hour_meter: String(input.hour_meter ?? '').trim().slice(0, 20),
      mechanic: String(input.mechanic ?? '').trim().slice(0, 60),
      promised_on: promised || null,
      estimate,
      labour,
      work_done: String(input.work_done ?? '').trim().slice(0, 1000),
    },
  };
}

const amount = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Past the date promised to the customer and still in the shop. */
export function isOverdue(job: Pick<JobCard, 'promised_on'>, state: JobState, today: string): boolean {
  return Boolean(job.promised_on) && (state === 'open') && String(job.promised_on) < today;
}

/** The labour line a job's bill gets when it is billed. */
export function labourLineName(job: Pick<JobCard, 'job_no'>): string {
  return `Labour / service charges (${job.job_no})`;
}

/** An Indian mobile number for WhatsApp and calls: 10 digits get +91, or null when not one. */
export function phoneForLink(phone: string | null | undefined): string | null {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return null;
}

/** The message telling the customer the machine is ready, with what the job comes to. */
export function readyMessage(job: JobCard, partsValue: number, shop: string, gstIncluded = false): string {
  const machine = [job.machine, job.machine_no].filter(Boolean).join(' ') || 'machine';
  const labour = amount(job.labour);
  const total = Math.round((partsValue + labour) * 100) / 100;
  const rupees = (value: number) => `Rs. ${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const lines = [
    `Namaste ${job.customer}, your ${machine} (job ${job.job_no}) is ready.`,
    job.work_done ? `Work done: ${job.work_done}` : '',
    partsValue > 0 || labour > 0
      ? `Parts ${rupees(partsValue)}${labour > 0 ? ` + labour ${rupees(labour)}` : ''} = ${rupees(total)}${gstIncluded ? ', GST included' : ', plus GST'}.`
      : '',
    `- ${shop}`,
  ];
  return lines.filter(Boolean).join('\n');
}
