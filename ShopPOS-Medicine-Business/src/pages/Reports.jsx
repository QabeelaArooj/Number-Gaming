import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, ErrorNotice, Loading, StatCard, Tabs, Badge, Empty } from '../components/UI.jsx';
import { money, qty, prettyDate, prettyDateTime, todayISO, addDaysISO, monthStartISO, shortPeriod } from '../lib/format.js';
import { buildReportHtml, deliverPrint } from '../lib/print.js';
import { exportCsv } from '../lib/files.js';

const REPORT_MENU = [
  { kind: 'sales', label: 'Sales Reports', note: 'Daily, weekly, monthly' },
  { kind: 'profit_loss', label: 'Profit & Loss', note: 'Gross and net profit' },
  { kind: 'purchases', label: 'Purchase Report', note: 'Purchases and returns' },
  { kind: 'expenses', label: 'Expenses Report', note: 'By category and voucher' },
  { kind: 'customer_outstanding', label: 'Customer Outstanding', note: 'Receivables and advances' },
  { kind: 'supplier_outstanding', label: 'Supplier Outstanding', note: 'Payables and advances' },
  { kind: 'stock', label: 'Stock Report', note: 'Movement and valuation' }
];

function prevMonthRange() {
  const d = new Date();
  const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const last = new Date(d.getFullYear(), d.getMonth(), 0);
  const p = (n) => String(n).padStart(2, '0');
  const fmt = (x) => `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  return { from: fmt(first), to: fmt(last) };
}

function defaultRange(kind, group) {
  const today = todayISO();
  const monday = (() => { const d = new Date(`${today}T00:00:00`); const day = (d.getDay() + 6) % 7; return addDaysISO(today, -day); })();
  if (kind === 'customer_outstanding' || kind === 'supplier_outstanding') return { from: '', to: '', preset: 'all' };
  if (kind === 'sales') return group === 'day' ? { from: today, to: today, preset: 'today' } : { from: monday, to: today, preset: 'week' };
  return { from: monthStartISO(today), to: today, preset: 'month' };
}

function presetRange(key) {
  const today = todayISO();
  const monday = (() => { const d = new Date(`${today}T00:00:00`); return addDaysISO(today, -((d.getDay() + 6) % 7)); })();
  if (key === 'today') return { from: today, to: today, preset: 'today' };
  if (key === 'week') return { from: monday, to: today, preset: 'week' };
  if (key === 'month') return { from: monthStartISO(today), to: today, preset: 'month' };
  if (key === 'lastmonth') { const r = prevMonthRange(); return { ...r, preset: 'lastmonth' }; }
  return { from: '', to: '', preset: 'all' };
}

function presetLabel(preset, from, to) {
  if (preset === 'today') return `Today • ${prettyDate(from)}`;
  if (preset === 'week') return `This week • ${prettyDate(from)} to ${prettyDate(to)}`;
  if (preset === 'month') return `This month • ${prettyDate(from)} to ${prettyDate(to)}`;
  if (preset === 'lastmonth') return `Last month • ${prettyDate(from)} to ${prettyDate(to)}`;
  if (from || to) return `${from ? prettyDate(from) : 'Beginning'} to ${to ? prettyDate(to) : 'Today'}`;
  return 'All dates (current position)';
}

function buildView(kind, data, sym, group, lowOnly) {
  if (!data) return null;
  const m = (v) => money(v, sym);
  if (kind === 'sales') {
    const rows = data.rows.map((r) => ({
      period: group === 'day' ? prettyDate(r.period) : shortPeriod(r.period, group), periodKey: r.period, invoices: r.invoices, gross_sales: m(r.gross_sales), discounts: m(r.discounts),
      returns: r.returns ? `-${m(r.returns)}` : m(0), net_sales: m(r.net_sales), tax: m(r.tax), total_billed: m(r.total_billed), received: m(r.received), credit: m(r.credit)
    }));
    const t = data.totals;
    return {
      title: group === 'day' ? 'Daily Sales Report' : group === 'week' ? 'Weekly Sales Report' : 'Monthly Sales Report',
      cols: [
        { key: 'period', label: group === 'day' ? 'Date' : group === 'week' ? 'Week' : 'Month' }, { key: 'invoices', label: 'Invoices', align: 'right' },
        { key: 'gross_sales', label: 'Gross sales', align: 'right' }, { key: 'discounts', label: 'Discounts', align: 'right' }, { key: 'returns', label: 'Returns', align: 'right' },
        { key: 'net_sales', label: 'Net sales', align: 'right' }, { key: 'tax', label: 'Tax', align: 'right' }, { key: 'total_billed', label: 'Total billed', align: 'right' },
        { key: 'received', label: 'Received', align: 'right' }, { key: 'credit', label: 'Credit', align: 'right' }
      ],
      rows,
      totals: { period: 'TOTAL', invoices: t.invoices, gross_sales: m(t.gross_sales), discounts: m(t.discounts), returns: t.returns ? `-${m(t.returns)}` : m(0), net_sales: m(t.net_sales), tax: m(t.tax), total_billed: m(t.total_billed), received: m(t.received), credit: m(t.credit) },
      summary: [
        { label: 'Net sales', value: m(t.net_sales), tone: 'teal' }, { label: 'Gross sales', value: m(t.gross_sales), tone: 'blue' },
        { label: 'Sales returns', value: m(t.returns), tone: 'red' }, { label: 'Invoices', value: String(t.invoices), tone: 'amber' },
        { label: 'Payments received', value: m(t.received), tone: 'green' }, { label: 'Credit given', value: m(t.credit), tone: 'red' }
      ],
      extra: { invoices: data.invoices, returns: data.returns }
    };
  }
  if (kind === 'profit_loss') {
    return {
      title: 'Profit & Loss Statement',
      cols: [{ key: 'label', label: 'Profit & Loss line' }, { key: 'amount', label: 'Amount', align: 'right' }],
      rows: data.lines.map((l) => ({ label: l.label, amount: l.amount < 0 ? `(${m(Math.abs(l.amount))})` : m(l.amount), raw: l.kind })),
      totals: null,
      summary: [
        { label: 'Net sales', value: m(data.net_sales), tone: 'teal' }, { label: 'Cost of goods sold', value: m(data.cogs), tone: 'amber' },
        { label: 'Gross profit', value: m(data.gross_profit), tone: 'blue' }, { label: 'Operating expenses', value: m(data.expenses), tone: 'red' },
        { label: 'Net profit', value: m(data.net_profit), tone: data.net_profit >= 0 ? 'green' : 'red' }, { label: 'Net margin', value: `${data.net_margin}%`, tone: 'blue' }
      ],
      extra: { pl: data }
    };
  }
  if (kind === 'purchases') {
    const purchaseRows = data.purchases.map((p) => ({ date: prettyDate(p.date), type: 'Purchase', doc_no: p.purchase_no, party: p.supplier_name, total: m(p.grand_total), paid: m(p.paid), balance: m(p.balance) }));
    const returnRows = data.returns.map((r) => ({ date: prettyDate(r.date), type: 'Purchase return', doc_no: r.return_no, party: r.supplier_name, total: `-${m(r.grand_total)}`, paid: m(r.refunded), balance: m(0) }));
    const rows = [...purchaseRows, ...returnRows].sort((a, b) => (a.date < b.date ? 1 : -1));
    const t = data.totals;
    return {
      title: 'Purchase Report',
      cols: [{ key: 'date', label: 'Date' }, { key: 'type', label: 'Type' }, { key: 'doc_no', label: 'Document' }, { key: 'party', label: 'Supplier' }, { key: 'total', label: 'Amount', align: 'right' }, { key: 'paid', label: 'Paid / refunded', align: 'right' }, { key: 'balance', label: 'Balance', align: 'right' }],
      rows, totals: { date: 'TOTAL', type: '', doc_no: '', party: '', total: m(t.net_purchases), paid: m(t.paid), balance: m(t.balance) },
      summary: [
        { label: 'Gross purchases', value: m(t.purchases), tone: 'blue' }, { label: 'Purchase returns', value: m(t.purchase_returns), tone: 'amber' },
        { label: 'Net purchases', value: m(t.net_purchases), tone: 'teal' }, { label: 'Payments made', value: m(t.paid), tone: 'green' },
        { label: 'Still payable on these bills', value: m(t.balance), tone: 'red' }, { label: 'Documents', value: String(data.purchases.length + data.returns.length), tone: 'blue' }
      ],
      extra: null
    };
  }
  if (kind === 'expenses') {
    const rows = data.rows.map((r) => ({ date: prettyDate(r.date), voucher_no: r.voucher_no, category: r.category, description: r.description || '—', paid_to: r.paid_to || '—', account_name: r.account_name, amount: m(r.amount) }));
    return {
      title: 'Expenses Report',
      cols: [{ key: 'date', label: 'Date' }, { key: 'voucher_no', label: 'Voucher' }, { key: 'category', label: 'Category' }, { key: 'description', label: 'Description' }, { key: 'paid_to', label: 'Paid to' }, { key: 'account_name', label: 'Account' }, { key: 'amount', label: 'Amount', align: 'right' }],
      rows, totals: { date: 'TOTAL', voucher_no: '', category: '', description: '', paid_to: '', account_name: '', amount: m(data.totals.amount) },
      summary: [{ label: 'Total expenses', value: m(data.totals.amount), tone: 'red' }, { label: 'Vouchers', value: String(data.totals.count), tone: 'blue' }, { label: 'Categories used', value: String(data.by_category.length), tone: 'amber' }, { label: 'Largest category', value: data.by_category[0] ? `${data.by_category[0].category} — ${m(data.by_category[0].amount)}` : '—', tone: 'teal' }],
      extra: { by_category: data.by_category }
    };
  }
  if (kind === 'customer_outstanding' || kind === 'supplier_outstanding') {
    const isCust = kind === 'customer_outstanding';
    const rows = data.rows.map((r) => ({ code: r.code, name: r.name, phone: r.phone || '—', balance: m(r.balance), state: Number(r.balance) > 0 ? (isCust ? 'Owes shop' : 'Shop owes') : Number(r.balance) < 0 ? (isCust ? 'Advance with shop' : 'Advance paid') : 'Clear' }));
    return {
      title: isCust ? 'Customer Outstanding Report' : 'Supplier Outstanding Report',
      cols: [{ key: 'code', label: 'Code' }, { key: 'name', label: isCust ? 'Customer' : 'Supplier' }, { key: 'phone', label: 'Phone' }, { key: 'balance', label: isCust ? 'Receivable / advance' : 'Payable / advance', align: 'right' }, { key: 'state', label: 'Status' }],
      rows, totals: { code: 'TOTAL', name: '', phone: '', balance: m(data.totals.net), state: '' },
      summary: [
        { label: isCust ? 'Total receivable' : 'Total payable', value: m(data.totals.receivable_or_payable), tone: isCust ? 'red' : 'amber' },
        { label: isCust ? 'Customer advances' : 'Advances paid', value: m(Math.abs(data.totals.advances)), tone: 'green' },
        { label: 'Net outstanding', value: m(data.totals.net), tone: 'teal' }, { label: 'Parties with balance', value: String(data.rows.length), tone: 'blue' }
      ],
      extra: null
    };
  }
  if (kind === 'stock') {
    const filtered = lowOnly ? data.rows.filter((r) => r.low_stock) : data.rows;
    const rows = filtered.map((r) => ({ code: r.code, name: r.name, category_name: r.category_name, opening: qty(r.opening), stock_in: qty(r.stock_in), stock_out: qty(r.stock_out), closing: `${qty(r.closing)} ${r.unit_abbr}`, reorder_level: qty(r.reorder_level), closing_value: m(r.closing_value), retail_value: m(r.retail_value), state: !r.active ? 'Inactive' : r.closing <= 0 ? 'Out of stock' : r.low_stock ? 'Low stock' : 'In stock' }));
    const totalVal = filtered.reduce((s, r) => s + Number(r.closing_value), 0);
    const totalRetail = filtered.reduce((s, r) => s + Number(r.retail_value), 0);
    const lowCount = filtered.filter((r) => r.low_stock).length;
    return {
      title: lowOnly ? 'Low Stock Report' : 'Stock Report & Valuation',
      cols: [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Product' }, { key: 'category_name', label: 'Category' }, { key: 'opening', label: 'Opening', align: 'right' }, { key: 'stock_in', label: 'In', align: 'right' }, { key: 'stock_out', label: 'Out', align: 'right' }, { key: 'closing', label: 'Closing', align: 'right' }, { key: 'reorder_level', label: 'Alert at', align: 'right' }, { key: 'closing_value', label: 'Cost value', align: 'right' }, { key: 'retail_value', label: 'Retail value', align: 'right' }, { key: 'state', label: 'State' }],
      rows, totals: { code: 'TOTAL', name: '', category_name: '', opening: '', stock_in: '', stock_out: '', closing: '', reorder_level: '', closing_value: m(totalVal), retail_value: m(totalRetail), state: '' },
      summary: [{ label: 'Stock value at cost', value: m(totalVal), tone: 'blue' }, { label: 'Retail value', value: m(totalRetail), tone: 'teal' }, { label: 'Products shown', value: String(filtered.length), tone: 'amber' }, { label: 'Low-stock products', value: String(lowCount), tone: lowCount ? 'red' : 'green' }],
      extra: null
    };
  }
  return null;
}

export default function Reports({ params = {} }) {
  const { api, settings, user, notify } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const initialKind = REPORT_MENU.some((r) => r.kind === params.report) ? params.report : 'sales';
  const initialGroup = ['day', 'week', 'month'].includes(params.group) ? params.group : 'day';
  const initial = defaultRange(initialKind, initialGroup);
  const [kind, setKind] = useState(initialKind);
  const [group, setGroup] = useState(initialGroup);
  const [lowOnly, setLowOnly] = useState(!!params.lowOnly);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [preset, setPreset] = useState(initial.preset);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (kind === 'customer_outstanding' || kind === 'supplier_outstanding' || kind === 'stock') {
        const key = kind === 'stock' ? 'stock' : kind;
        setData(await api.call('report', [key, {}]));
      } else if (kind === 'sales') {
        setData(await api.call('report', ['sales', { from, to, group }]));
      } else {
        setData(await api.call('report', [kind, { from, to }]));
      }
    } catch (e) { setError(e.message); setData(null); }
    finally { setLoading(false); }
  }, [api, kind, group, from, to]);
  useEffect(() => { load(); }, [load]);

  const switchKind = (k) => {
    setKind(k); const g = k === 'sales' ? 'day' : group; if (k === 'sales') setGroup('day');
    const r = defaultRange(k, k === 'sales' ? 'day' : g); setFrom(r.from); setTo(r.to); setPreset(r.preset); setData(null);
  };
  const switchGroup = (g) => {
    setGroup(g); const r = defaultRange('sales', g); setFrom(r.from); setTo(r.to); setPreset(r.preset);
  };
  const applyPreset = (key) => { const r = presetRange(key); setFrom(r.from); setTo(r.to); setPreset(r.preset); };

  const view = useMemo(() => buildView(kind, data, sym, group, lowOnly), [kind, data, sym, group, lowOnly]);
  const rangeText = kind === 'sales' ? `${presetLabel(preset, from, to)} • grouped ${group === 'day' ? 'by day' : group === 'week' ? 'by week' : 'by month'}` : kind === 'customer_outstanding' || kind === 'supplier_outstanding' ? 'Current balances' : kind === 'stock' ? (from || to ? `${prettyDate(from)} to ${prettyDate(to)}` : 'All stock movements to date') : presetLabel(preset, from, to);

  const exportData = async (mode) => {
    if (!view) return;
    setBusy(mode);
    try {
      if (mode === 'csv') {
        const res = await exportCsv(api, `${kind}-report-${todayISO()}`, view.cols.map((c) => ({ label: c.label, key: c.key })), view.totals ? [...view.rows, view.totals] : view.rows);
        if (res.ok) notify(`CSV saved: ${res.path}`);
      } else {
        const html = buildReportHtml({
          title: view.title, subtitle: rangeText, settings, generatedBy: user.username, landscape: view.cols.length > 7,
          summary: view.summary.map((s) => ({ label: s.label, value: s.value })), columns: view.cols, rows: view.totals ? [...view.rows, view.totals] : view.rows
        });
        const res = await deliverPrint(api, mode, { html, defaultName: `${kind}-report-${todayISO()}`, title: `Print ${view.title}`, type: 'a4', landscape: view.cols.length > 7 });
        if (res?.ok) notify(mode === 'pdf' ? `PDF saved: ${res.path}` : res.printed === false && res.failureReason ? `Print not completed: ${res.failureReason}` : 'Report sent to the printer.');
        else if (!res?.canceled) notify(res?.error || 'Printing did not complete.', 'error');
      }
    } catch (e) { notify(e.message, 'error'); }
    finally { setBusy(''); }
  };

  const activeMenu = REPORT_MENU.find((m) => m.kind === kind);
  const footer = view?.totals ? (
    <tr>{view.cols.map((c, i) => <td key={c.key} className={c.align === 'right' ? 'num' : ''}>{i === 0 ? <b>{view.totals[c.key]}</b> : view.totals[c.key]}</td>)}</tr>
  ) : null;

  return (
    <div className="page-pad reports-page">
      <PageHead title="Reports" subtitle="Sales, profit, purchases, expenses, outstanding balances and stock valuation — ready to print or export."
        actions={view && <><Button onClick={() => exportData('csv')} disabled={!!busy}>⇩ CSV</Button><Button onClick={() => exportData('pdf')} disabled={!!busy}>⇩ PDF</Button><Button variant="primary" onClick={() => exportData('print')} disabled={!!busy}>🖨 Print Report</Button></>}
      />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <div className="reports-layout">
        <aside className="report-nav panel">
          <div className="report-nav-title">REPORT CATEGORIES</div>
          {REPORT_MENU.map((r) => <button key={r.kind} type="button" className={`report-nav-btn ${kind === r.kind ? 'active' : ''}`} onClick={() => switchKind(r.kind)}><b>{r.label}</b><small>{r.note}</small></button>)}
        </aside>
        <div className="report-main">
          <div className="panel report-filter">
            <div className="report-filter-top">
              <div><h2>{activeMenu?.label}</h2><span>{rangeText}</span></div>
              {kind === 'sales' && <Tabs value={group} onChange={switchGroup} tabs={[{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]} />}
              {kind === 'stock' && <label className="check-inline"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock only</label>}
            </div>
            {!['customer_outstanding', 'supplier_outstanding', 'stock'].includes(kind) && (
              <div className="report-dates">
                <div className="preset-btns">{[['today', 'Today'], ['week', 'This Week'], ['month', 'This Month'], ['lastmonth', 'Last Month'], ['all', 'All Dates']].map(([k, l]) => <button key={k} type="button" className={`preset-btn ${preset === k ? 'active' : ''}`} onClick={() => applyPreset(k)}>{l}</button>)}</div>
                <label className="inline-date">From <input className="input" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreset('custom'); }} /></label>
                <label className="inline-date">To <input className="input" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreset('custom'); }} /></label>
                <Button size="sm" onClick={load} disabled={loading}>↻ Run</Button>
              </div>
            )}
          </div>

          {loading && !data ? <Loading /> : !view ? <div className="panel"><Empty title="Choose a report">Select a report category on the left.</Empty></div> : (
            <>
              <div className="report-summary-grid">{view.summary.map((s) => <StatCard key={s.label} label={s.label} value={s.value} tone={s.tone} icon="▦" />)}</div>

              {kind === 'profit_loss' && (
                <div className="panel pl-panel">
                  <div className="panel-head"><div><h2>Profit &amp; Loss statement</h2><span>{presetLabel(preset, from, to)} • Tax collected on sales: {money(data.tax_collected, sym)} (not income)</span></div></div>
                  <div className="pl-lines">{data.lines.map((l) => <div key={l.label} className={`pl-line pl-${l.kind}`}><span>{l.label}</span><b>{l.amount < 0 ? `(${money(Math.abs(l.amount), sym)})` : money(l.amount, sym)}</b></div>)}</div>
                  <div className="pl-formula">Net profit = Net sales − Cost of goods sold + Other income − Operating expenses. Sale returns reduce sales; cost of returned goods is added back only when stock was put back on the shelf.</div>
                </div>
              )}

              {kind !== 'profit_loss' && (
                <div className="panel report-table-panel">
                  <div className="panel-head"><div><h2>{view.title}</h2><span>{rangeText} • {view.rows.length} row{view.rows.length === 1 ? '' : 's'}</span></div><Badge tone="info">{view.rows.length} rows</Badge></div>
                  <DataTable columns={view.cols.map((c) => ({ ...c, render: (r) => c.key === 'state' ? <Badge tone={r[c.key] === 'In stock' || r[c.key] === 'Clear' ? 'ok' : r[c.key] === 'Low stock' ? 'warn' : r[c.key] === 'Inactive' ? 'neutral' : ['Owes shop', 'Shop owes', 'Low stock', 'Out of stock'].includes(r[c.key]) ? 'danger' : 'ok'}>{r[c.key]}</Badge> : r[c.key] }))} rows={view.rows} empty="No records in this period." footer={footer} />
                </div>
              )}

              {kind === 'sales' && view.extra && view.extra.invoices.length > 0 && (
                <div className="panel">
                  <div className="panel-head"><div><h2>Invoice detail</h2><span>Each completed invoice in this period</span></div></div>
                  <DataTable columns={[
                    { key: 'invoice_no', label: 'Invoice', render: (r) => <b>{r.invoice_no}</b> }, { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) }, { key: 'customer_name', label: 'Customer' },
                    { key: 'grand_total', label: 'Total', align: 'right', render: (r) => money(r.grand_total, sym) }, { key: 'paid', label: 'Paid', align: 'right', render: (r) => money(r.paid, sym) },
                    { key: 'balance', label: 'Credit', align: 'right', render: (r) => money(r.balance, sym) }, { key: 'payment_method', label: 'Method' }
                  ]} rows={view.extra.invoices} empty="No invoices." />
                </div>
              )}

              {kind === 'expenses' && view.extra?.by_category?.length > 0 && (
                <div className="panel">
                  <div className="panel-head"><div><h2>Expenses by category</h2><span>Where the money went in this period</span></div></div>
                  <div className="category-bars">{view.extra.by_category.map((c) => <div key={c.category} className="category-bar-row"><span>{c.category}</span><div className="category-bar-track"><div className="category-bar-fill" style={{ width: `${Math.max(3, (c.amount / data.totals.amount) * 100)}%` }} /></div><b>{money(c.amount, sym)}</b><small>{((c.amount / data.totals.amount) * 100).toFixed(1)}%</small></div>)}</div>
                </div>
              )}

              <div className="report-print-note">Report generated {prettyDateTime(new Date().toISOString())} • {settings?.shop_name} • Offline SQLite data</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
