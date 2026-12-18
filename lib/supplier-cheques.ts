import { MAX_CHEQUES } from './cheque-split';
import { isChequeDate, normaliseChequeNo, type ChequeRow } from './cheques';

type ChequeIn = { chequeNo: string; chequeDate: string; amount: number };

export function validPaymentAmount(amount: unknown): amount is number {
  if (typeof amount !== 'number' || !(amount > 0)) return false;
  const paise = Math.round(amount * 100);
  return Number.isSafeInteger(paise) && paise / 100 === amount;
}

/** Only an absent list means cash. A corrupt or empty list must never mark purchases paid. */
export function readSupplierCheques(raw: unknown, total: number): ChequeIn[] | string {
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_CHEQUES) return `Enter 1 to ${MAX_CHEQUES} cheques.`;
  const cheques: ChequeIn[] = [];
  const numbers = new Set<string>();
  let paise = 0;
  for (const row of raw) {
    const chequeDate = typeof row?.chequeDate === 'string' ? row.chequeDate.trim() : '';
    if (!isChequeDate(chequeDate)) return 'Enter a valid date on each cheque.';
    if (!validPaymentAmount(row?.amount)) return 'Each cheque needs a positive amount with up to two decimal places.';
    if (row.chequeNo != null && typeof row.chequeNo !== 'string') return 'Enter the cheque number as text.';
    const chequeNo = normaliseChequeNo(row.chequeNo);
    if (chequeNo.length > 30) return 'A cheque number can have at most 30 characters.';
    if (chequeNo && numbers.has(chequeNo)) return `Cheque number ${chequeNo} is written twice.`;
    numbers.add(chequeNo);
    paise += Math.round(row.amount * 100);
    cheques.push({ chequeNo, chequeDate, amount: row.amount });
  }
  if (paise !== Math.round(total * 100)) return 'The cheques must add up to the payment amount.';
  return cheques;
}

export type SupplierChequeHistory = {
  payments: { id: string; reference: string; supplier_id: string; date: string; amount: number | string }[];
  registered: Pick<ChequeRow, 'account_id' | 'cheque_no' | 'cheque_date' | 'source_id'>[];
  used: Pick<ChequeRow, 'cheque_no' | 'source_table' | 'source_id'>[];
};

/** A leaf already in the register may only be replayed by the same payment and part.
 *  Blank numbers are optional, so also match by the payment behind the cheque. */
export function supplierChequeConflict(
  cheques: ChequeIn[], references: string[], supplierId: string, date: string, accountId: string | null,
  { payments, registered, used }: SupplierChequeHistory,
): string | null {
  const changed = 'This payment reference was already used. Check the supplier’s payments before trying again.';
  if (payments.length && payments.length !== cheques.length) return changed;
  for (const [index, cheque] of cheques.entries()) {
    const prior = payments.find((payment) => payment.reference === references[index]);
    if (payments.length && (!prior || prior.supplier_id !== supplierId || prior.date !== date || Number(prior.amount) !== cheque.amount)) return changed;
    const existing = registered.find((row) => row.source_id === prior?.id);
    if (existing && (existing.account_id !== accountId || normaliseChequeNo(existing.cheque_no) !== cheque.chequeNo ||
      (existing.cheque_date || date) !== cheque.chequeDate)) return changed;
    const leaf = cheque.chequeNo && used.find((row) => row.cheque_no === cheque.chequeNo);
    if (leaf && (!prior || leaf.source_table !== 'supplier_payments' || leaf.source_id !== prior.id)) {
      return `Cheque number ${cheque.chequeNo} is already in the register for this bank.`;
    }
  }
  return null;
}
