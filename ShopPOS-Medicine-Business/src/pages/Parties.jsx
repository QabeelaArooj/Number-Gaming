import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Modal, Field, SearchBox, Toolbar, Badge, ErrorNotice, Notice } from '../components/UI.jsx';
import { money, number } from '../lib/format.js';

const EMPTY = { id: null, code: '', name: '', phone: '', address: '', town: '', opening_balance: '0', active: true };

export default function Parties({ type }) {
  const { api, settings, can, notify, confirm, navigate } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const isCustomer = type === 'customer';
  const label = isCustomer ? 'Customer' : 'Supplier';
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try { setRows(await api.call('listParties', [type, search])); }
    catch (e) { setError(e.message); }
  }, [api, type, search]);
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [load]);

  const visible = useMemo(() => rows.filter((r) => showInactive || r.active), [rows, showInactive]);
  const totals = useMemo(() => visible.reduce((t, r) => {
    const b = Number(r.balance) || 0;
    if (b > 0) t.positive = Math.round((t.positive + b) * 100) / 100;
    else t.negative = Math.round((t.negative + b) * 100) / 100;
    return t;
  }, { positive: 0, negative: 0 }), [visible]);

  const openNew = () => { setModalError(''); setForm({ ...EMPTY }); };
  const openEdit = (r) => { setModalError(''); setForm({ ...r, opening_balance: String(r.opening_balance) }); };
  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setModalError('');
    try {
      const saved = await api.call('saveParty', [type, {
        ...form, opening_balance: Number(form.opening_balance) || 0, active: !!form.active
      }]);
      notify(`${label} "${saved.name}" saved.`);
      setForm(null);
      await load();
    } catch (err) { setModalError(err.message); }
    finally { setBusy(false); }
  };

  const remove = async (r) => {
    const ok = await confirm({ title: `Delete ${label.toLowerCase()}?`, message: `Delete "${r.name}"? This works only when the record has no transactions. Otherwise mark it inactive.`, confirmLabel: 'Delete', tone: 'danger' });
    if (!ok) return;
    try { await api.call('deleteParty', [type, r.id]); notify(`${label} deleted.`); await load(); }
    catch (err) { notify(err.message, 'error'); }
  };

  const columns = [
    { key: 'code', label: 'Code', width: 105, render: (r) => <span className="mono">{r.code}</span> },
    { key: 'name', label: label, render: (r) => <div><b>{r.name}</b>{r.address && <div className="muted">{r.address}</div>}</div> },
    { key: 'phone', label: 'Phone', render: (r) => <div>{r.phone || <span className="muted">—</span>}{isCustomer && r.town ? <div className="muted">Town: {r.town}</div> : null}</div> },
    { key: 'opening_balance', label: 'Opening', align: 'right', render: (r) => money(r.opening_balance, sym) },
    { key: 'balance', label: isCustomer ? 'Balance receivable' : 'Balance payable', align: 'right', render: (r) => <b className={Number(r.balance) > 0 ? (isCustomer ? 'text-red' : 'text-amber') : Number(r.balance) < 0 ? 'text-green' : ''}>{money(r.balance, sym)}</b> },
    { key: 'state', label: 'State', width: 95, render: (r) => <Badge tone={!r.active ? 'neutral' : Number(r.balance) > 0 ? 'warn' : 'ok'}>{!r.active ? 'Inactive' : Number(r.balance) > 0 ? (isCustomer ? 'Owes' : 'Payable') : Number(r.balance) < 0 ? 'Advance' : 'Clear'}</Badge> },
    { key: 'actions', label: 'Actions', width: 205, render: (r) => (
      <div className="row-actions" onClick={(e) => e.stopPropagation()}>
        {can('ledgers') && <Button size="xs" onClick={() => navigate(isCustomer ? 'customer-ledger' : 'supplier-ledger', { partyId: r.id })}>Ledger</Button>}
        <Button size="xs" onClick={() => openEdit(r)}>Edit</Button>
        <Button size="xs" variant="danger-soft" onClick={() => remove(r)}>Delete</Button>
      </div>
    ) }
  ];

  return (
    <div className="page-pad">
      <PageHead
        title={`${label} Management`}
        subtitle={isCustomer ? 'Keep customer accounts, phone numbers and opening balances for credit sales.' : 'Keep supplier accounts, phone numbers and opening balances for credit purchases.'}
        actions={<Button variant="primary" onClick={openNew}>＋ New {label}</Button>}
      />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder={`Search ${label.toLowerCase()} by name, code or phone…`} />
        <label className="check-inline"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive</label>
        <div className="toolbar-spacer" />
        <div className="toolbar-sum"><span>{isCustomer ? 'Total receivable' : 'Total payable'}: <b>{money(totals.positive, sym)}</b></span><span>{isCustomer ? 'Customer advances' : 'Supplier advances'}: <b>{money(Math.abs(totals.negative), sym)}</b></span><span><b>{number(visible.length)}</b> records</span></div>
      </Toolbar>
      <div className="panel">
        <DataTable columns={columns} rows={visible} empty={`No ${label.toLowerCase()} records found.`} rowClass={(r) => (!r.active ? 'row-inactive' : '')} />
      </div>

      {form && (
        <Modal
          title={form.id ? `Edit ${label}` : `New ${label}`}
          subtitle="Opening balance: positive means the party owes the shop. Negative means an advance." 
          onClose={() => setForm(null)} size="md"
          footer={<><Button onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" form="party-form" type="submit" disabled={busy}>{busy ? 'Saving…' : `Save ${label}`}</Button></>}
        >
          <form id="party-form" onSubmit={save} className="form-grid">
            {modalError && <Notice tone="error">{modalError}</Notice>}
            <div className="form-grid-2">
              <Field label={`${label} name`} required><input className="input" value={form.name} onChange={(e) => setField('name', e.target.value)} autoFocus placeholder={isCustomer ? 'e.g. Walk-in Customer / Ali Traders' : 'e.g. Karachi Wholesale Mart'} /></Field>
              <Field label="Code" hint="Leave blank to generate automatically."><input className="input" value={form.code} onChange={(e) => setField('code', e.target.value)} placeholder="Auto" /></Field>
            </div>
            <div className="form-grid-2">
              <Field label="Phone"><input className="input" value={form.phone} onChange={(e) => setField('phone', e.target.value)} placeholder="03xx-xxxxxxx" /></Field>
              {isCustomer && <Field label="Town" required><input className="input" value={form.town || ''} onChange={(e) => setField('town', e.target.value)} placeholder="Customer town" /></Field>}
              <Field label="Opening balance"><input className="input" type="number" step="0.01" value={form.opening_balance} onChange={(e) => setField('opening_balance', e.target.value)} /></Field>
            </div>
            <Field label="Address"><textarea className="input textarea" rows={2} value={form.address} onChange={(e) => setField('address', e.target.value)} placeholder="Shop / street / area" /></Field>
            <label className="check-inline"><input type="checkbox" checked={!!form.active} onChange={(e) => setField('active', e.target.checked)} /> Active (available in new transactions)</label>
          </form>
        </Modal>
      )}
    </div>
  );
}
