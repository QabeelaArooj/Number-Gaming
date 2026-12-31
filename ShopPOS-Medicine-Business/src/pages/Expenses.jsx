import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Toolbar, Field, SearchBox, ErrorNotice, Notice, StatCard, Badge } from '../components/UI.jsx';
import { money, prettyDate, todayISO } from '../lib/format.js';
import { exportCsv } from '../lib/files.js';

const EMPTY = () => ({ date: todayISO(), category: 'Rent', description: '', amount: '', account_id: '', paid_to: '', reference: '' });

export default function Expenses() {
  const { api, settings, notify, confirm } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [categories, setCategories] = useState(['Rent', 'Utilities', 'Salaries', 'Transport', 'Maintenance', 'Marketing', 'Packaging', 'Tax & Fees', 'Other']);
  const [accounts, setAccounts] = useState([]);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(EMPTY());
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadMasters = useCallback(async () => {
    try {
      const [a, c] = await Promise.all([api.call('listAccounts'), api.call('expenseCategories')]);
      setAccounts(a); if (Array.isArray(c) && c.length) setCategories(c);
      setForm((f) => ({ ...f, account_id: f.account_id || String(a.find((x) => x.active && x.type === 'cash')?.id || a.find((x) => x.active)?.id || '') }));
    } catch (e) { setError(e.message); }
  }, [api]);
  useEffect(() => { loadMasters(); }, [loadMasters]);

  const load = useCallback(async () => {
    setError('');
    try { setRows(await api.call('listExpenses', [{ search, from, to }])); }
    catch (e) { setError(e.message); }
  }, [api, search, from, to]);
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [load]);

  const stats = useMemo(() => {
    const total = rows.reduce((s, r) => s + Number(r.amount), 0);
    const today = rows.filter((r) => r.date === todayISO()).reduce((s, r) => s + Number(r.amount), 0);
    const byCat = new Map();
    for (const r of rows) byCat.set(r.category, (byCat.get(r.category) || 0) + Number(r.amount));
    const top = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];
    return { total, today, top: top ? `${top[0]} (${money(top[1], sym)})` : '—' };
  }, [rows, sym]);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setFormError('');
    try {
      const saved = await api.call('createExpense', [{ ...form, amount: Number(form.amount), account_id: Number(form.account_id) }]);
      notify(`Expense ${saved.voucher_no} saved for ${money(saved.amount, sym)}. Account balance reduced.`);
      setForm((f) => ({ ...f, description: '', amount: '', paid_to: '', reference: '' }));
      await load(); await loadMasters();
    } catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  };

  const remove = async (r) => {
    const ok = await confirm({ title: 'Delete expense?', message: `Delete ${r.voucher_no} (${r.category}, ${money(r.amount, sym)})? The amount will be put back into ${r.account_name}. This cannot be undone.`, confirmLabel: 'Delete Expense', tone: 'danger' });
    if (!ok) return;
    try { await api.call('deleteExpense', [r.id]); notify(`Expense ${r.voucher_no} deleted and account restored.`); await load(); await loadMasters(); }
    catch (err) { notify(err.message, 'error'); }
  };

  const onExport = async () => {
    try {
      const res = await exportCsv(api, `expenses-${todayISO()}`, [
        { label: 'Voucher no', key: 'voucher_no' }, { label: 'Date', key: 'date' }, { label: 'Category', key: 'category' }, { label: 'Description', key: 'description' },
        { label: 'Paid to', key: 'paid_to' }, { label: 'Account', key: 'account_name' }, { label: 'Amount', key: 'amount' }, { label: 'Reference', key: 'reference' }
      ], rows);
      if (res.ok) notify(`CSV saved: ${res.path}`);
    } catch (err) { notify(err.message, 'error'); }
  };

  const cols = [
    { key: 'voucher_no', label: 'Voucher no.', render: (r) => <b>{r.voucher_no}</b> },
    { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) },
    { key: 'category', label: 'Category', render: (r) => <Badge tone="warn">{r.category}</Badge> },
    { key: 'description', label: 'Description', render: (r) => <div>{r.description || <span className="muted">—</span>}{r.paid_to && <div className="muted">Paid to {r.paid_to}</div>}</div> },
    { key: 'account_name', label: 'Paid from' },
    { key: 'reference', label: 'Reference', render: (r) => r.reference || <span className="muted">—</span> },
    { key: 'amount', label: 'Amount', align: 'right', render: (r) => <b className="text-red">{money(r.amount, sym)}</b> },
    { key: 'actions', label: 'Actions', width: 90, render: (r) => <Button size="xs" variant="danger-soft" onClick={() => remove(r)}>Delete</Button> }
  ];

  return (
    <div className="page-pad">
      <PageHead title="Expenses Management" subtitle="Record rent, bills, salaries and other shop costs. Expenses reduce the selected account and net profit." actions={<Button onClick={onExport}>⇩ Export CSV</Button>} />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <div className="stats-grid stats-grid-4">
        <StatCard icon="−" tone="red" label="Expenses in this list" value={money(stats.total, sym)} sub={`${rows.length} voucher${rows.length === 1 ? '' : 's'}`} />
        <StatCard icon="☀" tone="amber" label="Expenses today" value={money(stats.today, sym)} sub={prettyDate(todayISO())} />
        <StatCard icon="▤" tone="blue" label="Largest category" value={stats.top} sub="By amount in this list" />
        <StatCard icon="◫" tone="teal" label="Cash & bank total" value={money(accounts.reduce((s, a) => s + (a.active ? Number(a.balance) : 0), 0), sym)} sub="After saved expenses" />
      </div>
      <div className="panel expense-form-panel">
        <div className="panel-head"><div><h2>Record a new expense</h2><span>The expense is saved permanently and cannot be edited; delete and re-enter if needed.</span></div></div>
        <form className="form-grid" onSubmit={submit}>
          {formError && <Notice tone="error" onClose={() => setFormError('')}>{formError}</Notice>}
          <div className="form-grid-4">
            <Field label="Date" required><input className="input" type="date" value={form.date} onChange={(e) => setField('date', e.target.value)} /></Field>
            <Field label="Category" required><input className="input" list="expense-cats" value={form.category} onChange={(e) => setField('category', e.target.value)} placeholder="Select or type a category" /><datalist id="expense-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></Field>
            <Field label="Amount" required><input className="input" type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setField('amount', e.target.value)} placeholder="0.00" /></Field>
            <Field label="Paid from account" required><select className="input" value={form.account_id} onChange={(e) => setField('account_id', e.target.value)}>{accounts.filter((a) => a.active || String(a.id) === String(form.account_id)).map((a) => <option key={a.id} value={a.id}>{a.name} — {money(a.balance, sym)}</option>)}</select></Field>
          </div>
          <div className="form-grid-4">
            <Field label="Paid to" className="span-2"><input className="input" value={form.paid_to} onChange={(e) => setField('paid_to', e.target.value)} placeholder="e.g. Landlord, WAPDA, Staff payroll" /></Field>
            <Field label="Reference / bill no."><input className="input" value={form.reference} onChange={(e) => setField('reference', e.target.value)} placeholder="Optional" /></Field>
            <div className="expense-form-btn"><Button variant="teal" type="submit" disabled={busy}>{busy ? 'Saving…' : '＋ Save Expense'}</Button></div>
          </div>
          <Field label="Description"><input className="input" value={form.description} onChange={(e) => setField('description', e.target.value)} placeholder="More detail about this expense (optional)" /></Field>
        </form>
      </div>
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search voucher, category, description or payee…" />
        <label className="inline-date">From <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="inline-date">To <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {(from || to) && <Button size="sm" onClick={() => { setFrom(''); setTo(''); }}>Clear dates</Button>}
        <div className="toolbar-spacer" /><div className="toolbar-sum"><span><b>{rows.length}</b> expenses</span><span>Total: <b>{money(stats.total, sym)}</b></span></div>
      </Toolbar>
      <div className="panel"><DataTable columns={cols} rows={rows} empty="No expenses recorded in this period." /></div>
    </div>
  );
}
