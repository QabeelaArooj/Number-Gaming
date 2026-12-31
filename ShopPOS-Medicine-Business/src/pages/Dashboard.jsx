import { useCallback, useEffect, useState } from 'react';
import { useApp, PageHead, StatCard, Button, DataTable, Badge, ErrorNotice, Loading, Toolbar } from '../components/UI.jsx';
import { money, number, qty, prettyDate, prettyDateTime } from '../lib/format.js';

export default function Dashboard() {
  const { api, settings, can, navigate } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true); setError('');
    try { setData(await api.call('dashboard')); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  if (error) return <div className="page-pad"><ErrorNotice error={error} onClose={() => setError('')} /></div>;
  if (!data) return <div className="page-pad"><Loading /></div>;

  const chartMax = Math.max(1, ...data.chart.map((c) => c.net_sales));
  const t = data.today;

  const invoiceCols = [
    { key: 'invoice_no', label: 'Invoice', render: (r) => <b>{r.invoice_no}</b> },
    { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) },
    { key: 'customer_name', label: 'Customer' },
    { key: 'item_count', label: 'Items', align: 'center' },
    { key: 'grand_total', label: 'Total', align: 'right', render: (r) => money(r.grand_total, sym) },
    { key: 'balance', label: 'Balance', align: 'right', render: (r) => <span className={Number(r.balance) > 0 ? 'text-red' : ''}>{money(r.balance, sym)}</span> },
    { key: 'status', label: 'Status', render: (r) => <Badge tone={r.status === 'void' ? 'danger' : 'ok'}>{r.status === 'void' ? 'VOID' : 'PAID/CREDIT'}</Badge> }
  ];
  const lowCols = [
    { key: 'name', label: 'Product', render: (r) => <div><b>{r.name}</b><div className="muted">{r.code}</div></div> },
    { key: 'stock', label: 'In stock', align: 'right', render: (r) => <b className={r.stock <= 0 ? 'text-red' : 'text-amber'}>{qty(r.stock)} {r.unit_abbr}</b> },
    { key: 'reorder_level', label: 'Alert level', align: 'right', render: (r) => `${qty(r.reorder_level)} ${r.unit_abbr}` }
  ];

  return (
    <div className="page-pad dashboard">
      <PageHead
        title="Dashboard"
        subtitle={`Counter summary for ${prettyDate(data.date)} • ${settings?.shop_name || ''}`}
        actions={<><Button onClick={load} disabled={busy}>{busy ? 'Refreshing…' : '↻ Refresh'}</Button>{can('pos') && <Button variant="primary" onClick={() => navigate('pos')}>＋ New Sale</Button>}</>}
      />

      <div className="today-banner">
        <div className="today-banner-title">
          <span className="today-sun">☀</span>
          <div><b>Today at the counter</b><small>{data.today.invoices} invoice{data.today.invoices === 1 ? '' : 's'} • {prettyDate(data.date)}</small></div>
        </div>
        <div className="today-metrics">
          <div><span>Net sales today</span><b>{money(t.net_sales, sym)}</b></div>
          <div><span>Cash / bank received</span><b>{money(t.received, sym)}</b></div>
          <div><span>Credit given today</span><b>{money(t.credit, sym)}</b></div>
          <div><span>Expenses today</span><b>{money(t.expenses, sym)}</b></div>
          <div><span>Purchases today</span><b>{money(t.purchases, sym)}</b></div>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard icon="₨" tone="teal" label="Net sales this month" value={money(data.month.net_sales, sym)} sub={`${data.month.invoices} invoices • ${prettyDate(data.date).slice(3)}`} />
        <StatCard icon="₹" tone="red" label="Customer receivables" value={money(data.receivable, sym)} sub="Money customers owe the shop" onClick={can('reports') ? () => navigate('reports', { report: 'customer_outstanding' }) : undefined} />
        <StatCard icon="⇄" tone="amber" label="Supplier payables" value={money(data.payable, sym)} sub="Money the shop owes suppliers" onClick={can('reports') ? () => navigate('reports', { report: 'supplier_outstanding' }) : undefined} />
        <StatCard icon="▤" tone="blue" label="Stock value at cost" value={money(data.stock_value, sym)} sub={`Retail value ${money(data.stock_retail_value, sym)}`} onClick={can('stock') ? () => navigate('stock') : undefined} />
        <StatCard icon="◫" tone="green" label="Cash & bank balance" value={money(data.cash_total, sym)} sub={`${data.accounts.length} active account${data.accounts.length === 1 ? '' : 's'}`} onClick={can('accounts') ? () => navigate('accounts') : undefined} />
        <StatCard icon="⚠" tone={`${data.low_stock_count > 0 ? 'red' : 'green'}`} label="Low-stock products" value={number(data.low_stock_count)} sub={data.low_stock_count > 0 ? 'At or below alert level' : 'All stock above alert level'} onClick={can('stock') ? () => navigate('stock', { tab: 'overview', low: 1 }) : undefined} />
      </div>

      <div className="dash-two-col">
        <div className="panel">
          <div className="panel-head"><div><h2>Sales — last 7 days</h2><span>Net sales after discounts and returns</span></div><Badge tone="info">Weekly trend</Badge></div>
          <div className="chart-wrap">
            <div className="chart-y"><span>{money(chartMax, sym)}</span><span>{money(chartMax / 2, sym)}</span><span>Rs. 0</span></div>
            <div className="bars">
              {data.chart.map((c) => (
                <div className="bar-col" key={c.date}>
                  <div className="bar-value">{c.net_sales > 0 ? money(c.net_sales, sym) : ''}</div>
                  <div className="bar-track"><div className={`bar-fill ${c.date === data.date ? 'today' : ''}`} style={{ height: `${Math.max(c.net_sales > 0 ? 4 : 0, (c.net_sales / chartMax) * 100)}%` }} title={`${prettyDate(c.date)}: ${money(c.net_sales, sym)}`} /></div>
                  <div className="bar-label">{prettyDate(c.date).slice(0, 6)}</div>
                  <div className="bar-count">{c.invoices} bill{c.invoices === 1 ? '' : 's'}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="panel">
          <div className="panel-head"><div><h2>Cash & bank accounts</h2><span>Live balances from the ledger</span></div>{can('accounts') && <Button size="sm" onClick={() => navigate('accounts')}>Open Accounts</Button>}</div>
          <div className="account-list">
            {data.accounts.map((a) => (
              <div className="account-row" key={a.id}>
                <span className={`account-dot ${a.type}`}>{a.type === 'cash' ? '▣' : '▤'}</span>
                <div><b>{a.name}</b><small>{a.type === 'cash' ? 'Cash account' : 'Bank account'}</small></div>
                <b className={Number(a.balance) < 0 ? 'text-red' : ''}>{money(a.balance, sym)}</b>
              </div>
            ))}
            <div className="account-total"><span>Total cash & bank</span><b>{money(data.cash_total, sym)}</b></div>
          </div>
          <div className="dash-quick">
            {can('pos') && <Button variant="primary" onClick={() => navigate('pos')}>＋ New Sale</Button>}
            {can('purchases') && <Button onClick={() => navigate('purchases')}>＋ Purchase</Button>}
            {can('cash') && <Button onClick={() => navigate('cash-in')}>＋ Cash In</Button>}
            {can('expenses') && <Button onClick={() => navigate('expenses')}>＋ Expense</Button>}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><div><h2>Recent invoices</h2><span>Latest bills saved on this computer</span></div>{can('invoices') && <Button size="sm" onClick={() => navigate('invoices')}>View All Invoices</Button>}</div>
        <DataTable columns={invoiceCols} rows={data.recent_invoices} empty="No invoices saved yet. Open POS to make the first sale." />
      </div>

      <div className="dash-two-col">
        <div className="panel">
          <div className="panel-head"><div><h2>Low-stock watch</h2><span>Products at or below their alert level</span></div>{can('stock') && <Button size="sm" onClick={() => navigate('stock', { tab: 'overview', low: 1 })}>Open Stock</Button>}</div>
          <DataTable columns={lowCols} rows={data.low_stock} empty="No low-stock products right now." />
        </div>
        <div className="panel">
          <div className="panel-head"><div><h2>Shop at a glance</h2><span>Master record counts</span></div></div>
          <div className="glance-grid">
            <button type="button" onClick={() => can('products') && navigate('products')}><b>{number(data.counts.products)}</b><span>Active products</span></button>
            <button type="button" onClick={() => can('customers') && navigate('customers')}><b>{number(data.counts.customers)}</b><span>Active customers</span></button>
            <button type="button" onClick={() => can('suppliers') && navigate('suppliers')}><b>{number(data.counts.suppliers)}</b><span>Active suppliers</span></button>
            <button type="button" onClick={() => can('reports') && navigate('reports', { report: 'profit_loss' })}><b>P&amp;L</b><span>Open profit report</span></button>
          </div>
          {data.today.returns_docs > 0 && <div className="dash-foot-note">Sale returns today: <b>{money(data.today.returns_docs, sym)}</b> (already subtracted from net sales).</div>}
          {data.customer_advances < 0 && <div className="dash-foot-note">Customer advances held: <b>{money(Math.abs(data.customer_advances), sym)}</b>.</div>}
        </div>
      </div>
    </div>
  );
}
