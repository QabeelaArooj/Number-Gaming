import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Toolbar, Field, ErrorNotice, Notice, Badge, StatCard } from '../components/UI.jsx';
import { money, prettyDate, todayISO } from '../lib/format.js';
import { exportCsv } from '../lib/files.js';

const PURPOSE_LABELS = {
  customer_receipt: 'Customer receipt', supplier_payment: 'Supplier payment', other_income: 'Other income', other_payment: 'Other payment', expense: 'Expense'
};

export default function Cash({ mode = 'in', params = {} }) {
  const { api, settings, notify, navigate } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const isIn = mode === 'in';
  const purposes = isIn ? ['customer_receipt', 'other_income'] : ['supplier_payment', 'other_payment'];
  const [purpose, setPurpose] = useState(purposes.includes(params.purpose) ? params.purpose : purposes[0]);
  const [parties, setParties] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [partyId, setPartyId] = useState(params.partyId || '');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Cash');
  const [reference, setReference] = useState('');
  const [description, setDescription] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadMasters = useCallback(async () => {
    try {
      const [p, a] = await Promise.all([api.call('listParties', [isIn ? 'customer' : 'supplier', '']), api.call('listAccounts')]);
      setParties(p); setAccounts(a);
      setPartyId((old) => (p.some((x) => String(x.id) === String(old)) ? old : String(p.find((x) => Number(x.balance) > 0 && x.active)?.id || p.find((x) => x.active)?.id || '')));
      setAccountId((old) => (a.some((x) => String(x.id) === String(old) && x.active) ? old : String(a.find((x) => x.active && x.type === 'cash')?.id || a.find((x) => x.active)?.id || '')));
    } catch (e) { setError(e.message); }
  }, [api, isIn]);
  useEffect(() => { loadMasters(); }, [loadMasters]);

  const loadRows = useCallback(async () => {
    setError('');
    try { setRows(await api.call('listCashBook', [{ from, to, type: mode }])); }
    catch (e) { setError(e.message); }
  }, [api, from, to, mode]);
  useEffect(() => { loadRows(); }, [loadRows]);

  const needsParty = purpose === 'customer_receipt' || purpose === 'supplier_payment';
  const selectedParty = parties.find((p) => String(p.id) === String(partyId));
  const totals = useMemo(() => ({ amount: rows.reduce((s, r) => s + Number(r.amount), 0) }), [rows]);

  const submit = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setFormError('');
    try {
      const created = await api.call('createCashEntry', [{
        type: mode, purpose, date, party_id: needsParty ? Number(partyId) : null, account_id: Number(accountId),
        amount: Number(amount), method, reference, description
      }]);
      notify(`${PURPOSE_LABELS[purpose]} ${created.voucher_no} saved for ${money(created.amount, sym)}.`);
      setAmount(''); setReference(''); setDescription('');
      await loadRows(); await loadMasters();
    } catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  };

  const onExport = async () => {
    try {
      const res = await exportCsv(api, `cash-${mode}-${todayISO()}`, [
        { label: 'Voucher no', key: 'voucher_no' }, { label: 'Date', key: 'date' }, { label: 'Type', key: 'purpose' }, { label: 'Party / paid to', key: 'party_name' },
        { label: 'Account', key: 'account_name' }, { label: 'Method', key: 'method' }, { label: 'Amount', key: 'amount' }, { label: 'Reference', key: 'reference' }, { label: 'Description', key: 'description' }
      ], rows);
      if (res.ok) notify(`CSV saved: ${res.path}`);
    } catch (err) { notify(err.message, 'error'); }
  };

  const cols = [
    { key: 'voucher_no', label: 'Voucher no.', render: (r) => <b>{r.voucher_no}</b> },
    { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) },
    { key: 'purpose', label: 'Type', render: (r) => <Badge tone={r.purpose === 'customer_receipt' || r.purpose === 'other_income' ? 'ok' : r.purpose === 'expense' ? 'warn' : 'info'}>{PURPOSE_LABELS[r.purpose] || r.purpose}</Badge> },
    { key: 'party_name', label: isIn ? 'Received from' : 'Paid to', render: (r) => <div><b>{r.party_name || (r.purpose === 'other_income' ? 'Other income' : 'General')}</b>{r.description && <div className="muted">{r.description}</div>}</div> },
    { key: 'account_name', label: 'Account' },
    { key: 'method', label: 'Method' },
    { key: 'amount', label: 'Amount', align: 'right', render: (r) => <b className={isIn ? 'text-green' : 'text-red'}>{isIn ? '+' : '−'}{money(r.amount, sym)}</b> }
  ];

  return (
    <div className="page-pad">
      <PageHead
        title={isIn ? 'Cash In' : 'Cash Out'}
        subtitle={isIn ? 'Receive money from customers or record other income. Customer receipts reduce receivables.' : 'Pay suppliers or record other payments. Supplier payments reduce payables.'}
        actions={<><Button onClick={onExport}>⇩ Export CSV</Button><Button onClick={() => navigate(isIn ? 'customer-ledger' : 'supplier-ledger')}>Open {isIn ? 'Customer' : 'Supplier'} Ledger</Button>{!isIn && <Button onClick={() => navigate('expenses')}>Expense Management</Button>}</>}
      />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <div className="cash-layout">
        <div className="panel cash-form-panel">
          <div className="panel-head"><div><h2>{isIn ? 'New Cash Receipt' : 'New Cash Payment'}</h2><span>Saved to the cash book and the selected account.</span></div></div>
          <form className="form-grid" onSubmit={submit}>
            {formError && <Notice tone="error" onClose={() => setFormError('')}>{formError}</Notice>}
            <div className="form-grid-2">
              <Field label={isIn ? 'Receipt type' : 'Payment type'} required><select className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)}>{purposes.map((p) => <option key={p} value={p}>{PURPOSE_LABELS[p]}</option>)}</select></Field>
              <Field label="Date" required><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            </div>
            {needsParty && (
              <Field label={isIn ? 'Customer' : 'Supplier'} required hint={selectedParty ? `${isIn ? 'Current receivable' : 'Current payable'}: ${money(selectedParty.balance, sym)} • ${selectedParty.phone || 'no phone'}` : ''}>
                <select className="input" value={partyId} onChange={(e) => setPartyId(e.target.value)}>
                  <option value="">Select {isIn ? 'customer' : 'supplier'}…</option>
                  {parties.map((p) => <option key={p.id} value={p.id}>{p.name} — {money(p.balance, sym)}{!p.active ? ' (inactive)' : ''}</option>)}
                </select>
              </Field>
            )}
            <div className="form-grid-2">
              <Field label="Amount" required><input className="input input-amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" autoFocus /></Field>
              <Field label="Method"><select className="input" value={method} onChange={(e) => setMethod(e.target.value)}><option>Cash</option><option>Bank Transfer</option><option>Cheque</option><option>Card</option><option>Other</option></select></Field>
            </div>
            <div className="form-grid-2">
              <Field label={isIn ? 'Deposit to account' : 'Pay from account'} required><select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.filter((a) => a.active || String(a.id) === String(accountId)).map((a) => <option key={a.id} value={a.id}>{a.name} — {money(a.balance, sym)}</option>)}</select></Field>
              <Field label="Reference / cheque no."><input className="input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional" /></Field>
            </div>
            <Field label="Description / note"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={purpose === 'other_income' ? 'e.g. Empty bottle return, commission received' : needsParty ? 'e.g. Against outstanding balance, cheque cleared' : 'e.g. Owner drawings, miscellaneous payment'} /></Field>
            <div className="cash-form-actions">
              <Button variant="teal" type="submit" disabled={busy}>{busy ? 'Saving…' : isIn ? 'Save Cash Receipt' : 'Save Cash Payment'}</Button>
              {!isIn && <Button onClick={() => navigate('expenses')}>Record an Expense instead</Button>}
            </div>
          </form>
        </div>
        <div className="cash-side">
          <StatCard icon={isIn ? '↓' : '↑'} tone={isIn ? 'green' : 'red'} label={isIn ? 'Total received in this list' : 'Total paid in this list'} value={money(totals.amount, sym)} sub={`${rows.length} voucher${rows.length === 1 ? '' : 's'} shown`} />
          <div className="panel cash-help">
            <h3>How this affects accounts</h3>
            {isIn ? <ul><li><b>Customer receipt:</b> reduces the customer receivable and increases the selected cash/bank account.</li><li><b>Other income:</b> increases the account and is added to other income in Profit &amp; Loss.</li></ul>
              : <ul><li><b>Supplier payment:</b> reduces the supplier payable and decreases the selected account.</li><li><b>Other payment:</b> decreases the account but is not counted as a business expense (e.g. owner drawings).</li><li><b>Shop expenses</b> (rent, bills, salaries) are recorded from Expenses Management.</li></ul>}
          </div>
        </div>
      </div>

      <Toolbar>
        <label className="inline-date">From <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="inline-date">To <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {(from || to) && <Button size="sm" onClick={() => { setFrom(''); setTo(''); }}>All dates</Button>}
        <div className="toolbar-spacer" /><div className="toolbar-sum"><span><b>{rows.length}</b> entries</span><span>Total: <b>{money(totals.amount, sym)}</b></span></div>
      </Toolbar>
      <div className="panel">
        <DataTable columns={cols} rows={rows} rowKey={(r) => `${r.kind}-${r.id}`} empty={`No cash ${isIn ? 'receipts' : 'payments'} in this period.`} />
      </div>
    </div>
  );
}
