import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, SearchBox, Toolbar, Field, Badge, ErrorNotice, Notice, Empty } from '../components/UI.jsx';
import { money, qty, todayISO, prettyDate } from '../lib/format.js';

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function estimateReturn(inv, qtys) {
  let subtotal = 0; let tax = 0; let units = 0;
  for (const it of inv.items) {
    const q = Number(qtys[it.id]) || 0;
    if (q <= 0) continue;
    units += q;
    const gross = r2(q * Number(it.price));
    const lineDisc = r2(Number(it.discount) * q / Number(it.qty));
    const afterLine = r2(gross - lineDisc);
    const orderDisc = Number(inv.subtotal) > 0 ? r2(Number(inv.discount) * afterLine / Number(inv.subtotal)) : 0;
    const taxableBefore = r2(Number(inv.subtotal) - Number(inv.discount));
    const taxShare = taxableBefore > 0 ? r2(Number(inv.tax) * (afterLine - orderDisc) / taxableBefore) : 0;
    subtotal = r2(subtotal + afterLine - orderDisc);
    tax = r2(tax + taxShare);
  }
  return { subtotal, tax, total: r2(subtotal + tax), units };
}

export default function SaleReturns({ params = {} }) {
  const { api, settings, notify } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [invoices, setInvoices] = useState([]);
  const [returns, setReturns] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [qtys, setQtys] = useState({});
  const [date, setDate] = useState(todayISO());
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [cashRefund, setCashRefund] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const [inv, ret, acc] = await Promise.all([
        api.call('listInvoices', [{ search, status: 'completed' }]), api.call('listSaleReturns', [{}]), api.call('listAccounts')
      ]);
      setInvoices(inv); setReturns(ret); setAccounts(acc);
      setAccountId((old) => old || String(acc.find((a) => a.active && a.type === 'cash')?.id || acc.find((a) => a.active)?.id || ''));
    } catch (e) { setError(e.message); }
  }, [api, search]);
  useEffect(() => { const t = setTimeout(load, 120); return () => clearTimeout(t); }, [load]);

  const pickInvoice = useCallback(async (id) => {
    if (!id) return;
    setFormError(''); setLastResult(null);
    try {
      const inv = await api.call('getInvoice', [id]);
      if (inv.status !== 'completed') { setFormError('Only completed invoices can be returned.'); return; }
      setInvoice(inv); setQtys({}); setReason(''); setRestock(true); setCashRefund(false); setDate(todayISO());
    } catch (e) { setFormError(e.message); }
  }, [api]);

  useEffect(() => { if (params.invoiceId) pickInvoice(params.invoiceId); }, [params.invoiceId, pickInvoice]);

  const est = useMemo(() => (invoice ? estimateReturn(invoice, qtys) : { subtotal: 0, tax: 0, total: 0, units: 0 }), [invoice, qtys]);
  const maxRefund = invoice ? Math.max(0, r2(Number(invoice.paid) - Number(invoice.refunded_total || 0))) : 0;
  const refundNow = cashRefund ? Math.min(est.total, maxRefund) : 0;

  const submit = async (e) => {
    e.preventDefault(); if (busy || !invoice) return;
    const items = Object.entries(qtys).map(([id, q]) => ({ invoice_item_id: Number(id), qty: Number(q) })).filter((i) => Number.isFinite(i.qty) && i.qty > 0);
    if (!items.length) { setFormError('Enter a return quantity for at least one item.'); return; }
    setBusy(true); setFormError('');
    try {
      const res = await api.call('createSaleReturn', [{ invoice_id: invoice.id, date, reason, restock, cash_refund: cashRefund, account_id: cashRefund ? Number(accountId) : null, items }]);
      setLastResult(res); notify(`Sale return ${res.return_no} saved. Customer balance updated.`);
      setInvoice(null); setQtys({}); setReason(''); setCashRefund(false);
      await load();
    } catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  };

  const invCols = [
    { key: 'invoice_no', label: 'Invoice', render: (r) => <div><b>{r.invoice_no}</b><div className="muted">{prettyDate(r.date)}</div></div> },
    { key: 'customer_name', label: 'Customer', render: (r) => <div>{r.customer_name}{Number(r.returned_total) > 0 && <div className="muted text-amber">Returned {money(r.returned_total, sym)}</div>}</div> },
    { key: 'grand_total', label: 'Total', align: 'right', render: (r) => <b>{money(r.grand_total, sym)}</b> },
    { key: 'act', label: '', width: 80, render: (r) => <Button size="xs" variant={invoice?.id === r.id ? 'primary' : 'default'} onClick={(e) => { e.stopPropagation(); pickInvoice(r.id); }}>Select</Button> }
  ];

  const histCols = [
    { key: 'return_no', label: 'Return no.', render: (r) => <b>{r.return_no}</b> },
    { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) },
    { key: 'invoice_no', label: 'Invoice', render: (r) => <span className="mono">{r.invoice_no}</span> },
    { key: 'customer_name', label: 'Customer' },
    { key: 'item_count', label: 'Items', align: 'center' },
    { key: 'grand_total', label: 'Return value', align: 'right', render: (r) => <b>{money(r.grand_total, sym)}</b> },
    { key: 'refunded', label: 'Cash / bank refund', align: 'right', render: (r) => money(r.refunded, sym) },
    { key: 'restock', label: 'Stock', render: (r) => <Badge tone={r.restock ? 'ok' : 'warn'}>{r.restock ? 'Put back' : 'Not put back'}</Badge> },
    { key: 'reason', label: 'Reason', render: (r) => <span className="muted">{r.reason}</span> }
  ];

  return (
    <div className="page-pad">
      <PageHead title="Sale Returns" subtitle="Take sold goods back, update customer credit and return stock to the shelf." actions={<Button onClick={() => { setInvoice(null); setLastResult(null); }}>＋ Start Another Return</Button>} />
      <ErrorNotice error={error} onClose={() => setError('')} />
      {lastResult && <Notice tone="success" onClose={() => setLastResult(null)}>Sale return <b>{lastResult.return_no}</b> saved for {lastResult.customer_name}. Return value <b>{money(lastResult.grand_total, sym)}</b>, cash/bank refunded <b>{money(lastResult.refunded, sym)}</b>. The remaining amount is a customer credit.</Notice>}

      <div className="return-layout">
        <div className="panel return-pick">
          <div className="panel-head"><div><h2>1. Choose the original invoice</h2><span>Only completed invoices can be returned.</span></div></div>
          <div className="return-search"><SearchBox value={search} onChange={setSearch} placeholder="Search invoice no. or customer…" /></div>
          <div className="return-list">
            <DataTable columns={invCols} rows={invoices} empty="No completed invoices found." onRowClick={(r) => pickInvoice(r.id)} rowClass={(r) => (invoice?.id === r.id ? 'row-selected' : '')} />
          </div>
        </div>

        <div className="panel return-form">
          <div className="panel-head"><div><h2>2. Return items</h2><span>{invoice ? `${invoice.invoice_no} • ${invoice.customer_name} • ${prettyDate(invoice.date)}` : 'Select an invoice on the left to begin.'}</span></div>{invoice && <Badge tone={invoice.balance > 0 ? 'warn' : 'ok'}>{invoice.balance > 0 ? `Customer owes ${money(invoice.balance, sym)}` : 'Invoice paid'}</Badge>}</div>
          {!invoice ? <Empty title="No invoice selected">Pick an invoice from the list. Then enter how many units of each item are coming back.</Empty> : (
            <form onSubmit={submit} className="form-grid">
              {formError && <Notice tone="error" onClose={() => setFormError('')}>{formError}</Notice>}
              <div className="table-wrap">
                <table className="grid return-items">
                  <thead><tr><th>Item</th><th style={{ textAlign: 'right' }}>Sold</th><th style={{ textAlign: 'right' }}>Already returned</th><th style={{ textAlign: 'right' }}>Price</th><th style={{ width: 120 }}>Return qty</th><th style={{ textAlign: 'right' }}>Est. credit</th></tr></thead>
                  <tbody>
                    {invoice.items.map((it) => {
                      const max = Math.max(0, Number(it.qty) - Number(it.returned_qty));
                      return (
                        <tr key={it.id} className={max <= 0 ? 'row-inactive' : ''}>
                          <td><b>{it.name}</b><div className="muted">{it.code} • {it.unit}</div></td>
                          <td className="num">{qty(it.qty)}</td>
                          <td className="num">{Number(it.returned_qty) > 0 ? qty(it.returned_qty) : '—'}</td>
                          <td className="num">{money(it.price, sym)}</td>
                          <td><input className="input" type="number" min="0" max={max} step="any" value={qtys[it.id] ?? ''} disabled={max <= 0} placeholder="0" onChange={(e) => setQtys((q) => ({ ...q, [it.id]: e.target.value }))} aria-label={`Return quantity for ${it.name}`} /></td>
                          <td className="num">{max <= 0 ? <span className="muted">Fully returned</span> : <b>{money(estimateReturn(invoice, { ...qtys, [it.id]: Number(qtys[it.id]) || 0 }).total, sym)}</b>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="form-grid-3">
                <Field label="Return date" required><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
                <Field label="Reason" required className="span-2"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Damaged pack, wrong item, customer changed mind" /></Field>
              </div>
              <div className="return-options">
                <label className="check-inline"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} /> Put returned stock back on the shelf</label>
                <label className={`check-inline ${maxRefund <= 0 ? 'muted' : ''}`}><input type="checkbox" checked={cashRefund && maxRefund > 0} disabled={maxRefund <= 0} onChange={(e) => setCashRefund(e.target.checked)} /> Refund cash / bank now <small>(up to {money(maxRefund, sym)} of amount paid)</small></label>
                {cashRefund && maxRefund > 0 && <Field label="Refund from account"><select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name} — {money(a.balance, sym)}</option>)}</select></Field>}
              </div>
              <div className="return-summary">
                <div><span>Return value (net of tax)</span><b>{money(est.subtotal, sym)}</b></div>
                {est.tax > 0 && <div><span>Tax share</span><b>{money(est.tax, sym)}</b></div>}
                <div className="return-total"><span>Total credit to customer</span><b>{money(est.total, sym)}</b></div>
                <div><span>Refund now</span><b>{money(refundNow, sym)}</b></div>
                <div><span>Credit left on customer account</span><b>{money(r2(est.total - refundNow), sym)}</b></div>
                <Button type="submit" variant="primary" disabled={busy || est.units <= 0}>{busy ? 'Saving…' : 'Save Sale Return'}</Button>
              </div>
              <div className="return-tip">The customer ledger is credited with the return value. If you refund cash or bank, that amount is paid out of the selected account. Stock increases only when “Put back” is ticked.</div>
            </form>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><div><h2>Return history</h2><span>All saved sale returns, newest first</span></div><Badge tone="info">{returns.length} returns</Badge></div>
        <DataTable columns={histCols} rows={returns} empty="No sale returns saved yet." />
      </div>
    </div>
  );
}
