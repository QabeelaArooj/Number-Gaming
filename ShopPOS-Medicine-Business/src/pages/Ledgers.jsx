import { useCallback, useEffect, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Toolbar, Field, ErrorNotice, Empty, Loading, StatCard } from '../components/UI.jsx';
import { money, prettyDate, todayISO } from '../lib/format.js';
import { buildReportHtml, deliverPrint } from '../lib/print.js';
import { exportCsv } from '../lib/files.js';

export default function Ledgers({ type, params = {} }) {
  const { api, settings, user, can, notify, navigate } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const isCustomer = type === 'customer';
  const [parties, setParties] = useState([]);
  const [partyId, setPartyId] = useState(params.partyId || '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const loadParties = useCallback(async () => {
    try {
      const list = await api.call('listParties', [type, '']);
      setParties(list);
      setPartyId((old) => (list.some((p) => String(p.id) === String(old)) ? old : String(list.find((p) => Number(p.balance) !== 0)?.id || list[0]?.id || '')));
    } catch (e) { setError(e.message); }
  }, [api, type]);
  useEffect(() => { loadParties(); }, [loadParties]);

  const loadLedger = useCallback(async () => {
    if (!partyId) { setData(null); return; }
    setError('');
    try { setData(await api.call('getLedger', [type, Number(partyId), { from, to }])); }
    catch (e) { setError(e.message); }
  }, [api, type, partyId, from, to]);
  useEffect(() => { loadLedger(); }, [loadLedger]);

  const cols = [
    { key: 'date', label: 'Date', width: 110, render: (r) => prettyDate(r.date) },
    { key: 'ref_no', label: 'Reference', width: 125, render: (r) => <span className="mono">{r.ref_no || '—'}</span> },
    { key: 'description', label: 'Description', render: (r) => r.description },
    { key: 'debit', label: isCustomer ? 'Debit (charge)' : 'Debit (paid / returned)', align: 'right', render: (r) => Number(r.debit) > 0 ? money(r.debit, sym) : '—' },
    { key: 'credit', label: isCustomer ? 'Credit (paid / returned)' : 'Credit (purchase)', align: 'right', render: (r) => Number(r.credit) > 0 ? money(r.credit, sym) : '—' },
    { key: 'running', label: 'Running balance', align: 'right', render: (r) => <b className={Number(r.running) > 0 ? (isCustomer ? 'text-red' : 'text-amber') : Number(r.running) < 0 ? 'text-green' : ''}>{money(r.running, sym)}</b> }
  ];

  const footer = data ? (
    <tr>
      <td colSpan={3}><b>Closing balance</b></td>
      <td className="num"><b>{money(data.totals.debit, sym)}</b></td>
      <td className="num"><b>{money(data.totals.credit, sym)}</b></td>
      <td className="num"><b>{money(data.totals.closing, sym)}</b></td>
    </tr>
  ) : null;

  const periodLabel = from || to ? `${from ? prettyDate(from) : 'Beginning'} to ${to ? prettyDate(to) : 'Today'}` : 'All dates';

  const doExport = async (kind) => {
    if (!data) return;
    setBusy(kind);
    try {
      if (kind === 'csv') {
        const res = await exportCsv(api, `${type}-ledger-${data.party.code}-${todayISO()}`, [
          { label: 'Date', key: 'date' }, { label: 'Reference', key: 'ref_no' }, { label: 'Description', key: 'description' }, { label: 'Debit', key: 'debit' }, { label: 'Credit', key: 'credit' }, { label: 'Running balance', key: 'running' }
        ], [{ date: '', ref_no: '', description: 'Opening balance', debit: '', credit: '', running: data.opening }, ...data.rows]);
        if (res.ok) notify(`CSV saved: ${res.path}`);
      } else {
        const html = buildReportHtml({
          title: `${isCustomer ? 'Customer' : 'Supplier'} Ledger`, subtitle: `${data.party.name} (${data.party.code}) • ${periodLabel}`,
          settings, generatedBy: user.username,
          summary: [{ label: 'Opening balance', value: money(data.opening, sym) }, { label: 'Total debit', value: money(data.totals.debit, sym) }, { label: 'Total credit', value: money(data.totals.credit, sym) }, { label: isCustomer ? 'Closing receivable' : 'Closing payable', value: money(data.totals.closing, sym) }],
          columns: [
            { label: 'Date', key: 'date', value: (r) => r.date ? prettyDate(r.date) : '' }, { label: 'Reference', key: 'ref_no', value: (r) => r.ref_no || '' }, { label: 'Description', key: 'description', value: (r) => r.description },
            { label: 'Debit', align: 'right', value: (r) => Number(r.debit) ? money(r.debit, sym) : '' }, { label: 'Credit', align: 'right', value: (r) => Number(r.credit) ? money(r.credit, sym) : '' }, { label: 'Balance', align: 'right', value: (r) => money(r.running, sym) }
          ],
          rows: [{ date: '', ref_no: '', description: 'Opening balance', debit: 0, credit: 0, running: data.opening }, ...data.rows]
        });
        const res = await deliverPrint(api, kind, { html, defaultName: `${type}-ledger-${data.party.code}`, title: 'Print Ledger', type: 'a4', landscape: false });
        if (res?.ok) notify(kind === 'pdf' ? `PDF saved: ${res.path}` : res.printed === false && res.failureReason ? `Print not completed: ${res.failureReason}` : 'Ledger sent to the printer.');
        else if (!res?.canceled) notify(res?.error || 'Printing did not complete.', 'error');
      }
    } catch (e) { notify(e.message, 'error'); }
    finally { setBusy(''); }
  };

  return (
    <div className="page-pad">
      <PageHead
        title={`${isCustomer ? 'Customer' : 'Supplier'} Ledger`}
        subtitle={isCustomer ? 'Every sale, receipt, return, refund and opening balance for one customer.' : 'Every purchase, payment, return, refund and opening balance for one supplier.'}
        actions={data && <><Button onClick={() => doExport('csv')} disabled={!!busy}>⇩ CSV</Button><Button onClick={() => doExport('pdf')} disabled={!!busy}>⇩ PDF</Button><Button variant="primary" onClick={() => doExport('print')} disabled={!!busy}>🖨 Print Ledger</Button></>}
      />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <Toolbar>
        <Field label="Select party" className="toolbar-field"><select className="input toolbar-party" value={partyId} onChange={(e) => setPartyId(e.target.value)}><option value="">Choose…</option>{parties.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.code} ({money(p.balance, sym)})</option>)}</select></Field>
        <label className="inline-date">From <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="inline-date">To <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {(from || to) && <Button size="sm" onClick={() => { setFrom(''); setTo(''); }}>All dates</Button>}
        <div className="toolbar-spacer" />
        {data && can('cash') && <Button variant="teal" onClick={() => navigate(isCustomer ? 'cash-in' : 'cash-out', { purpose: isCustomer ? 'customer_receipt' : 'supplier_payment', partyId: data.party.id })}>{isCustomer ? '＋ Receive Payment' : '＋ Pay Supplier'}</Button>}
      </Toolbar>

      {!partyId ? <div className="panel"><Empty title={`No ${isCustomer ? 'customer' : 'supplier'} selected`}>Add a {isCustomer ? 'customer' : 'supplier'} first, then open the ledger.</Empty></div>
        : !data ? <Loading /> : (
          <>
            <div className="ledger-head panel">
              <div><div className="ledger-name">{data.party.name}</div><div className="ledger-meta">Code {data.party.code} {data.party.phone ? `• ${data.party.phone}` : ''} {data.party.address ? `• ${data.party.address}` : ''} {!data.party.active ? '• INACTIVE' : ''}</div></div>
              <div className="ledger-head-right"><span>{isCustomer ? 'Current receivable / advance' : 'Current payable / advance'}</span><b className={Number(data.party.balance) > 0 ? (isCustomer ? 'text-red' : 'text-amber') : Number(data.party.balance) < 0 ? 'text-green' : ''}>{money(data.party.balance, sym)}</b></div>
            </div>
            <div className="stats-grid stats-grid-4">
              <StatCard icon="◀" tone="blue" label="Opening balance" value={money(data.opening, sym)} sub={from ? `Before ${prettyDate(from)}` : 'At the start of records'} />
              <StatCard icon="＋" tone="red" label={isCustomer ? 'Total debits (charges)' : 'Total debits (paid / returns)'} value={money(data.totals.debit, sym)} sub={periodLabel} />
              <StatCard icon="−" tone="green" label={isCustomer ? 'Total credits (payments)' : 'Total credits (purchases)'} value={money(data.totals.credit, sym)} sub={periodLabel} />
              <StatCard icon="≡" tone="amber" label={isCustomer ? 'Closing receivable' : 'Closing payable'} value={money(data.totals.closing, sym)} sub={Number(data.totals.closing) < 0 ? 'Advance / debit balance' : periodLabel} />
            </div>
            <div className="panel">
              <DataTable columns={cols} rows={data.rows} empty="No ledger entries in this period." footer={footer} />
            </div>
            <div className="ledger-note">How to read: {isCustomer ? 'Debit increases what the customer owes. Credit reduces it (receipt, return credit note). A negative closing balance is a customer advance.' : 'Credit increases what the shop owes the supplier (purchase). Debit reduces it (payment, purchase return). A negative closing balance is an advance paid to the supplier.'}</div>
          </>
        )}
    </div>
  );
}
