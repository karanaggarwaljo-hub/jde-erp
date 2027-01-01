'use client';

import { FormEvent, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit,
  Globe,
  Lock,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import DrivePanel from '@/components/settings/DrivePanel';
import BackupsPanel from '@/components/BackupsPanel';
import StartFreshCard from '@/components/settings/StartFreshCard';
import { useCompany, type Company } from '@/components/CompanyProvider';
import { GST_STATES, PLACE_OF_SUPPLY_OPTIONS, stateCodeOfGstin } from '@/lib/gst-supply';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { inviteUser as sendInvite } from '@/lib/client-auth';
import { ROLE_LABELS, isRole } from '@/lib/authTypes';
import { PART_NUMBER_CHOICES, isIfsc } from '@/lib/tally-invoice';

export type SettingsTab = 'users' | 'company' | 'drive' | 'backups';
type UserAccount = { email: string; company_id: string; name: string; role: string; status: string };

// Which people the table is showing. Purely a view filter over rows already loaded — it changes
// nothing about who has access, and adds no request.
type UserFilter = 'all' | 'active' | 'invited';

const emptyCompanyForm = { name: '', gstin: '', state_code: '', invoice_prefix: 'INV', po_prefix: 'PO', address: '', contact_email: '', contact_phone: '', invoice_declaration: '', udyam_no: '', website: '', iec_code: '', second_phone: '', deals_in: '', bank_name: '', bank_account_no: '', bank_ifsc: '', bank_branch: '', bill_part_numbers: 'all', gst_status_tracking: true };

// Categorical dot colours for the role chip — the dot only tells roles apart, it carries no
// status meaning, so green / amber / rose are deliberately absent here: on this screen those
// three are already spoken for by the Active / Invited / danger badges.
const ROLE_DOT: Record<string, string | undefined> = {
  owner: 'var(--chart-violet)',
  manager: 'var(--chart-blue)',
  salesman: 'var(--chart-teal)',
  accountant: 'var(--chart-pink)',
  warehouse: 'var(--ink-3)',
};

// Reuses the shared avatar chip at table scale. The owner keeps the class's amber fill; everyone
// else gets the neutral panel tone, so the one account that cannot be edited stands out.
const AVATAR_BASE = { width: '28px', height: '28px', minWidth: '28px', fontSize: '11px', borderRadius: 'var(--radius-md)' };
const AVATAR_STAFF = { ...AVATAR_BASE, background: 'var(--panel-2)', color: 'var(--ink-2)', border: '1px solid var(--line-2)' };

// Initials are derived from the name this page already loaded — a reading aid, never stored.
const initialsOf = (name: string, email: string) => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length > 0) {
    const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
    return (parts[0][0] + last).toUpperCase();
  }
  return (email || '?').charAt(0).toUpperCase();
};

// 'salesman' in the database, "Salesperson" on screen — one shared label list rather than a
// second copy that can drift. An unrecognised role is shown exactly as stored, not relabelled.
const roleLabel = (role: string) => (isRole(role) ? ROLE_LABELS[role] : role);
const sentenceCase = (value: string) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : '');

