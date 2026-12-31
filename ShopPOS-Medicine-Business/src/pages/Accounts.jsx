import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Modal, Field, ErrorNotice, Notice, StatCard, Badge } from '../components/UI.jsx';
import { money, prettyDate, todayISO } from '../lib/format.js';

const EMPTY = { id: null, name: '', type: 'cash', account_no: '', opening_balance: '0', active: true };

export default function Accounts() {
  const { api, settings, notify } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState('');
  const [transfer, setTransfer] = useState(null);
  const [transferError, setTransferError] = useState('');
  const [ledger, setLedger] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try { setRows(await api.call('listAccounts')); }
    catch (e) { setError(e.message); }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => rows.reduce((t, a) => {
    if (a.active) { t[a.type] += Number(a.balance); t.total += Number(a.balance); }
    return t;
  }, { cash: 0, bank: 0, total: 0 }), [rows]);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const saveAccount = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setFormError('');
    try {
      const saved = await api.call('saveAccount', [{ ...form, opening_balance: Number(form.opening_balance) || 0, active: !!form.active }]);
      notify(`Account "${saved.name}" saved.`); setForm(null); await load();
    } catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  };

  const openTransfer = () => {
    const active = rows.filter((a) => a.active);
    setTransferError('');
    setTransfer({ from_account_id: String(active.find((a) => a.type === 'cash')?.id || active[0]?.id || ''), to_account_id: String(active.find((a) => a.type === 'bank' && a.id !== (active.find((x) => x.type === 'cash')?.id))?.id || active[1]?.id || ''), date: todayISO(), amount: '', notes: '' });
  };
  const saveTransfer = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setTransferError('');
    try {
      const res = await api.call('transfer', [{ ...transfer, from_account_id: Number(transfer.from_account_id), to_account_id: Number(transfer.to_account_id), amount: Number(transfer.amount) }]);
      notify(`Transfer ${res.ref_no} saved: ${money(res.amount, sym)} from ${res.from} to ${res.to}.`); setTransfer(null); await load();
    } catch (err) { setTransferError(err.message); }
    finally { setBusy(false); }
  };

  const openLedger = async (row) => {
    try { setLedger(await api.call('getAccountLedger', [row.id, {}])); }
    catch (e) { notify(e.message, 'error'); }
  };

  const cols = [
    { key: 'name', label: 'Account', render: (a) => <div><b>{a.name}</b>{a.account_no && <div className="muted">A/C {a.account_no}</div>}</div> },
    { key: 'type', label: 'Type', render: (a) => <Badge tone={a.type === 'cash' ? 'ok' : 'info'}>{a.type === 'cash' ? 'Cash' : 'Bank'}</Badge> },
    { key: 'opening_balance', label: 'Opening balance', align: 'right', render: (a) => money(a.opening_balance, sym) },
    { key: 'balance', label: 'Current balance', align: 'right', render: (a) => <b className={Number(a.balance) < 0 ? 'text-red' : ''}>{money(a.balance, sym)}</b> },
    { key: 'txn_count', label: 'Transactions', align: 'center' },
    { key: 'active', label: 'State', render: (a) => <Badge tone={a.active ? 'ok' : 'neutral'}>{a.active ? 'Active' : 'Inactive'}</Badge> },
    { key: 'actions', label: 'Actions', width: 160, render: (a) => <div className="row-actions"><Button size="xs" onClick={() => openLedger(a)}>Ledger</Button><Button size="xs" onClick={() => { setFormError(''); setForm({ ...a, opening_balance: String(a.opening_balance) }); }}>Edit</Button></div> }
  ];

  const ledgerCols = [
    { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) },
    { key: 'description', label: 'Description', render: (r) => r.description || <span className="muted">—</span> },
    { key: 'type', label: 'Type', render: (r) => <Badge tone={r.type === 'in' ? 'ok' : 'warn'}>{r.type === 'in' ? 'Money in' : 'Money out'}</Badge> },
    { key: 'amount', label: 'Amount', align: 'right', render: (r) => <span className={r.type === 'in' ? 'text-green' : 'text-red'}>{r.type === 'in' ? '+' : '−'}{money(r.amount, sym)}</span> },
    { key: 'running', label: 'Balance', align: 'right', render: (r) => <b>{money(r.running, sym)}</b> }
  ];

  return (
    <div className="page-pad">
      <PageHead title="Accounts Management" subtitle="Cash in hand, bank accounts, balances, transfers and a complete account ledger." actions={<><Button onClick={openTransfer} disabled={rows.filter((a) => a.active).length < 2}>⇄ Transfer Between Accounts</Button><Button variant="primary" onClick={() => { setFormError(''); setForm({ ...EMPTY }); }}>＋ New Account</Button></>} />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <div className="stats-grid stats-grid-4">
        <StatCard icon="▣" tone="green" label="Cash in hand" value={money(stats.cash, sym)} sub="All active cash accounts" />
        <StatCard icon="▤" tone="blue" label="Bank balances" value={money(stats.bank, sym)} sub="All active bank accounts" />
        <StatCard icon="Σ" tone="teal" label="Total cash & bank" value={money(stats.total, sym)} sub="Used for supplier payments and expenses" />
        <StatCard icon="≡" tone="amber" label="Accounts" value={`${rows.filter((a) => a.active).length} active`} sub={`${rows.length} total accounts`} />
      </div>
      <div className="panel"><DataTable columns={cols} rows={rows} empty="No accounts." rowClass={(a) => (!a.active ? 'row-inactive' : '')} /></div>
      <div className="ledger-note">Account balances come from saved sales receipts, purchase payments, customer receipts, supplier payments, expenses, refunds and transfers. You can edit the opening balance to correct a setup mistake.</div>

      {form && (
        <Modal title={form.id ? 'Edit Account' : 'New Account'} subtitle="Opening balance is the starting amount for this account. Changes adjust the current balance by the same amount." onClose={() => setForm(null)} size="sm"
          footer={<><Button onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" type="submit" form="account-form" disabled={busy}>{busy ? 'Saving…' : 'Save Account'}</Button></>}>
          <form id="account-form" onSubmit={saveAccount} className="form-grid">
            {formError && <Notice tone="error">{formError}</Notice>}
            <Field label="Account name" required><input className="input" value={form.name} onChange={(e) => setField('name', e.target.value)} autoFocus placeholder="e.g. Cash in Hand, Meezan Bank" /></Field>
            <div className="form-grid-2">
              <Field label="Account type" required><select className="input" value={form.type} onChange={(e) => setField('type', e.target.value)}><option value="cash">Cash</option><option value="bank">Bank</option></select></Field>
              <Field label="Account number (optional)"><input className="input" value={form.account_no} onChange={(e) => setField('account_no', e.target.value)} placeholder="Bank account / last 4 digits" /></Field>
            </div>
            <Field label="Opening balance"><input className="input" type="number" step="0.01" value={form.opening_balance} onChange={(e) => setField('opening_balance', e.target.value)} /></Field>
            <label className="check-inline"><input type="checkbox" checked={!!form.active} onChange={(e) => setField('active', e.target.checked)} /> Active (available for new payments and receipts)</label>
          </form>
        </Modal>
      )}

      {transfer && (
        <Modal title="Transfer Between Accounts" subtitle="Moves money between two of your own accounts. It does not change sales, purchases or profit." onClose={() => setTransfer(null)} size="sm"
          footer={<><Button onClick={() => setTransfer(null)}>Cancel</Button><Button variant="primary" type="submit" form="transfer-form" disabled={busy}>{busy ? 'Saving…' : 'Save Transfer'}</Button></>}>
          <form id="transfer-form" onSubmit={saveTransfer} className="form-grid">
            {transferError && <Notice tone="error">{transferError}</Notice>}
            <div className="form-grid-2">
              <Field label="From account" required><select className="input" value={transfer.from_account_id} onChange={(e) => setTransfer((t) => ({ ...t, from_account_id: e.target.value }))}>{rows.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name} — {money(a.balance, sym)}</option>)}</select></Field>
              <Field label="To account" required><select className="input" value={transfer.to_account_id} onChange={(e) => setTransfer((t) => ({ ...t, to_account_id: e.target.value }))}>{rows.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name} — {money(a.balance, sym)}</option>)}</select></Field>
            </div>
            <div className="form-grid-2">
              <Field label="Date" required><input className="input" type="date" value={transfer.date} onChange={(e) => setTransfer((t) => ({ ...t, date: e.target.value }))} /></Field>
              <Field label="Amount" required><input className="input" type="number" min="0" step="0.01" value={transfer.amount} onChange={(e) => setTransfer((t) => ({ ...t, amount: e.target.value }))} placeholder="0.00" /></Field>
            </div>
            <Field label="Notes"><input className="input" value={transfer.notes} onChange={(e) => setTransfer((t) => ({ ...t, notes: e.target.value }))} placeholder="e.g. Cash deposited to bank" /></Field>
          </form>
        </Modal>
      )}

      {ledger && (
        <Modal title={`Account Ledger — ${ledger.account.name}`} subtitle={`Opening ${money(ledger.opening, sym)} • In ${money(ledger.totals.in, sym)} • Out ${money(ledger.totals.out, sym)} • Closing ${money(ledger.totals.closing, sym)}`} onClose={() => setLedger(null)} size="lg" footer={<Button onClick={() => setLedger(null)}>Close</Button>}>
          <div className="table-wrap">
            <table className="grid">
              <thead><tr><th>Date</th><th>Description</th><th>Type</th><th style={{ textAlign: 'right' }}>Amount</th><th style={{ textAlign: 'right' }}>Balance</th></tr></thead>
              <tbody>
                <tr><td>—</td><td><b>Opening balance</b></td><td>—</td><td /><td className="num"><b>{money(ledger.opening, sym)}</b></td></tr>
                {ledger.rows.length === 0 && <tr><td colSpan={5} className="table-empty">No transactions in this account yet.</td></tr>}
                {ledger.rows.map((r) => <tr key={r.id}><td>{prettyDate(r.date)}</td><td>{r.description}</td><td><Badge tone={r.type === 'in' ? 'ok' : 'warn'}>{r.type === 'in' ? 'Money in' : 'Money out'}</Badge></td><td className="num">{r.type === 'in' ? '+' : '−'}{money(r.amount, sym)}</td><td className="num"><b>{money(r.running, sym)}</b></td></tr>)}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
    </div>
  );
}
