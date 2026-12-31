import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Tabs, SearchBox, Toolbar, Field, Badge, ErrorNotice, Notice, StatCard } from '../components/UI.jsx';
import { money, qty, todayISO, prettyDate } from '../lib/format.js';
import { exportCsv } from '../lib/files.js';

const TYPE_LABELS = {
  opening: 'Opening', purchase: 'Purchase', sale: 'Sale', sale_return: 'Sale return', purchase_return: 'Purchase return',
  adjustment_in: 'Adjustment +', adjustment_out: 'Adjustment −', damage: 'Damage', expiry: 'Expiry', void: 'Invoice void'
};

export default function Stock({ params = {} }) {
  const { api, settings, can, notify } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [tab, setTab] = useState(params.tab || 'overview');
  const [report, setReport] = useState(null);
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [movements, setMovements] = useState([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [lowOnly, setLowOnly] = useState(!!params.low);
  const [histProduct, setHistProduct] = useState('');
  const [histType, setHistType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [adj, setAdj] = useState({ product_id: params.productId || '', type: 'adjustment_in', date: todayISO(), qty: '1', reason: '' });
  const [adjError, setAdjError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadBase = useCallback(async () => {
    setError('');
    try {
      const [r, p, c] = await Promise.all([api.call('stockReport', [{}]), api.call('listProducts', [{ include_inactive: true }]), api.call('listCategories')]);
      setReport(r); setProducts(p); setCats(c);
      setAdj((a) => ({ ...a, product_id: a.product_id || p.find((x) => x.active)?.id || p[0]?.id || '' }));
    } catch (e) { setError(e.message); }
  }, [api]);
  useEffect(() => { loadBase(); }, [loadBase]);

  const loadMovements = useCallback(async () => {
    try {
      const filter = { product_id: tab === 'adjustments' ? null : histProduct || null, type: tab === 'adjustments' ? '' : histType, from, to, limit: 600 };
      let list = await api.call('listStockMovements', [filter]);
      if (tab === 'adjustments') list = list.filter((m) => ['adjustment_in', 'adjustment_out', 'damage', 'expiry'].includes(m.type) || m.ref_type === 'adjustment');
      setMovements(list);
    } catch (e) { setError(e.message); }
  }, [api, tab, histProduct, histType, from, to]);
  useEffect(() => { if (tab !== 'overview') loadMovements(); }, [tab, loadMovements]);

  const overviewRows = useMemo(() => {
    if (!report) return [];
    const s = search.trim().toLowerCase();
    return report.rows.filter((r) => (catFilter ? r.category_name === cats.find((c) => String(c.id) === String(catFilter))?.name : true)
      && (lowOnly ? r.low_stock : true)
      && (!s || r.name.toLowerCase().includes(s) || r.code.toLowerCase().includes(s) || (r.barcode || '').toLowerCase().includes(s)));
  }, [report, search, catFilter, lowOnly, cats]);

  const selectedProduct = products.find((p) => p.id === Number(adj.product_id));

  const submitAdjust = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setAdjError('');
    try {
      await api.call('adjustStock', [{ product_id: Number(adj.product_id), type: adj.type, date: adj.date, qty: Number(adj.qty), reason: adj.reason }]);
      notify('Stock adjustment saved.'); setAdj((a) => ({ ...a, qty: '1', reason: '' })); await loadBase(); await loadMovements();
    } catch (err) { setAdjError(err.message); }
    finally { setBusy(false); }
  };

  const exportOverview = async () => {
    try {
      const res = await exportCsv(api, `stock-report-${todayISO()}`, [
        { label: 'Code', key: 'code' }, { label: 'Product', key: 'name' }, { label: 'Category', key: 'category_name' }, { label: 'Unit', key: 'unit_abbr' },
        { label: 'Opening', key: 'opening' }, { label: 'Stock in', key: 'stock_in' }, { label: 'Stock out', key: 'stock_out' }, { label: 'Closing', key: 'closing' },
        { label: 'Alert level', key: 'reorder_level' }, { label: 'Cost', key: 'purchase_price' }, { label: 'Stock value at cost', key: 'closing_value' },
        { label: 'Retail value', key: 'retail_value' }, { label: 'Low stock', key: (r) => (r.low_stock ? 'Yes' : 'No') }
      ], overviewRows);
      if (res.ok) notify(`CSV saved: ${res.path}`);
    } catch (err) { notify(err.message, 'error'); }
  };

  const overviewCols = [
    { key: 'code', label: 'Code', width: 88, render: (r) => <span className="mono">{r.code}</span> },
    { key: 'name', label: 'Product', render: (r) => <div><b>{r.name}</b><div className="muted">{r.category_name} • {r.unit_abbr}</div></div> },
    { key: 'opening', label: 'Opening', align: 'right', render: (r) => qty(r.opening) },
    { key: 'stock_in', label: 'Stock in', align: 'right', render: (r) => <span className="text-green">+{qty(r.stock_in)}</span> },
    { key: 'stock_out', label: 'Stock out', align: 'right', render: (r) => <span className="text-red">−{qty(r.stock_out)}</span> },
    { key: 'closing', label: 'In stock', align: 'right', render: (r) => <b className={r.low_stock ? 'text-red' : ''}>{qty(r.closing)}</b> },
    { key: 'reorder_level', label: 'Alert at', align: 'right', render: (r) => qty(r.reorder_level) },
    { key: 'closing_value', label: 'Value at cost', align: 'right', render: (r) => money(r.closing_value, sym) },
    { key: 'retail_value', label: 'Retail value', align: 'right', render: (r) => money(r.retail_value, sym) },
    { key: 'state', label: 'State', width: 100, render: (r) => !r.active ? <Badge tone="neutral">Inactive</Badge> : r.closing <= 0 ? <Badge tone="danger">Out of stock</Badge> : r.low_stock ? <Badge tone="warn">Low stock</Badge> : <Badge tone="ok">In stock</Badge> }
  ];

  const movementCols = [
    { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) },
    { key: 'ref_no', label: 'Reference', render: (r) => <span className="mono">{r.ref_no || '—'}</span> },
    { key: 'product_name', label: 'Product', render: (r) => <div><b>{r.product_name}</b><div className="muted">{r.product_code}</div></div> },
    { key: 'type', label: 'Movement', render: (r) => <Badge tone={['sale', 'purchase_return', 'adjustment_out', 'damage', 'expiry', 'void'].includes(r.type) ? 'warn' : 'ok'}>{TYPE_LABELS[r.type] || r.type}</Badge> },
    { key: 'qty_in', label: 'In', align: 'right', render: (r) => Number(r.qty_in) > 0 ? <b className="text-green">+{qty(r.qty_in)} {r.unit_abbr}</b> : '—' },
    { key: 'qty_out', label: 'Out', align: 'right', render: (r) => Number(r.qty_out) > 0 ? <b className="text-red">−{qty(r.qty_out)} {r.unit_abbr}</b> : '—' },
    { key: 'unit_cost', label: 'Unit cost', align: 'right', render: (r) => money(r.unit_cost, sym) },
    { key: 'notes', label: 'Note / user', render: (r) => <div>{r.notes || <span className="muted">—</span>}{r.username && <div className="muted">by {r.username}</div>}</div> }
  ];

  return (
    <div className="page-pad">
      <PageHead
        title="Stock Management"
        subtitle="Stock valuation, movement history, adjustments, damage and expiry records."
        actions={<>{tab === 'overview' && <Button onClick={exportOverview}>⇩ Export CSV</Button>}{tab === 'overview' && can('stock') && <Button variant="primary" onClick={() => setTab('adjustments')}>± Adjust Stock</Button>}</>}
      />
      <ErrorNotice error={error} onClose={() => setError('')} />
      {report && (
        <div className="stats-grid stats-grid-4">
          <StatCard icon="▤" tone="blue" label="Stock value at cost" value={money(report.totals.closing_value, sym)} sub={`${report.totals.active_products} active products`} />
          <StatCard icon="₨" tone="teal" label="Retail value of stock" value={money(report.totals.retail_value, sym)} sub="If all stock sells at sale price" />
          <StatCard icon="⚠" tone={`${report.totals.low_stock ? 'red' : 'green'}`} label="Low-stock products" value={report.totals.low_stock} sub="At or below alert level" />
          <StatCard icon="◫" tone="amber" label="Opening stock value" value={money(report.totals.opening_value, sym)} sub="Cost value at the start of records" />
        </div>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Stock Overview' }, { value: 'history', label: 'Stock History' }, { value: 'adjustments', label: 'Stock Adjustments' }]} />

      {tab === 'overview' && (
        <>
          <Toolbar>
            <SearchBox value={search} onChange={setSearch} placeholder="Search product, code or barcode…" />
            <select className="input toolbar-select" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <label className="check-inline"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock only</label>
            <div className="toolbar-spacer" /><div className="toolbar-sum"><span><b>{overviewRows.length}</b> products</span></div>
          </Toolbar>
          <div className="panel"><DataTable columns={overviewCols} rows={overviewRows} empty="No stock records match these filters." rowClass={(r) => (!r.active ? 'row-inactive' : r.low_stock ? 'row-low' : '')} /></div>
        </>
      )}

      {(tab === 'history' || tab === 'adjustments') && (
        <>
          {tab === 'adjustments' && (
            <div className="panel adjust-panel">
              <div className="panel-head"><div><h2>Make a stock adjustment</h2><span>Use for physical count correction, damaged goods or expired stock. Stock is updated automatically.</span></div></div>
              <form className="adjust-form" onSubmit={submitAdjust}>
                {adjError && <Notice tone="error">{adjError}</Notice>}
                <div className="form-grid-4">
                  <Field label="Product" required className="span-2"><select className="input" value={adj.product_id} onChange={(e) => setAdj((a) => ({ ...a, product_id: e.target.value }))} autoFocus>{products.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.code} (stock {qty(p.stock)} {p.unit_abbr})</option>)}</select></Field>
                  <Field label="Type" required><select className="input" value={adj.type} onChange={(e) => setAdj((a) => ({ ...a, type: e.target.value }))}><option value="adjustment_in">Stock in (+ correction)</option><option value="adjustment_out">Stock out (− correction)</option><option value="damage">Damaged stock (−)</option><option value="expiry">Expired stock (−)</option></select></Field>
                  <Field label="Date" required><input className="input" type="date" value={adj.date} onChange={(e) => setAdj((a) => ({ ...a, date: e.target.value }))} /></Field>
                  <Field label={`Quantity ${selectedProduct ? `(${selectedProduct.unit_abbr})` : ''}`} required hint={selectedProduct && !selectedProduct.allow_decimal ? 'Whole number only.' : ''}><input className="input" type="number" min="0" step={selectedProduct?.allow_decimal ? '0.001' : '1'} value={adj.qty} onChange={(e) => setAdj((a) => ({ ...a, qty: e.target.value }))} /></Field>
                  <Field label="Reason" required className="span-3"><input className="input" value={adj.reason} onChange={(e) => setAdj((a) => ({ ...a, reason: e.target.value }))} placeholder="e.g. Physical count correction, broken item, expired lot" /></Field>
                </div>
                <div className="adjust-form-foot"><span>{selectedProduct ? <>Current stock: <b>{qty(selectedProduct.stock)} {selectedProduct.unit_abbr}</b></> : 'Select a product.'}</span><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save Stock Adjustment'}</Button></div>
              </form>
            </div>
          )}
          <Toolbar>
            {tab === 'history' && <>
              <select className="input toolbar-select" value={histProduct} onChange={(e) => setHistProduct(e.target.value)}><option value="">All products</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <select className="input toolbar-select" value={histType} onChange={(e) => setHistType(e.target.value)}><option value="">All movement types</option>{Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </>}
            <label className="inline-date">From <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label className="inline-date">To <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
            {(from || to) && <Button size="sm" onClick={() => { setFrom(''); setTo(''); }}>Clear dates</Button>}
            <div className="toolbar-spacer" /><div className="toolbar-sum"><span><b>{movements.length}</b> movements{movements.length >= 600 ? ' (latest 600 shown)' : ''}</span></div>
          </Toolbar>
          <div className="panel"><DataTable columns={movementCols} rows={movements} empty="No stock movements found." /></div>
        </>
      )}
    </div>
  );
}
