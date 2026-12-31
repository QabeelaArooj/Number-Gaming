import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Modal, Field, SearchBox, Toolbar, Badge, ErrorNotice, Notice } from '../components/UI.jsx';
import { money, qty, todayISO } from '../lib/format.js';
import { exportCsv } from '../lib/files.js';

const EMPTY = {
  id: null, code: '', barcode: '', name: '', category_id: '', unit_id: '', purchase_price: '0', sale_price: '0',
  wholesale_price: '0', tax_rate: '0', generic_name: '', manufacturer: '', batch_number: '', manufacturing_date: '', expiry_date: '', opening_stock: '0', reorder_level: '5', active: true
};

export default function Products() {
  const { api, settings, can, notify, confirm, navigate } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [units, setUnits] = useState([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [showInactive, setShowInactive] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [modalError, setModalError] = useState('');
  const [busy, setBusy] = useState(false);
  const [adjust, setAdjust] = useState(null);
  const [adjustError, setAdjustError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [p, c, u] = await Promise.all([api.call('listProducts', [{ search, category_id: catFilter || null, low_stock: lowOnly }]), api.call('listCategories'), api.call('listUnits')]);
      setProducts(p); setCats(c); setUnits(u);
    } catch (e) { setError(e.message); }
  }, [api, search, catFilter, lowOnly]);
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [load]);

  const visible = useMemo(() => products.filter((p) => showInactive || p.active), [products, showInactive]);
  const stats = useMemo(() => visible.reduce((t, p) => ({ stockValue: t.stockValue + Number(p.stock) * Number(p.purchase_price), low: t.low + (p.stock <= p.reorder_level && p.active ? 1 : 0) }), { stockValue: 0, low: 0 }), [visible]);

  const openNew = () => {
    setModalError('');
    const activeCats = cats.filter((c) => c.active); const activeUnits = units.filter((u) => u.active);
    const defCat = activeCats.find((c) => c.name === 'Grocery') || activeCats[0];
    const defUnit = activeUnits.find((u) => u.abbreviation === 'pcs') || activeUnits[0];
    setForm({ ...EMPTY, category_id: defCat?.id || '', unit_id: defUnit?.id || '', reorder_level: settings?.low_stock_default || '5', tax_rate: settings?.default_tax_rate || '0' });
  };
  const openEdit = (p) => {
    setModalError('');
    setForm({ ...p, purchase_price: String(p.purchase_price), sale_price: String(p.sale_price), wholesale_price: String(p.wholesale_price), tax_rate: String(p.tax_rate), reorder_level: String(p.reorder_level) });
  };
  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const genBarcode = async () => {
    try { const code = await api.call('generateBarcode'); setField('barcode', code); }
    catch (e) { setModalError(e.message); }
  };

  const save = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setModalError('');
    try {
      const payload = {
        ...form, category_id: Number(form.category_id), unit_id: Number(form.unit_id),
        purchase_price: Number(form.purchase_price), sale_price: Number(form.sale_price), wholesale_price: Number(form.wholesale_price),
        tax_rate: Number(form.tax_rate), opening_stock: Number(form.opening_stock) || 0, reorder_level: Number(form.reorder_level)
      };
      const saved = await api.call('saveProduct', [payload]);
      notify(`Product "${saved.name}" saved.`);
      setForm(null); await load();
    } catch (err) { setModalError(err.message); }
    finally { setBusy(false); }
  };

  const remove = async (p) => {
    const ok = await confirm({ title: 'Delete product?', message: `Delete "${p.name}"? A product with stock movements or invoice history cannot be deleted. Mark it inactive instead.`, confirmLabel: 'Delete', tone: 'danger' });
    if (!ok) return;
    try { await api.call('deleteProduct', [p.id]); notify('Product deleted.'); await load(); }
    catch (err) { notify(err.message, 'error'); }
  };

  const openAdjust = (p) => { setAdjustError(''); setAdjust({ product: p, type: 'adjustment_in', qty: '1', date: todayISO(), reason: '' }); };
  const saveAdjust = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setAdjustError('');
    try {
      await api.call('adjustStock', [{ product_id: adjust.product.id, date: adjust.date, type: adjust.type, qty: Number(adjust.qty), reason: adjust.reason }]);
      notify(`Stock adjusted for ${adjust.product.name}.`); setAdjust(null); await load();
    } catch (err) { setAdjustError(err.message); }
    finally { setBusy(false); }
  };

  const onExport = async () => {
    try {
      const res = await exportCsv(api, `products-${todayISO()}`, [
        { label: 'Code', key: 'code' }, { label: 'Barcode', key: 'barcode' }, { label: 'Name', key: 'name' }, { label: 'Category', key: 'category_name' },
        { label: 'Unit', key: 'unit_abbr' }, { label: 'Purchase price', key: 'purchase_price' }, { label: 'Sale price', key: 'sale_price' },
        { label: 'Wholesale price', key: 'wholesale_price' }, { label: 'Tax %', key: 'tax_rate' }, { label: 'Stock', key: 'stock' },
        { label: 'Alert level', key: 'reorder_level' }, { label: 'Stock value', key: (p) => (Number(p.stock) * Number(p.purchase_price)).toFixed(2) }, { label: 'Active', key: (p) => (p.active ? 'Yes' : 'No') }
      ], visible);
      if (res.ok) notify(`CSV saved: ${res.path}`);
    } catch (err) { notify(err.message, 'error'); }
  };

  const selectedUnit = units.find((u) => u.id === Number(form?.unit_id));
  const lowUnit = units.find((u) => u.id === Number(adjust?.product?.unit_id));

  const columns = [
    { key: 'code', label: 'Code', width: 92, render: (p) => <span className="mono">{p.code}</span> },
    { key: 'name', label: 'Product', render: (p) => <div><b>{p.name}</b><div className="muted">Barcode: {p.barcode || '—'} {p.generic_name ? `• ${p.generic_name}` : ''}</div>{(p.batch_number || p.expiry_date) && <div className="muted">Batch: {p.batch_number || '—'} • Expiry: {p.expiry_date || '—'}</div>}</div> },
    { key: 'category_name', label: 'Category' },
    { key: 'unit_abbr', label: 'Unit', align: 'center' },
    ...(can('view_cost') ? [{ key: 'purchase_price', label: 'Cost', align: 'right', render: (p) => money(p.purchase_price, sym) }] : []),
    { key: 'sale_price', label: 'Sale price', align: 'right', render: (p) => <b>{money(p.sale_price, sym)}</b> },
    { key: 'stock', label: 'Stock', align: 'right', render: (p) => <span className={p.stock <= p.reorder_level ? 'stock-low' : 'stock-ok'}>{qty(p.stock)} {p.unit_abbr}</span> },
    { key: 'reorder_level', label: 'Alert at', align: 'right', render: (p) => qty(p.reorder_level) },
    { key: 'active', label: 'State', render: (p) => <Badge tone={!p.active ? 'neutral' : p.stock <= 0 ? 'danger' : p.stock <= p.reorder_level ? 'warn' : 'ok'}>{!p.active ? 'Inactive' : p.stock <= 0 ? 'Out of stock' : p.stock <= p.reorder_level ? 'Low stock' : 'In stock'}</Badge> },
    { key: 'actions', label: 'Actions', width: 210, render: (p) => (
      <div className="row-actions" onClick={(e) => e.stopPropagation()}>
        <Button size="xs" onClick={() => openEdit(p)}>Edit</Button>
        {can('stock') && <Button size="xs" onClick={() => openAdjust(p)}>Stock ±</Button>}
        <Button size="xs" variant="danger-soft" onClick={() => remove(p)}>Delete</Button>
      </div>
    ) }
  ];

  return (
    <div className="page-pad">
      <PageHead
        title="Product Management"
        subtitle="Products, barcodes, prices, opening stock and low-stock alert levels."
        actions={<><Button onClick={onExport}>⇩ Export CSV</Button>{can('barcodes') && <Button onClick={() => navigate('barcodes')}>Barcode Labels</Button>}<Button variant="primary" onClick={openNew}>＋ New Product</Button></>}
      />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search by product name, code or barcode…" />
        <select className="input toolbar-select" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="">All categories</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="check-inline"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock only</label>
        <label className="check-inline"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive</label>
        <div className="toolbar-spacer" />
        <div className="toolbar-sum"><span><b>{visible.length}</b> products</span><span>Low stock: <b className={stats.low ? 'text-red' : ''}>{stats.low}</b></span>{can('view_cost') && <span>Stock value: <b>{money(stats.stockValue, sym)}</b></span>}</div>
      </Toolbar>
      <div className="panel">
        <DataTable columns={columns} rows={visible} empty="No products match these filters." rowClass={(p) => (!p.active ? 'row-inactive' : p.active && p.stock <= p.reorder_level ? 'row-low' : '')} />
      </div>

      {form && (
        <Modal
          title={form.id ? 'Edit Product' : 'New Product'} subtitle={form.id ? 'Stock cannot be typed here. Use "Stock ±" to correct stock and keep history.' : 'Opening stock is recorded once as the first stock movement.'}
          onClose={() => setForm(null)} size="lg"
          footer={<><Button onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" type="submit" form="product-form" disabled={busy}>{busy ? 'Saving…' : 'Save Product'}</Button></>}
        >
          <form id="product-form" onSubmit={save} className="form-grid">
            {modalError && <Notice tone="error">{modalError}</Notice>}
            <div className="form-grid-2">
              <Field label="Product name" required className="span-2"><input className="input" value={form.name} onChange={(e) => setField('name', e.target.value)} autoFocus placeholder="e.g. Sugar 1 kg" /></Field>
              <Field label="Product code" required><input className="input" value={form.code} onChange={(e) => setField('code', e.target.value)} placeholder="e.g. P-1001" /></Field>
              <Field label="Barcode" hint="Leave blank to make a new EAN-13 barcode on save.">
                <div className="input-with-btn"><input className="input mono" value={form.barcode} onChange={(e) => setField('barcode', e.target.value)} placeholder="Auto-generate" /><Button onClick={genBarcode}>Generate</Button></div>
              </Field>
              <Field label="Category" required><select className="input" value={form.category_id} onChange={(e) => setField('category_id', e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}{!c.active ? ' (inactive)' : ''}</option>)}</select></Field>
              <Field label="Unit" required><select className="input" value={form.unit_id} onChange={(e) => setField('unit_id', e.target.value)}>{units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.abbreviation}){u.allow_decimal ? ' • decimal' : ''}</option>)}</select></Field>
            </div>
            <div className="form-grid-3">
              <Field label="Generic name"><input className="input" value={form.generic_name || ''} onChange={(e) => setField('generic_name', e.target.value)} placeholder="Active ingredient" /></Field>
              <Field label="Manufacturer / Company"><input className="input" value={form.manufacturer || ''} onChange={(e) => setField('manufacturer', e.target.value)} placeholder="Medicine company" /></Field>
              <Field label="Batch number"><input className="input" value={form.batch_number || ''} onChange={(e) => setField('batch_number', e.target.value)} /></Field>
              <Field label="Manufacturing date"><input className="input" type="date" value={form.manufacturing_date || ''} onChange={(e) => setField('manufacturing_date', e.target.value)} /></Field>
              <Field label="Expiry date"><input className="input" type="date" value={form.expiry_date || ''} onChange={(e) => setField('expiry_date', e.target.value)} /></Field>
            </div>
            <div className="form-grid-4">
              <Field label="Purchase price" required><input className="input" type="number" min="0" step="0.01" value={form.purchase_price} onChange={(e) => setField('purchase_price', e.target.value)} /></Field>
              <Field label="Sale price" required><input className="input" type="number" min="0" step="0.01" value={form.sale_price} onChange={(e) => setField('sale_price', e.target.value)} /></Field>
              <Field label="Wholesale price"><input className="input" type="number" min="0" step="0.01" value={form.wholesale_price} onChange={(e) => setField('wholesale_price', e.target.value)} /></Field>
              <Field label="Tax %"><input className="input" type="number" min="0" max="100" step="0.01" value={form.tax_rate} onChange={(e) => setField('tax_rate', e.target.value)} /></Field>
            </div>
            <div className="form-grid-3">
              {!form.id && <Field label="Opening stock" hint={selectedUnit && !selectedUnit.allow_decimal ? 'Whole number only for this unit.' : 'Decimals allowed for this unit.'}><input className="input" type="number" min="0" step={selectedUnit?.allow_decimal ? '0.001' : '1'} value={form.opening_stock} onChange={(e) => setField('opening_stock', e.target.value)} /></Field>}
              {form.id && <Field label="Current stock"><div className="readonly-box">{qty(form.stock)} {form.unit_abbr} — use Stock ± button to change</div></Field>}
              <Field label="Low-stock alert level"><input className="input" type="number" min="0" step={selectedUnit?.allow_decimal ? '0.001' : '1'} value={form.reorder_level} onChange={(e) => setField('reorder_level', e.target.value)} /></Field>
              <Field label="State"><label className="check-inline check-boxed"><input type="checkbox" checked={!!form.active} onChange={(e) => setField('active', e.target.checked)} /> Active for sale and purchase</label></Field>
            </div>
            {Number(form.sale_price) > 0 && Number(form.purchase_price) > 0 && (
              <div className="margin-note">Margin on sale price: <b>{money(Number(form.sale_price) - Number(form.purchase_price), sym)}</b> ({(((Number(form.sale_price) - Number(form.purchase_price)) / Number(form.sale_price)) * 100).toFixed(1)}%)</div>
            )}
          </form>
        </Modal>
      )}

      {adjust && (
        <Modal
          title={`Stock Adjustment — ${adjust.product.name}`} subtitle={`Current stock: ${qty(adjust.product.stock)} ${adjust.product.unit_abbr}. Every adjustment is saved in stock history.`}
          onClose={() => setAdjust(null)} size="sm"
          footer={<><Button onClick={() => setAdjust(null)}>Cancel</Button><Button variant="primary" type="submit" form="adjust-form" disabled={busy}>{busy ? 'Saving…' : 'Save Adjustment'}</Button></>}
        >
          <form id="adjust-form" onSubmit={saveAdjust} className="form-grid">
            {adjustError && <Notice tone="error">{adjustError}</Notice>}
            <div className="form-grid-2">
              <Field label="Adjustment type" required><select className="input" value={adjust.type} onChange={(e) => setAdjust((a) => ({ ...a, type: e.target.value }))}><option value="adjustment_in">Stock in (found / correction +)</option><option value="adjustment_out">Stock out (correction −)</option><option value="damage">Damaged stock (−)</option><option value="expiry">Expired stock (−)</option></select></Field>
              <Field label="Date" required><input className="input" type="date" value={adjust.date} onChange={(e) => setAdjust((a) => ({ ...a, date: e.target.value }))} /></Field>
            </div>
            <Field label={`Quantity (${adjust.product.unit_abbr})`} required hint={lowUnit && !lowUnit.allow_decimal ? 'Whole number only.' : 'Decimals allowed.'}><input className="input" type="number" min="0" step={lowUnit?.allow_decimal ? '0.001' : '1'} value={adjust.qty} onChange={(e) => setAdjust((a) => ({ ...a, qty: e.target.value }))} autoFocus /></Field>
            <Field label="Reason" required><textarea className="input textarea" rows={2} value={adjust.reason} onChange={(e) => setAdjust((a) => ({ ...a, reason: e.target.value }))} placeholder="e.g. Physical count correction, broken bottle, expired lot" /></Field>
          </form>
        </Modal>
      )}
    </div>
  );
}
