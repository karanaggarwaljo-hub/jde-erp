import { inviteStaffUser, insertRow, dbErrorMessage } from '@/lib/db';
import { resolveRequestCompanyId } from '@/lib/company-context';
import { isRole } from '@/lib/authTypes';
import { ownerAccess } from '@/lib/auth/dal';
import { ALL_COMPANIES, recordAudit } from '@/lib/audit-log';
import { resolveSiteOrigin } from '@/lib/supabase/server';

/** Owner-only: checked by proxy.ts and again here, because an invite is a login to the ERP. */
export async function POST(request: Request) {
  const owner = await ownerAccess();
  if (!owner.ok) return Response.json({ error: owner.error }, { status: owner.status });
  const { email, name, role } = await request.json();
  if (typeof email !== 'string' || !email || typeof name !== 'string' || !name || typeof role !== 'string' || !isRole(role) || role === 'owner') {
    return Response.json({ error: 'A name, email, and valid role are required.' }, { status: 400 });
  }

  const redirectTo = new URL('/auth/callback', resolveSiteOrigin(request)).toString();

  try {
    await inviteStaffUser(email, name, redirectTo);
  } catch (error) {
    console.error('POST /api/auth/invite failed (Supabase invite):', error);
    return Response.json({ error: dbErrorMessage(error, 'Could not send the invite email — that address may already have an account.') }, { status: 400 });
  }

  try {
    const company_id = await resolveRequestCompanyId();
    await insertRow('users', { email, name, role, status: 'invited', company_id });
    await recordAudit({
      companyId: company_id ?? ALL_COMPANIES, action: 'users.invite', entity: 'users', entityId: email,
      summary: `Invited ${name} (${email}) as ${role}`,
    });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error('POST /api/auth/invite failed (jde_users insert):', error);
    return Response.json({ error: dbErrorMessage(error, 'Invite email sent, but saving the staff record failed — check Settings.') }, { status: 500 });
  }
}
