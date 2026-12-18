import { dbErrorMessage, isBusinessRuleError, paySupplier, paySupplierInParts, supplierChequeHistory } from '@/lib/db';
import { checkCompanyAccess } from '@/lib/auth/dal';
import { money, recordAudit } from '@/lib/audit-log';
import { bankNamed, listBanks, placeMoney } from '@/lib/cash-book';
import { isChequeDate } from '@/lib/cheques';
import { MAX_CHEQUES } from '@/lib/cheque-split';
import { readSupplierCheques, supplierChequeConflict, validPaymentAmount } from '@/lib/supplier-cheques';

export const dynamic = 'force-dynamic';

/**
 * jde_pay_supplier writes the payment, its per-order allocations, every purchase order's paid
 * amount and the supplier's balance in one transaction, and refuses an amount larger than the
 * orders still owe. This handler never runs those steps separately — that is the whole point of
 * it existing. A repeated submission carrying the same `reference` returns the payment already
 * recorded rather than paying the supplier twice.
 *
 * Paid with several cheques (`cheques`, October 2026): each cheque becomes its own payment, all in
 * one transaction (jde_pay_supplier_in_parts), so a bounced cheque undoes only its own part. Each
 * is then entered in the cheque register, drawn on the bank chosen (or one named here, which is
 * added).
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { companyId, supplierId, date, amount, note, reference } = body ?? {};

  if (typeof companyId !== 'string' || !companyId) return Response.json({ error: 'companyId is required' }, { status: 400 });
  const access = await checkCompanyAccess(companyId);
  if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
  if (typeof supplierId !== 'string' || !supplierId) return Response.json({ error: 'Choose a supplier.' }, { status: 400 });
  if (typeof date !== 'string' || !isChequeDate(date)) return Response.json({ error: 'A valid payment date is required.' }, { status: 400 });
  if (!validPaymentAmount(amount)) {
    return Response.json({ error: 'Enter a positive payment amount with up to two decimal places.' }, { status: 400 });
  }
  if (typeof reference !== 'string' || !reference.trim()) {
    return Response.json({ error: 'A payment reference is required.' }, { status: 400 });
  }
  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 500) : '';

  try {
    const split = body.cheques !== undefined;
    if (split || body.money?.method === 'cheque') {
      // Older callers used money for a single cheque, with the issue date as the default.
      const choice = split ? body : body.money;
      const raw = split ? body.cheques : [{ ...choice, chequeDate: choice.chequeDate || date, amount }];
      const cheques = readSupplierCheques(raw, amount);
      if (typeof cheques === 'string') return Response.json({ error: cheques }, { status: 400 });

      let selected = typeof choice.accountId === 'string' ? choice.accountId : '';
      const newBank = typeof choice.newBank === 'string' ? choice.newBank.trim() : '';
      if (!selected && newBank) selected = (await bankNamed(companyId, newBank)).id;
      const banks = await listBanks(companyId);
      const accountId = selected || (banks.length === 1 ? banks[0].id : null);
      if (accountId ? !banks.some((bank) => bank.id === accountId) : banks.length > 1) {
        return Response.json({ error: 'Choose the bank the cheques are drawn on.' }, { status: 400 });
      }
      const ref = reference.trim().slice(0, split ? 90 : 100);
      // Check every possible part so a retry with fewer cheques cannot silently omit one.
      const references = split ? Array.from({ length: MAX_CHEQUES }, (_, i) => `${ref}:${i + 1}`) : [ref];
      const history = await supplierChequeHistory(companyId, accountId, cheques.map((row) => row.chequeNo).filter(Boolean), references);
      const conflict = supplierChequeConflict(cheques, references, supplierId, date, accountId, history);
      if (conflict) return Response.json({ error: conflict }, { status: 409 });

      const input = { companyId, supplierId, date, note: cleanNote, reference: ref };
      const parts = split
        ? await paySupplierInParts({ ...input, amounts: cheques.map((cheque) => cheque.amount) })
        : [{ part: 1, ...await paySupplier({ ...input, amount }) }];
      const missing: string[] = [];
      for (const part of parts) {
        // A retry must not mark a cleared payment pending again.
        if (history.registered.some((row) => row.source_id === String(part.payment_id))) continue;
        const cheque = cheques[part.part - 1];
        const recorded = await placeMoney(companyId, 'supplier_payments', String(part.payment_id), {
          method: 'cheque', accountId, chequeNo: cheque.chequeNo, chequeDate: cheque.chequeDate,
        }, access.user.email);
        if (!recorded) missing.push(String(part.payment_id));
      }
      const paidTotal = parts.reduce((sum, part) => sum + Number(part.applied_total), 0);
      await recordAudit({
        companyId, action: 'supplier.payment', entity: 'supplier_payments', entityId: parts[0]?.payment_id ?? null,
        summary: `Paid ${money(paidTotal)} to a supplier with ${parts.length} cheque${parts.length === 1 ? '' : 's'}`,
        details: { supplier_id: supplierId, amount: paidTotal, date, payments: parts.map((part) => part.payment_id), cheques },
      });
      return Response.json({
        payment_id: parts[0]?.payment_id, applied_total: paidTotal,
        orders_paid: Math.max(0, ...parts.map((part) => Number(part.orders_paid) || 0)),
        cheques: parts.length,
        // The payments already committed. A failed registration must not prompt a second payment.
        warning: missing.length ? `Payment saved. The cheque register is missing entries for ${missing.join(', ')}. Do not pay again. Check the Log Book before issuing more cheques.` : undefined,
      }, { status: 201 });
    }

    const result = await paySupplier({
      companyId,
      supplierId,
      date,
      amount,
      note: cleanNote,
      reference: reference.slice(0, 100),
    });
    await recordAudit({
      companyId, action: 'supplier.payment', entity: 'supplier_payments', entityId: result.payment_id,
      summary: `Paid ${money(result.applied_total)} to a supplier across ${result.orders_paid} purchase order${result.orders_paid === 1 ? '' : 's'}`,
      details: { supplier_id: supplierId, amount: result.applied_total, orders_paid: result.orders_paid, date },
    });
    return Response.json(result, { status: 201 });
  } catch (error) {
    console.error('POST /api/suppliers/payments failed:', error);
    if (isBusinessRuleError(error)) {
      return Response.json({ error: dbErrorMessage(error, 'This payment could not be recorded.') }, { status: 422 });
    }
    return Response.json({ error: dbErrorMessage(error, 'The payment was not saved.') }, { status: 500 });
  }
}
