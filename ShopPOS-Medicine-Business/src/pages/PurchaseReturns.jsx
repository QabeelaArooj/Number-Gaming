import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, SearchBox, Field, Badge, ErrorNotice, Notice, Empty } from '../components/UI.jsx';
import { money, qty, todayISO, prettyDate } from '../lib/format.js';

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function estimateReturn(p, qtys) {
  let subtotal = 0; let tax = 0; let units = 0;
  for (const it of p.items) {
    const q = Number(qtys[it.id]) || 0;
    if (q <= 0) continue;
    units += q;
    const gross = r2(q * Number(it.cost));
    const disc = Number(p.subtotal) > 0 ? r2(Number(p.discount) * gross / Number(p.subtotal)) : 0;
    const taxableBefore = r2(Number(p.subtotal) - Number(p.discount));
    const taxShare = taxableBefore > 0 ? r2(Number(p.tax) * (gross - disc) / taxableBefore) : 0;
    subtotal = r2(subtotal + gross - disc);
    tax = r2(tax + taxShare);
  }
  return { subtotal, tax, total: r2(subtotal + tax), units };
}

export default function PurchaseReturns({ params = {} }) {
  const { api, settings, notify } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [purchases, setPurchases] = useState([]);
  const [returns, setReturns] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [purchase, setPurchase] = useState(null);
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
      const [pur, ret, acc] = await Promise.all([api.call('listPurchases', [{ search }]), api.call('listPurchaseReturns', [{}]), api.call('listAccounts')]);
      setPurchases(pur); setReturns(ret); setAccounts(acc);
      setAccountId((old) => old || String(acc.find((a) => a.active && a.type === 'cash')?.id || acc.find((a) => a.active)?.id || ''));
    } catch (e) { setError(e.message); }
  }, [api, search]);
  useEffect(() => { const t = setTimeout(load, 120); return () => clearTimeout(t); }, [load]);

  const pickPurchase = useCallback(async (id) => {
    if (!id) return;
    setFormError(''); setLastResult(null);
    try {
      setPurchase(await api.call('getPurchase', [id])); setQtys({}); setReason(''); setRestock(true); setCashRefund(false); setDate(todayISO());
    } catch (e) { setFormError(e.message); }
  }, [api]);
  useEffect(() => { if (params.purchaseId) pickPurchase(params.purchaseId); }, [params.purchaseId, pickPurchase]);

  const est = useMemo(() => (purchase ? estimateReturn(purchase, qtys) : { subtotal: 0, tax: 0, total: 0, units: 0 }), [purchase, qtys]);
  const maxRefund = purchase ? Math.max(0, r2(Number(purchase.paid) - Number(purchase.refunded_total || 0))) : 0;
  const refundNow = cashRefund ? Math.min(est.total, maxRefund) : 0;

  const submit = async (e) => {
    e.preventDefault(); if (busy || !purchase) return;
    const items = Object.entries(qtys).map(([id, q]) => ({ purchase_item_id: Number(id), qty: Number(q) })).filter((i) => Number.isFinite(i.qty) && i.qty > 0);
    if (!items.length) { setFormError('Enter a return quantity for at least one item.'); return; }
    setBusy(true); setFormError('');
    try {
      const res = await api.call('createPurchaseReturn', [{ purchase_id: purchase.id, date, reason, restock, cash_refund: cashRefund, account_id: cashRefund ? Number(accountId) : null, items }]);
      setLastResult(res); notify(`Purchase return ${res.return_no} saved. Supplier balance updated.`);
      setPurchase(null); setQtys({}); setReason(''); setCashRefund(false); await load();
    } catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  };

  const purCols = [
    { key: 'purchase_no', label: 'Purchase', render: (r) => <div><b>{r.purchase_no}</b><div className="muted">{prettyDate(r.date)}</div></div> },
    { key: 'supplier_name', label: 'Supplier', render: (r) => <div>{r.supplier_name}{Number(r.returned_total) > 0 && <div className="muted text-amber">Returned {money(r.returned_total, sym)}</div>}</div> },
    { key: 'grand_total', label: 'Total', align: 'right', render: (r) => <b>{money(r.grand_total, sym)}</b> },
    { key: 'act', label: '', width: 80, render: (r) => <Button size="xs" variant={purchase?.id === r.id ? 'primary' : 'default'} onClick={(e) => { e.stopPropagation(); pickPurchase(r.id); }}>Select</Button> }
  ];

  const histCols = [
    { key: 'return_no', label: 'Return no.', render: (r) => <b>{r.return_no}</b> },
    { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) },
    { key: 'purchase_no', label: 'Purchase', render: (r) => <span className="mono">{r.purchase_no}</span> },
    { key: 'supplier_name', label: 'Supplier' },
    { key: 'item_count', label: 'Items', align: 'center' },
    { key: 'grand_total', label: 'Return value', align: 'right', render: (r) => <b>{money(r.grand_total, sym)}</b> },
    { key: 'refunded', label: 'Refund received', align: 'right', render: (r) => money(r.refunded, sym) },
    { key: 'restock', label: 'Stock', render: (r) => <Badge tone={r.restock ? 'ok' : 'warn'}>{r.restock ? 'Sent back' : 'Not in stock'}</Badge> },
    { key: 'reason', label: 'Reason', render: (r) => <span className="muted">{r.reason}</span> }
  ];

  return (
    <div className="page-pad">
      <PageHead title="Purchase Returns" subtitle="Send goods back to a supplier, reduce payables and remove stock automatically." actions={<Button onClick={() => { setPurchase(null); setLastResult(null); }}>＋ Start Another Return</Button>} />
      <ErrorNotice error={error} onClose={() => setError('')} />
      {lastResult && <Notice tone="success" onClose={() => setLastResult(null)}>Purchase return <b>{lastResult.return_no}</b> saved for {lastResult.supplier_name}. Return value <b>{money(lastResult.grand_total, sym)}</b>, cash/bank refund received <b>{money(lastResult.refunded, sym)}</b>. The rest reduces the supplier payable.</Notice>}
      <div className="return-layout">
        <div className="panel return-pick">
          <div className="panel-head"><div><h2>1. Choose the original purchase</h2><span>Pick the purchase bill that contains the goods.</span></div></div>
          <div className="return-search"><SearchBox value={search} onChange={setSearch} placeholder="Search purchase no. or supplier…" /></div>
          <div className="return-list"><DataTable columns={purCols} rows={purchases} empty="No purchases found." onRowClick={(r) => pickPurchase(r.id)} rowClass={(r) => (purchase?.id === r.id ? 'row-selected' : '')} /></div>
        </div>
        <div className="panel return-form">
          <div className="panel-head"><div><h2>2. Return items</h2><span>{purchase ? `${purchase.purchase_no} • ${purchase.supplier_name} • ${prettyDate(purchase.date)}` : 'Select a purchase on the left to begin.'}</span></div>{purchase && <Badge tone={purchase.balance > 0 ? 'warn' : 'ok'}>{purchase.balance > 0 ? `Payable ${money(purchase.balance, sym)}` : 'Purchase paid'}</Badge>}</div>
          {!purchase ? <Empty title="No purchase selected">Pick a purchase bill from the list. Then enter how many units are going back to the supplier.</Empty> : (
            <form onSubmit={submit} className="form-grid">
              {formError && <Notice tone="error" onClose={() => setFormError('')}>{formError}</Notice>}
              <div className="table-wrap">
                <table className="grid return-items">
                  <thead><tr><th>Item</th><th style={{ textAlign: 'right' }}>Bought</th><th style={{ textAlign: 'right' }}>Already returned</th><th style={{ textAlign: 'right' }}>Cost</th><th style={{ width: 120 }}>Return qty</th><th style={{ textAlign: 'right' }}>Est. value</th></tr></thead>
                  <tbody>
                    {purchase.items.map((it) => {
                      const max = Math.max(0, Number(it.qty) - Number(it.returned_qty));
                      return (
                        <tr key={it.id} className={max <= 0 ? 'row-inactive' : ''}>
                          <td><b>{it.name}</b><div className="muted">{it.code} • {it.unit}</div></td>
                          <td className="num">{qty(it.qty)}</td>
                          <td className="num">{Number(it.returned_qty) > 0 ? qty(it.returned_qty) : '—'}</td>
                          <td className="num">{money(it.cost, sym)}</td>
                          <td><input className="input" type="number" min="0" max={max} step="any" value={qtys[it.id] ?? ''} disabled={max <= 0} placeholder="0" onChange={(e) => setQtys((q) => ({ ...q, [it.id]: e.target.value }))} aria-label={`Return quantity for ${it.name}`} /></td>
                          <td className="num">{max <= 0 ? <span className="muted">Fully returned</span> : <b>{money(estimateReturn(purchase, { ...qtys, [it.id]: Number(qtys[it.id]) || 0 }).total, sym)}</b>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="form-grid-3">
                <Field label="Return date" required><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
                <Field label="Reason" required className="span-2"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Short expiry, damaged cartons, wrong supply" /></Field>
              </div>
              <div className="return-options">
                <label className="check-inline"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} /> Take returned goods out of stock (normal return)</label>
                <label className={`check-inline ${maxRefund <= 0 ? 'muted' : ''}`}><input type="checkbox" checked={cashRefund && maxRefund > 0} disabled={maxRefund <= 0} onChange={(e) => setCashRefund(e.target.checked)} /> Supplier refunds cash / bank now <small>(up to {money(maxRefund, sym)} paid on this bill)</small></label>
                {cashRefund && maxRefund > 0 && <Field label="Refund received in account"><select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name} — {money(a.balance, sym)}</option>)}</select></Field>}
              </div>
              <div className="return-summary">
                <div><span>Return value (net of tax)</span><b>{money(est.subtotal, sym)}</b></div>
                {est.tax > 0 && <div><span>Tax share</span><b>{money(est.tax, sym)}</b></div>}
                <div className="return-total"><span>Total debit to supplier</span><b>{money(est.total, sym)}</b></div>
                <div><span>Refund received now</span><b>{money(refundNow, sym)}</b></div>
                <div><span>Payable reduced by</span><b>{money(r2(est.total - refundNow), sym)}</b></div>
                <Button type="submit" variant="primary" disabled={busy || est.units <= 0}>{busy ? 'Saving…' : 'Save Purchase Return'}</Button>
              </div>
              <div className="return-tip">The supplier ledger is debited with the return value. Stock leaves the shelf only when “Take returned goods out of stock” is ticked. Untick it if the goods were already used or sold.</div>
            </form>
          )}
        </div>
      </div>
      <div className="panel">
        <div className="panel-head"><div><h2>Return history</h2><span>All saved purchase returns, newest first</span></div><Badge tone="info">{returns.length} returns</Badge></div>
        <DataTable columns={histCols} rows={returns} empty="No purchase returns saved yet." />
      </div>
    </div>
  );
}
