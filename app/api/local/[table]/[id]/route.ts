import { dbErrorMessage, getRow, isBusinessRuleError, isCompanyScoped, isKnownTable, renameCustomer, updateRow, deleteRow, deleteCompany, retireChequesFor } from '@/lib/db';
import { ownerAccess, requireOwnCompanyRow } from '@/lib/auth/dal';
import { TABLES } from '@/lib/db/schema';
import { refuseGenericWrite, withoutProtectedColumns } from '@/lib/generic-write-guard';
import { resolveRequestCompanyId } from '@/lib/company-context';
import { describeRow, pick, recordAudit } from '@/lib/audit-log';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, { params }: { params: Promise<{ table: string; id: string }> }) {
  const { table, id } = await params;
  if (!isKnownTable(table)) {
    return Response.json({ error: `Unknown table: ${table}` }, { status: 404 });
  }
  if (TABLES[table].ownerOnly) {
    const owner = await ownerAccess();
    if (!owner.ok) return Response.json({ error: owner.error }, { status: owner.status });
  }
  const refusal = refuseGenericWrite(table, 'edit');
  if (refusal) return refusal;
  const decodedId = decodeURIComponent(id);
  // This route only ever received a bare row id, with nothing to check it against — any active
  // login could edit any row of any table belonging to any company. Looks up which company the
  // row actually belongs to and compares it to the caller's own before allowing the write.
  if (isCompanyScoped(table)) {
    const access = await requireOwnCompanyRow(table, decodedId);
    if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
  }
  try {
    // Stock and what is owed are left out: they move only with the records behind them.
    const patch = withoutProtectedColumns(table, await request.json());
    // A generic edit is never how this app moves a row between companies — that would need its
    // own deliberate, audited flow, not a side effect of whatever a patch body happens to carry.
    delete patch.company_id;
    if (Object.keys(patch).length === 0) return Response.json({ error: 'Nothing here can be changed this way.' }, { status: 400 });
    const before = await getRow(table, decodedId);
    // Bills and payments find a customer by name, so a new name has to reach all of them: never set
    // on the customer alone (scripts/rename-customer.sql).
    if (table === 'customers' && 'name' in patch) {
      const name = String(patch.name ?? '');
      delete patch.name;
      if (!before) return Response.json({ error: 'Not found' }, { status: 404 });
      if (name !== before.name) {
        const moved = await renameCustomer(String(before.company_id ?? ''), decodedId, name);
        await recordAudit({
          companyId: String(before.company_id ?? ''), action: 'customers.rename', entity: 'customers', entityId: decodedId,
          summary: `Changed the customer ${String(before.name ?? '')} to ${moved.name}`,
          details: { before: before.name, after: moved.name, bills: moved.bills, payments: moved.payments, quotations: moved.quotations },
        });
      }
      if (Object.keys(patch).length === 0) return Response.json(await getRow(table, decodedId));
    }
    const row = await updateRow(table, decodedId, patch);
    if (!row) return Response.json({ error: 'Not found' }, { status: 404 });
    await recordAudit({
      companyId: String(row.company_id ?? ''), action: `${table}.edit`, entity: table, entityId: decodedId,
      summary: `Edited ${describeRow(table, row)}`,
      // Only the fields the request actually set, with what each of them was. A whole-row copy
      // would bury the one number that changed, which is the thing anybody reads this to find.
      details: { changed: Object.keys(patch), before: before ? pick(before, Object.keys(patch)) : null, after: pick(row, Object.keys(patch)) },
    });
    return Response.json(row);
  } catch (error) {
    console.error(`PATCH /api/local/${table}/${id} failed:`, error);
    // Refused by a rule written in plain words, e.g. a name another customer already has.
    if (isBusinessRuleError(error)) return Response.json({ error: dbErrorMessage(error, 'That change was refused.') }, { status: 422 });
    return Response.json({ error: dbErrorMessage(error, 'Failed to update record.') }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ table: string; id: string }> }) {
  const { table, id } = await params;
  if (!isKnownTable(table)) {
    return Response.json({ error: `Unknown table: ${table}` }, { status: 404 });
  }
  if (TABLES[table].ownerOnly) {
    const owner = await ownerAccess();
    if (!owner.ok) return Response.json({ error: owner.error }, { status: owner.status });
  }
  const refusal = refuseGenericWrite(table, 'delete');
  if (refusal) return refusal;
  const decodedId = decodeURIComponent(id);

  try {
    if (table === 'companies') {
      const before = await getRow('companies', decodedId);
      const result = await deleteCompany(decodedId, await resolveRequestCompanyId());
      if ('error' in result) {
        return Response.json({ error: result.error }, { status: 400 });
      }
      await recordAudit({
        companyId: decodedId, action: 'companies.delete', entity: 'companies', entityId: decodedId,
        summary: `Deleted the company ${String(before?.name ?? decodedId)} and everything in it`,
      });
      return Response.json({ ok: true });
    }

    // Same gap as PATCH above: a bare row id, nothing to check it against, so any active login
    // could delete any row of any company.
    if (isCompanyScoped(table)) {
      const access = await requireOwnCompanyRow(table, decodedId);
      if (!access.ok) return Response.json({ error: access.error }, { status: access.status });
    }

    const before = await getRow(table, decodedId);
    await deleteRow(table, decodedId);
    // An expense paid by a cheque still waiting to clear: the cheque no longer pays anything.
    if (table === 'expenses' && before?.company_id) {
      await retireChequesFor(String(before.company_id), 'expenses', [decodedId], `Expense ${decodedId} was deleted`).catch((error) => console.error('Cancelling the cheque of a deleted expense failed:', error));
    }
    await recordAudit({
      companyId: String(before?.company_id ?? ''), action: `${table}.delete`, entity: table, entityId: decodedId,
      summary: `Deleted ${before ? describeRow(table, before) : `a record from ${table}`}`,
      details: before ? { deleted: before } : undefined,
    });
    return Response.json({ ok: true });
  } catch (error) {
    console.error(`DELETE /api/local/${table}/${id} failed:`, error);
    return Response.json({ error: dbErrorMessage(error, 'Failed to delete record.') }, { status: 500 });
  }
}