export default function SettingsClient({ initialTab = 'users', driveOutcome = null }: {
  initialTab?: SettingsTab;
  /** Set when Google has just sent the owner back here from connecting Google Drive. */
  driveOutcome?: { ok: boolean; message: string } | null;
}) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const { rows: users, loading: usersLoading, update: updateUser, reload: reloadUsers } = useCompanyTable<UserAccount>('users');
  const [feedback, setFeedback] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState({ name: '', email: '', role: 'salesman' });
  const [inviteError, setInviteError] = useState('');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [editingRole, setEditingRole] = useState('salesman');
  const [roleError, setRoleError] = useState('');
  const [roleSubmitting, setRoleSubmitting] = useState(false);
  const [userFilter, setUserFilter] = useState<UserFilter>('all');

  const { companies, activeCompany, loading: companiesLoading, addCompany, updateCompany, switchCompany, setStorefrontCompany, removeCompany } = useCompany();
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [companyForm, setCompanyForm] = useState(emptyCompanyForm);
  const [companyError, setCompanyError] = useState('');
  const [companySubmitting, setCompanySubmitting] = useState(false);
  const [companyListError, setCompanyListError] = useState('');
  const [deleteCompanyCandidate, setDeleteCompanyCandidate] = useState<Company | null>(null);
  const [deleteCompanyError, setDeleteCompanyError] = useState('');

  const inviteUser = async (event: FormEvent) => {
    event.preventDefault();
    setInviteError('');
    setInviteSubmitting(true);
    try {
      await sendInvite(invite.email, invite.name, invite.role);
      setInviteOpen(false);
      setFeedback(`Invite email sent to ${invite.email}.`);
      setInvite({ name: '', email: '', role: 'salesman' });
      await reloadUsers();
    } catch (error) {
      setInviteError(error instanceof Error ? error.message : 'Could not send the invite.');
    } finally {
      setInviteSubmitting(false);
    }
  };

  const saveRole = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingEmail) return;
    setRoleError('');
    setRoleSubmitting(true);
    try {
      await updateUser(editingEmail, { role: editingRole });
      setFeedback('User role updated.');
      setEditingEmail(null);
    } catch (error) {
      setRoleError(error instanceof Error ? error.message : 'Could not update this role.');
    } finally {
      setRoleSubmitting(false);
    }
  };

  const openAddCompany = () => {
    setEditingCompanyId(null);
    setCompanyForm(emptyCompanyForm);
    setCompanyError('');
    setCompanyModalOpen(true);
  };

  const openEditCompany = (company: Company) => {
    setEditingCompanyId(company.id);
    setCompanyForm({ name: company.name, gstin: company.gstin, state_code: company.state_code || '', invoice_prefix: company.invoice_prefix, po_prefix: company.po_prefix, address: company.address, contact_email: company.contact_email || '', contact_phone: company.contact_phone || '', invoice_declaration: company.invoice_declaration || '', udyam_no: company.udyam_no || '', website: company.website || '', iec_code: company.iec_code || '', second_phone: company.second_phone || '', deals_in: company.deals_in || '', bank_name: company.bank_name || '', bank_account_no: company.bank_account_no || '', bank_ifsc: company.bank_ifsc || '', bank_branch: company.bank_branch || '', bill_part_numbers: company.bill_part_numbers || 'all', gst_status_tracking: company.gst_status_tracking !== false });
    setCompanyError('');
    setCompanyModalOpen(true);
  };

  const saveCompany = async (event: FormEvent) => {
    event.preventDefault();
    setCompanyError('');
    setCompanySubmitting(true);
    try {
      // The state is the GSTIN's own when there is one; otherwise the one chosen, or none.
      const form = {
        ...companyForm,
        state_code: stateCodeOfGstin(companyForm.gstin) || companyForm.state_code || null,
        // Bank details as printed on the bill (lib/tally-invoice.ts): IFSC in capitals, the account
        // number without spaces.
        bank_name: companyForm.bank_name.trim(),
        bank_account_no: companyForm.bank_account_no.replace(/\s+/g, ''),
        bank_ifsc: companyForm.bank_ifsc.trim().toUpperCase(),
        bank_branch: companyForm.bank_branch.trim(),
      };
      if (editingCompanyId) {
        await updateCompany(editingCompanyId, form);
        setFeedback(`${companyForm.name} updated.`);
      } else {
        await addCompany(form);
        setFeedback(`${companyForm.name} added with no data of its own yet. Click "Set Active" when you're ready to switch to it.`);
      }
      setCompanyModalOpen(false);
    } catch (error) {
      setCompanyError(error instanceof Error ? error.message : 'Could not save this company.');
    } finally {
      setCompanySubmitting(false);
    }
  };

  const handleSetActiveCompany = async (id: string) => {
    const target = companies.find((c) => c.id === id);
    setCompanyListError('');
    try {
      await switchCompany(id);
      setFeedback(`You are now working in ${target?.name ?? 'that company'}. This changes what you see, not what anyone else sees.`);
    } catch (error) {
      setCompanyListError(error instanceof Error ? error.message : 'Could not switch the active company.');
    }
  };

  const handleSetStorefrontCompany = async (id: string) => {
    const target = companies.find((c) => c.id === id);
    setCompanyListError('');
    try {
      await setStorefrontCompany(id);
      setFeedback(`${target?.name ?? 'Company'}'s published listings now show on the public Website Catalog.`);
    } catch (error) {
      setCompanyListError(error instanceof Error ? error.message : 'Could not set the storefront company.');
    }
  };

  const confirmDeleteCompany = async () => {
    if (!deleteCompanyCandidate) return;
    setDeleteCompanyError('');
    const result = await removeCompany(deleteCompanyCandidate.id);
    if ('error' in result) {
      setDeleteCompanyError(result.error);
      return;
    }
    setFeedback(`${deleteCompanyCandidate.name} removed.`);
    setDeleteCompanyCandidate(null);
  };

  // Every count below is taken from the rows this page already loaded. There is no "last active"
  // or "invited on" column here because the user record carries no such field — a gap is correct,
  // an invented timestamp would not be.
  const activeUsers = users.filter((user) => user.status === 'active');
  const invitedUsers = users.filter((user) => user.status === 'invited');
  const hasOwnerAccount = users.some((user) => user.role === 'owner');

  const userTabs: Array<{ key: UserFilter; label: string; title: string; rows: UserAccount[] }> = [
    { key: 'all', label: 'All', title: 'People with access', rows: users },
    { key: 'active', label: 'Active', title: 'People who can sign in now', rows: activeUsers },
    { key: 'invited', label: 'Invited', title: 'Invitations still waiting', rows: invitedUsers },
  ];
  const activeUserTab = userTabs.find((tab) => tab.key === userFilter) ?? userTabs[0];
  const visibleUsers = activeUserTab.rows;

  const peopleSentence = [
    `${activeUsers.length} ${activeUsers.length === 1 ? 'person' : 'people'} can sign in`,
    invitedUsers.length > 0 ? `${invitedUsers.length} ${invitedUsers.length === 1 ? 'invitation is' : 'invitations are'} waiting` : '',
    hasOwnerAccount ? 'the owner account cannot be edited or removed' : '',
  ].filter(Boolean).join(' · ');

  // Which company YOU are working in — your own choice, not a shared setting. Switching here
  // moves this browser only; it used to move everybody, including anyone mid-invoice.
  const activeCompanyRow = activeCompany;
  const storefrontCompanyRow = companies.find((c) => c.is_storefront);
  const companySentence = [
    `${companies.length} ${companies.length === 1 ? 'company' : 'companies'}`,
    activeCompanyRow ? `you are working in ${activeCompanyRow.name}` : '',
    storefrontCompanyRow
      ? `${storefrontCompanyRow.name} is on the public Website Catalog`
      : 'no company is on the public Website Catalog',
  ].filter(Boolean).join(' · ');

  const companySummary = companies.length > 0
    ? ` · ${companies.length} ${companies.length === 1 ? 'company' : 'companies'}`
    : '';

  return <div>
    <div className="page-header">
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle">Your company details, who can use the ERP, Google Drive and backups{companySummary}</p>
      </div>
    </div>

    {feedback && <div className="alert alert-success mb-4" role="status">{feedback}</div>}
    {companyListError && <div className="alert alert-danger mb-4" role="alert">{companyListError}</div>}

    <div className="flex items-center justify-between gap-4 mb-6" style={{ flexWrap: 'wrap' }}>
      <div className="tabs" role="group" aria-label="Settings section">
        <button type="button" aria-pressed={activeTab === 'users'} className={`tab ${activeTab === 'users' ? 'active' : ''}`} onClick={() => setActiveTab('users')}>
          Users &amp; Access<span className="tab-count">{users.length}</span>
        </button>
        <button type="button" aria-pressed={activeTab === 'company'} className={`tab ${activeTab === 'company' ? 'active' : ''}`} onClick={() => setActiveTab('company')}>
          Companies<span className="tab-count">{companies.length}</span>
        </button>
        <button type="button" aria-pressed={activeTab === 'backups'} className={`tab ${activeTab === 'backups' ? 'active' : ''}`} onClick={() => setActiveTab('backups')}>
          Data Backups
        </button>
        <button type="button" aria-pressed={activeTab === 'drive'} className={`tab ${activeTab === 'drive' ? 'active' : ''}`} onClick={() => setActiveTab('drive')}>
          Google Drive
        </button>
        {/* The audit log grew into the Log Book, a page of its own in the menu. */}
        <Link href="/logbook" className="tab">Log Book</Link>
      </div>
      {/* True of this whole route, not decoration: /settings is gated by requireOwner(). */}
      <span className="text-muted flex items-center gap-2" style={{ fontSize: '12px' }}>
        <Lock size={14} /> Only the owner can open these settings
      </span>
    </div>

    {activeTab === 'users' && (
      <div className="table-wrap">
        <div className="tbl-toolbar">
          <div className="tbl-toolbar-title">
            <strong>{activeUserTab.title}</strong>
            <small>Only the owner can invite someone or change a role</small>
          </div>

          <div className="tabs" role="group" aria-label="Filter people by status">
            {userTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={userFilter === tab.key}
                className={`tab${userFilter === tab.key ? ' active' : ''}`}
                onClick={() => setUserFilter(tab.key)}
              >
                {tab.label}<span className="tab-count">{tab.rows.length}</span>
              </button>
            ))}
          </div>

          <div className="tbl-tools">
            <button className="btn btn-primary btn-sm" onClick={() => setInviteOpen(true)}>
              <UserPlus size={14} /> Invite User
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="erp-table">
            <thead>
              <tr>
                <th>User Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th className="text-right">Access</th>
              </tr>
            </thead>
            <tbody>
              {visibleUsers.map((user) => {
                const isOwnerAccount = user.role === 'owner';
                return (
                  <tr key={user.email}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span
                          className="profile-avatar"
                          aria-hidden="true"
                          style={isOwnerAccount ? AVATAR_BASE : AVATAR_STAFF}
                        >
                          {initialsOf(user.name, user.email)}
                        </span>
                        <span className="font-semibold">{user.name}</span>
                      </div>
                    </td>
                    <td className="text-muted">{user.email}</td>
                    <td>
                      <span
                        className="brand-chip"
                        style={{ '--brand-chip-color': ROLE_DOT[user.role] ?? 'var(--ink-3)' } as React.CSSProperties}
                      >
                        {roleLabel(user.role)}
                      </span>
                    </td>
                    <td>
                      {user.status === 'active' ? (
                        <span className="badge badge-success"><CheckCircle2 size={12} /> Active</span>
                      ) : user.status === 'invited' ? (
                        <span className="badge badge-warning"><Clock size={12} /> Invited</span>
                      ) : (
                        <span className="badge badge-muted">{sentenceCase(user.status) || '—'}</span>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          className="btn btn-ghost btn-sm"
                          disabled={isOwnerAccount}
                          title={isOwnerAccount ? 'The owner account cannot be edited or removed' : undefined}
                          onClick={() => { setEditingEmail(user.email); setEditingRole(user.role); setRoleError(''); }}
                        >
                          {isOwnerAccount ? <Lock size={14} /> : <Edit size={14} />} Edit Role
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {visibleUsers.length === 0 && (
                /* Three genuinely different situations, told apart rather than flattened into one
                   message: still loading, nobody at all, or nobody under this particular filter. */
                <tr><td colSpan={5}><div className="empty-state">
                  <p className="empty-state-title">{usersLoading ? 'Loading users…' : users.length === 0 ? 'No users yet' : 'Nobody in this list'}</p>
                  <p className="empty-state-desc">{usersLoading ? 'Fetching accounts for the active company.' : users.length === 0 ? 'Invite your first user to get started.' : 'Everyone with access is on another tab — try All.'}</p>
                </div></td></tr>
              )}
            </tbody>
          </table>
        </div>

        {users.length > 0 && (
          <div className="pager">
            <div className="pager-info">{peopleSentence}</div>
          </div>
        )}
      </div>
    )}

    {activeTab === 'company' && (
      <div className="table-wrap">
        <div className="tbl-toolbar">
          <div className="tbl-toolbar-title">
            <strong>Companies</strong>
            <small>Separate books, stock and invoice numbering</small>
          </div>
          <div className="tbl-tools">
            <button className="btn btn-primary btn-sm" onClick={openAddCompany}>
              <Plus size={14} /> Add Company
            </button>
          </div>
        </div>

        <p className="text-muted" style={{ fontSize: '12px', lineHeight: 1.55, padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
          Manage the businesses run through this ERP. Only one company can be active at a time — switch anytime. Only one company&apos;s published listings can show on the public Website Catalog at a time, too — that&apos;s independent of which one is &quot;active,&quot; so switching companies to work on something else never changes what the public site shows.
        </p>

        <div style={{ overflowX: 'auto' }}>
          <table className="erp-table">
            <thead><tr><th>Company</th><th>GSTIN</th><th>Invoice Prefix</th><th>PO Prefix</th><th>Status</th><th>Public Website Catalog</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div style={{ minWidth: 0 }}>
                      <div className="font-semibold">{c.name}</div>
                      {/* Only shown when the company actually has an address on file. */}
                      {c.address && <div className="text-muted truncate" style={{ fontSize: '11.5px', maxWidth: '260px' }}>{c.address}</div>}
                    </div>
                  </td>
                  <td>{c.gstin ? <span className="pn-chip">{c.gstin}</span> : <span className="text-muted">Not provided</span>}</td>
                  <td>{c.invoice_prefix ? <span className="pn-chip">{c.invoice_prefix}</span> : <span className="text-muted">—</span>}</td>
                  <td>{c.po_prefix ? <span className="pn-chip">{c.po_prefix}</span> : <span className="text-muted">—</span>}</td>
                  <td>{c.id === activeCompany?.id ? <span className="badge badge-success"><CheckCircle2 size={12} /> You are in this one</span> : <span className="badge badge-muted">Not open</span>}</td>
                  <td>
                    {c.is_storefront ? (
                      <span className="badge badge-success"><Globe size={12} /> Live on /catalog</span>
                    ) : (
                      <button className="btn btn-ghost btn-sm" onClick={() => handleSetStorefrontCompany(c.id)}><Globe size={14} /> Make Public</button>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-2">
                      {c.id !== activeCompany?.id && <button className="btn btn-secondary btn-sm" onClick={() => handleSetActiveCompany(c.id)}>Switch to this</button>}
                      <button className="btn btn-ghost btn-sm" onClick={() => openEditCompany(c)}><Edit size={14} /> Edit</button>
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--color-danger)' }}
                        disabled={c.id === activeCompany?.id || companies.length <= 1}
                        title={c.id === activeCompany?.id ? 'Switch to another company before deleting this one' : companies.length <= 1 ? 'At least one company must remain' : undefined}
                        onClick={() => { setDeleteCompanyError(''); setDeleteCompanyCandidate(c); }}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {companies.length === 0 && (
                <tr><td colSpan={7}><div className="empty-state"><p className="empty-state-title">{companiesLoading ? 'Loading companies…' : 'No companies yet'}</p><p className="empty-state-desc">{companiesLoading ? 'Fetching the businesses set up on this ERP.' : 'Add a company to start keeping its books.'}</p></div></td></tr>
              )}
            </tbody>
          </table>
        </div>

        {companies.length > 0 && (
          <div className="pager">
            <div className="pager-info">{companySentence}</div>
          </div>
        )}
      </div>
    )}

    {activeTab === 'drive' && <DrivePanel outcome={driveOutcome} />}

    {activeTab === 'backups' && <><BackupsPanel /><StartFreshCard /></>}

    {inviteOpen && <div className="modal-overlay"><div className="modal-box" style={{ maxWidth: '480px' }} role="dialog" aria-modal="true" aria-labelledby="invite-title"><form onSubmit={inviteUser}><div className="modal-header"><h3 id="invite-title" className="modal-title">Invite User</h3><button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={() => setInviteOpen(false)}>✕</button></div><div className="modal-body flex flex-col gap-4">{inviteError && <p className="form-error">{inviteError}</p>}<div className="form-group"><label className="form-label">Full Name</label><input required className="form-input" value={invite.name} onChange={(event) => setInvite({ ...invite, name: event.target.value })} /></div><div className="form-group"><label className="form-label">Email</label><input required type="email" className="form-input" value={invite.email} onChange={(event) => setInvite({ ...invite, email: event.target.value })} /></div><div className="form-group"><label className="form-label">Role</label><select className="form-input form-select" value={invite.role} onChange={(event) => setInvite({ ...invite, role: event.target.value })}><option value="manager">Manager</option><option value="salesman">Salesperson</option><option value="accountant">Accountant</option><option value="warehouse">Warehouse</option></select></div></div><div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setInviteOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={inviteSubmitting}>{inviteSubmitting ? 'Sending…' : 'Send Invite'}</button></div></form></div></div>}

    {editingEmail && <div className="modal-overlay"><div className="modal-box" style={{ maxWidth: '420px' }} role="dialog" aria-modal="true" aria-labelledby="role-title"><form onSubmit={saveRole}><div className="modal-header"><h3 id="role-title" className="modal-title">Edit User Role</h3></div><div className="modal-body flex flex-col gap-4">{roleError && <p className="form-error">{roleError}</p>}<div className="form-group"><label className="form-label">Role</label><select className="form-input form-select" value={editingRole} onChange={(event) => setEditingRole(event.target.value)}><option value="manager">Manager</option><option value="salesman">Salesperson</option><option value="accountant">Accountant</option><option value="warehouse">Warehouse</option></select></div></div><div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setEditingEmail(null)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={roleSubmitting}>{roleSubmitting ? 'Saving…' : 'Save Role'}</button></div></form></div></div>}

    {companyModalOpen && <div className="modal-overlay"><div className="modal-box" role="dialog" aria-modal="true" aria-labelledby="company-modal-title"><form onSubmit={saveCompany}>
      <div className="modal-header"><h3 id="company-modal-title" className="modal-title">{editingCompanyId ? 'Edit Company' : 'Add New Company'}</h3><button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={() => setCompanyModalOpen(false)}>✕</button></div>
      <div className="modal-body flex flex-col gap-4">
        {companyError && <p className="form-error">{companyError}</p>}
        <div className="form-group"><label className="form-label">Company Business Name *</label><input className="form-input" required value={companyForm.name} onChange={(event) => setCompanyForm({ ...companyForm, name: event.target.value })} /></div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label">GSTIN</label><input className="form-input" value={companyForm.gstin} onChange={(event) => setCompanyForm({ ...companyForm, gstin: event.target.value })} /></div>
          {/* Where the shop is decides IGST against CGST + SGST on every bill (lib/gst-supply.ts).
              A GSTIN states it; a company without one picks it here. */}
          <div className="form-group"><label className="form-label">State</label>
            {stateCodeOfGstin(companyForm.gstin)
              ? <input className="form-input" value={`${GST_STATES[stateCodeOfGstin(companyForm.gstin)]} (from GSTIN)`} disabled />
              : <select className="form-input form-select" value={companyForm.state_code} onChange={(event) => setCompanyForm({ ...companyForm, state_code: event.target.value })}>
                  <option value="">Choose your state</option>
                  {PLACE_OF_SUPPLY_OPTIONS.map((option) => <option key={option.code} value={option.code}>{option.name} ({option.code})</option>)}
                </select>}
          </div>
        </div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label">Invoice Prefix</label><input className="form-input" value={companyForm.invoice_prefix} onChange={(event) => setCompanyForm({ ...companyForm, invoice_prefix: event.target.value })} /></div>
          <div className="form-group"><label className="form-label">PO Prefix</label><input className="form-input" value={companyForm.po_prefix} onChange={(event) => setCompanyForm({ ...companyForm, po_prefix: event.target.value })} /></div>
        </div>
        <div className="form-group"><label className="form-label">Registered Office Address</label><textarea className="form-input" rows={2} value={companyForm.address} onChange={(event) => setCompanyForm({ ...companyForm, address: event.target.value })} /></div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label">Email</label><input type="email" className="form-input" placeholder="Optional" value={companyForm.contact_email} onChange={(event) => setCompanyForm({ ...companyForm, contact_email: event.target.value })} /></div>
          <div className="form-group"><label className="form-label">Phone</label><input className="form-input" placeholder="Optional" value={companyForm.contact_phone} onChange={(event) => setCompanyForm({ ...companyForm, contact_phone: event.target.value })} /></div>
        </div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label">Website</label><input className="form-input" placeholder="Optional, e.g. www.yourshop.com" value={companyForm.website} onChange={(event) => setCompanyForm({ ...companyForm, website: event.target.value })} /></div>
          <div className="form-group"><label className="form-label">MSME (Udyam) No.</label><input className="form-input" placeholder="Optional, e.g. UDYAM-CH-01-0001234" value={companyForm.udyam_no} onChange={(event) => setCompanyForm({ ...companyForm, udyam_no: event.target.value })} /></div>
        </div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label">IE Code (Import Export)</label><input className="form-input" placeholder="Optional" value={companyForm.iec_code} onChange={(event) => setCompanyForm({ ...companyForm, iec_code: event.target.value })} /></div>
        </div>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '-8px' }}>Printed at the top of every tax invoice; leave any of them blank to leave it off. Phone and email also show on published Website Catalog listings as a Request a Quote / Call button.</p>
        {/* The letterhead quotations are printed on (lib/letterhead.ts). */}
        <div className="form-section-head" style={{ marginTop: 4 }}><strong>Letterhead on quotations</strong></div>
        <div className="form-group"><label className="form-label" htmlFor="company-deals-in">Deals in</label><input id="company-deals-in" className="form-input" placeholder="Optional, e.g. All types of JCB spare parts" maxLength={90} value={companyForm.deals_in} onChange={(event) => setCompanyForm({ ...companyForm, deals_in: event.target.value })} /></div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label" htmlFor="company-second-phone">Second mobile</label><input id="company-second-phone" className="form-input" inputMode="tel" placeholder="Optional" maxLength={20} value={companyForm.second_phone} onChange={(event) => setCompanyForm({ ...companyForm, second_phone: event.target.value })} /></div>
        </div>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '-8px' }}>The letterhead also shows the name, GSTIN, phone and address typed above.</p>
        {/* The shop's bank account, printed at the foot of every bill so customers can pay into it
            (lib/tally-invoice.ts). Left off the bill while the account number is blank. */}
        <div className="form-section-head" style={{ marginTop: 4 }}><strong>Bank details on bills</strong></div>
        <div className="form-grid-2">
          <div className="form-group"><label className="form-label" htmlFor="company-bank-name">Bank name</label><input id="company-bank-name" className="form-input" placeholder="e.g. State Bank of India" maxLength={80} value={companyForm.bank_name} onChange={(event) => setCompanyForm({ ...companyForm, bank_name: event.target.value })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="company-bank-account">Account number</label><input id="company-bank-account" className="form-input" inputMode="numeric" placeholder="e.g. 12345678901" maxLength={34} value={companyForm.bank_account_no} onChange={(event) => setCompanyForm({ ...companyForm, bank_account_no: event.target.value })} /></div>
        </div>
        <div className="form-grid-2">
          <div className="form-group">
            <label className="form-label" htmlFor="company-bank-ifsc">IFSC code</label>
            <input id="company-bank-ifsc" className="form-input" placeholder="e.g. SBIN0001234" maxLength={11} value={companyForm.bank_ifsc} onChange={(event) => setCompanyForm({ ...companyForm, bank_ifsc: event.target.value.toUpperCase() })} />
            {companyForm.bank_ifsc.trim() !== '' && !isIfsc(companyForm.bank_ifsc) && <span className="form-error">An IFSC is 11 characters: 4 letters, a 0, then 6 letters or digits (e.g. SBIN0001234).</span>}
          </div>
          <div className="form-group"><label className="form-label" htmlFor="company-bank-branch">Branch</label><input id="company-bank-branch" className="form-input" placeholder="e.g. Sector 17, Chandigarh" maxLength={80} value={companyForm.bank_branch} onChange={(event) => setCompanyForm({ ...companyForm, bank_branch: event.target.value })} /></div>
        </div>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '-8px' }}>Printed at the bottom of every bill, so customers can pay into your account. Leave the account number blank to keep bank details off the bill.</p>
        {/* Printed at the foot of every tax invoice (lib/tally-invoice.ts). */}
        <div className="form-group"><label className="form-label">Invoice Declaration</label><textarea className="form-input" rows={2} placeholder="We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct." value={companyForm.invoice_declaration} onChange={(event) => setCompanyForm({ ...companyForm, invoice_declaration: event.target.value })} /></div>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '-8px' }}>Printed on every tax invoice. Your state is taken from the GSTIN above. Leave it blank to use the standard declaration.</p>
        {/* Part numbers on bills are optional (lib/tally-invoice.ts PART_NUMBER_CHOICES). */}
        <div className="form-group">
          <label className="form-label" htmlFor="company-bill-part-numbers">Part numbers on bills</label>
          <select id="company-bill-part-numbers" className="form-input form-select" value={companyForm.bill_part_numbers} onChange={(event) => setCompanyForm({ ...companyForm, bill_part_numbers: event.target.value })}>
            {PART_NUMBER_CHOICES.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
          </select>
        </div>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '-8px' }}>Printed in small type under each part&apos;s name. A made-up code is one the ERP gave a part added without its real number, like BKT-P127. Bills already made follow the new choice too, when they are next opened or printed.</p>
        {/* GST status of customers is optional (lib/gstin.ts gstStatusWarning). */}
        <label className="flex items-center gap-2 text-sm" style={{ cursor: 'pointer' }}>
          <input id="company-gst-status-tracking" type="checkbox" checked={companyForm.gst_status_tracking} onChange={(event) => setCompanyForm({ ...companyForm, gst_status_tracking: event.target.checked })} />
          Track customers&apos; GST status (Active, Suspended, Cancelled)
        </label>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '-8px' }}>On: customers get a GST status box to note what the GST portal shows, and bills warn before billing a cancelled or suspended GSTIN. Off: no box, no badge and no warning. Statuses already noted are kept for when it is switched back on.</p>
      </div>
      <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setCompanyModalOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={companySubmitting}>{companySubmitting ? 'Saving…' : editingCompanyId ? 'Save Changes' : 'Add Company'}</button></div>
    </form></div></div>}

    {deleteCompanyCandidate && <div className="modal-overlay"><div className="modal-box" style={{ maxWidth: '440px' }} role="dialog" aria-modal="true" aria-labelledby="delete-company-title">
      <div className="modal-header"><h3 id="delete-company-title" className="modal-title">Delete company?</h3></div>
      <div className="modal-body">
        <p>This will permanently remove <strong>{deleteCompanyCandidate.name}</strong> and every record that belongs to it (products, customers, suppliers, invoices, purchase orders, expenses). This cannot be undone.</p>
        {deleteCompanyError && <p className="form-error mt-2">{deleteCompanyError}</p>}
      </div>
      <div className="modal-footer"><button className="btn btn-secondary" onClick={() => setDeleteCompanyCandidate(null)}>Cancel</button><button className="btn btn-danger" onClick={confirmDeleteCompany}>Delete Company</button></div>
    </div></div>}
  </div>;
}
