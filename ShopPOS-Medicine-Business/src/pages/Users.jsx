import { useCallback, useEffect, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Modal, Field, Notice, ErrorNotice, Badge } from '../components/UI.jsx';
import { PERMISSION_DEFS } from '../../core/schema.mjs';
import { prettyDate } from '../lib/format.js';

const ROLE_LABELS = { admin: 'Administrator', manager: 'Manager', cashier: 'Cashier', custom: 'Custom' };
const CASHIER_DEFAULT = ['dashboard', 'pos', 'invoices', 'sale_returns', 'customers', 'stock'];
const EMPTY = { id: null, username: '', full_name: '', role: 'cashier', active: true, password: '', permissions: [...CASHIER_DEFAULT] };

export default function Users() {
  const { api, user, notify, confirm } = useApp();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try { setRows(await api.call('listUsers')); }
    catch (e) { setError(e.message); }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const openNew = () => { setFormError(''); setForm({ ...EMPTY, permissions: [...CASHIER_DEFAULT] }); };
  const openEdit = (u) => { setFormError(''); setForm({ ...u, password: '', permissions: u.role === 'admin' ? PERMISSION_DEFS.map((p) => p.key) : [...(u.permissions || [])] }); };
  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setRole = (role) => setForm((f) => ({
    ...f, role,
    permissions: role === 'admin' ? PERMISSION_DEFS.map((p) => p.key) : role === 'cashier' ? [...CASHIER_DEFAULT] : role === 'manager' ? PERMISSION_DEFS.map((p) => p.key).filter((k) => !['users', 'backup', 'settings'].includes(k)) : f.permissions
  }));
  const togglePerm = (key) => setForm((f) => ({ ...f, permissions: f.permissions.includes(key) ? f.permissions.filter((p) => p !== key) : [...f.permissions, key] }));

  const save = async (e) => {
    e.preventDefault(); if (busy) return;
    if (form.id === user.id && !form.active) { setFormError('You cannot disable the account you are signed in with.'); return; }
    setBusy(true); setFormError('');
    try {
      const payload = { ...form, permissions: form.role === 'admin' ? PERMISSION_DEFS.map((p) => p.key) : form.permissions };
      const saved = await api.call('saveUser', [payload]);
      notify(`User "${saved.username}" saved.`);
      setForm(null); await load();
      if (saved.id === user.id) notify('Your own account changed. Sign out and in again to refresh your permissions.', 'info');
    } catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  };

  const disable = async (u) => {
    if (u.id === user.id) { notify('You cannot disable your own account.', 'error'); return; }
    const ok = await confirm({ title: 'Disable user?', message: `Disable "${u.username}" (${u.full_name})? They will not be able to sign in. You can enable the account again at any time.`, confirmLabel: 'Disable User', tone: 'danger' });
    if (!ok) return;
    try { await api.call('saveUser', [{ ...u, active: false, password: '' }]); notify(`User "${u.username}" disabled.`); await load(); }
    catch (err) { notify(err.message, 'error'); }
  };

  const cols = [
    { key: 'username', label: 'User name', render: (u) => <div><b className="mono">{u.username}</b>{u.id === user.id && <span className="you-tag">you</span>}</div> },
    { key: 'full_name', label: 'Full name' },
    { key: 'role', label: 'Role', render: (u) => <Badge tone={u.role === 'admin' ? 'danger' : u.role === 'manager' ? 'info' : 'neutral'}>{ROLE_LABELS[u.role] || u.role}</Badge> },
    { key: 'permissions', label: 'Permissions', render: (u) => u.role === 'admin' ? <span className="muted">All permissions</span> : <span title={(u.permissions || []).join(', ')}>{u.permissions?.length || 0} of {PERMISSION_DEFS.length}</span> },
    { key: 'active', label: 'State', render: (u) => <Badge tone={u.active ? 'ok' : 'neutral'}>{u.active ? 'Active' : 'Disabled'}</Badge> },
    { key: 'created_at', label: 'Created', render: (u) => prettyDate(u.created_at) },
    { key: 'actions', label: 'Actions', width: 165, render: (u) => <div className="row-actions"><Button size="xs" onClick={() => openEdit(u)}>Edit / Password</Button>{u.active && u.id !== user.id && <Button size="xs" variant="danger-soft" onClick={() => disable(u)}>Disable</Button>}</div> }
  ];

  const groups = [
    ['Selling', ['dashboard', 'pos', 'invoices', 'sale_returns', 'edit_price', 'discount', 'view_cost']],
    ['Catalogue & Stock', ['products', 'categories', 'barcodes', 'stock', 'purchases', 'purchase_returns']],
    ['Parties & Money', ['customers', 'suppliers', 'ledgers', 'cash', 'expenses', 'accounts']],
    ['Management', ['reports', 'settings', 'backup', 'users']]
  ];

  return (
    <div className="page-pad">
      <PageHead title="Users & Permissions" subtitle="Give each staff member their own sign in and limit what they can open or change." actions={<Button variant="primary" onClick={openNew}>＋ New User</Button>} />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <div className="panel"><DataTable columns={cols} rows={rows} empty="No users found." rowClass={(u) => (!u.active ? 'row-inactive' : '')} /></div>
      <div className="ledger-note">Administrators can do everything. Other roles only see menu items and buttons allowed by their permissions. The desktop app checks permissions again when saving, so a restricted user cannot bypass the screen. Changes to your own account take effect after you sign out and sign in again.</div>

      {form && (
        <Modal
          title={form.id ? `Edit User — ${form.username}` : 'New User'} subtitle={form.id ? 'Leave the password blank to keep the current password.' : 'Create a sign in for a staff member.'} onClose={() => setForm(null)} size="lg"
          footer={<><Button onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" type="submit" form="user-form" disabled={busy}>{busy ? 'Saving…' : 'Save User'}</Button></>}
        >
          <form id="user-form" onSubmit={save} className="form-grid">
            {formError && <Notice tone="error" onClose={() => setFormError('')}>{formError}</Notice>}
            <div className="form-grid-4">
              <Field label="User name" required><input className="input" value={form.username} onChange={(e) => setField('username', e.target.value)} autoFocus placeholder="e.g. cashier1" autoComplete="off" /></Field>
              <Field label="Full name" required><input className="input" value={form.full_name} onChange={(e) => setField('full_name', e.target.value)} placeholder="e.g. Ahmed Khan" /></Field>
              <Field label="Role" required><select className="input" value={form.role} onChange={(e) => setRole(e.target.value)}><option value="admin">Administrator</option><option value="manager">Manager</option><option value="cashier">Cashier</option><option value="custom">Custom</option></select></Field>
              <Field label={form.id ? 'New password (optional)' : 'Password'} required={!form.id} hint="At least 4 characters."><input className="input" type="password" value={form.password} onChange={(e) => setField('password', e.target.value)} autoComplete="new-password" placeholder={form.id ? 'Leave blank to keep' : 'Set a password'} /></Field>
            </div>
            <label className="check-inline"><input type="checkbox" checked={!!form.active} onChange={(e) => setField('active', e.target.checked)} /> Active (can sign in)</label>
            <div className="perm-box">
              <div className="perm-head"><div><b>Permissions</b><span>{form.role === 'admin' ? 'Administrator always has every permission.' : 'Tick the screens and actions this user may use.'}</span></div>{form.role !== 'admin' && <div className="perm-bulk"><Button size="xs" onClick={() => setField('permissions', PERMISSION_DEFS.map((p) => p.key))}>Select All</Button><Button size="xs" onClick={() => setField('permissions', [])}>Clear All</Button></div>}</div>
              {groups.map(([title, keys]) => (
                <div className="perm-group" key={title}>
                  <div className="perm-group-title">{title}</div>
                  <div className="perm-grid">
                    {keys.map((key) => { const def = PERMISSION_DEFS.find((p) => p.key === key); return (
                      <label key={key} className={`perm-item ${form.role === 'admin' ? 'disabled' : ''}`}><input type="checkbox" checked={form.permissions.includes(key)} disabled={form.role === 'admin'} onChange={() => togglePerm(key)} /><span>{def?.label || key}</span></label>
                    ); })}
                  </div>
                </div>
              ))}
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
