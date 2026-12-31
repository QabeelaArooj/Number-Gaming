import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Modal, Field, SearchBox, Toolbar, Badge, ErrorNotice, Notice } from '../components/UI.jsx';
import { money, qty, todayISO, prettyDate } from '../lib/format.js';
import { buildPurchaseHtml, deliverPrint } from '../lib/print.js';
import { exportCsv } from '../lib/files.js';

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const EMPTY_FORM = () => ({ supplier_id: '', date: todayISO(), discount: '0', tax_rate: '0', paid: '0', payment_method: 'Cash', account_id: '', notes: '' });

export default function Purchases() {
  const { api, settings, can, notify, navigate } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [rows, setRows] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM());
  const [cart, setCart] = useState([]);
  const [pick, setPick] = useState({ product_id: '', qty: '1', cost: '' });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState('');
  const [detail, setDetail] = useState(null);
  const [supplierModal, setSupplierModal] = useState(null);
  const [supplierError, setSupplierError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setRows(await api.call('listPurchases', [{ search, from, to }])); }
    catch (e) { setError(e.message); }
  }, [api, search, from, to]);
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [load]);

  const loadMasters = useCallback(async () => {
    try {
      const [s, p, a] = await Promise.all([api.call('listParties', ['supplier', '']), api.call('listProducts', [{ include_inactive: true }]), api.call('listAccounts')]);
      setSuppliers(s); setProducts(p); setAccounts(a);
    } catch (e) { setError(e.message); }
  }, [api]);
  useEffect(() => { loadMasters(); }, [loadMasters]);

  const openNew = () => {
    const f = EMPTY_FORM();
    f.supplier_id = suppliers.find((s) => s.active)?.id || '';
    f.account_id = accounts.find((a) => a.active && a.type === 'cash')?.id || accounts.find((a) => a.active)?.id || '';
    setForm(f); setCart([]); setPick({ product_id: products.find((p) => p.active)?.id || '', qty: '1', cost: '' }); setFormError(''); setFormOpen(true);
  };

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const pickedProduct = products.find((p) => p.id === Number(pick.product_id));

  const addLine = () => {
    if (!pick.product_id) { setFormError('Select a product to add.'); return; }
    if (cart.some((c) => c.product_id === Number(pick.product_id))) { setFormError('That product is already in the purchase. Change its quantity or cost in the table.'); return; }
    const q = Number(pick.qty); const c = Number(pick.cost === '' ? pickedProduct?.purchase_price : pick.cost);
    if (!Number.isFinite(q) || q <= 0) { setFormError('Enter a quantity more than zero.'); return; }
    if (pickedProduct && !pickedProduct.allow_decimal && !Number.isInteger(q)) { setFormError(`Quantity for ${pickedProduct.name} must be a whole number.`); return; }
    if (!Number.isFinite(c) || c < 0) { setFormError('Enter a valid cost.'); return; }
    setCart((list) => [...list, { product_id: pickedProduct.id, code: pickedProduct.code, name: pickedProduct.name, unit: pickedProduct.unit_abbr, allow_decimal: pickedProduct.allow_decimal, qty: String(q), cost: String(c) }]);
    setFormError('');
    setPick((p) => ({ ...p, qty: '1', cost: '' }));
  };
  const setLine = (id, key, value) => setCart((list) => list.map((c) => (c.product_id === id ? { ...c, [key]: value } : c)));
  const removeLine = (id) => setCart((list) => list.filter((c) => c.product_id !== id));

  const totals = useMemo(() => {
    const subtotal = r2(cart.reduce((s, c) => s + (Number(c.qty) || 0) * (Number(c.cost) || 0), 0));
    const disc = Math.min(r2(Number(form.discount) || 0), subtotal);
    const taxable = r2(subtotal - disc);
    const tax = r2(taxable * (Number(form.tax_rate) || 0) / 100);
    const grand = r2(taxable + tax);
    const paid = form.payment_method === 'Credit' ? 0 : Math.min(r2(Number(form.paid) || 0), grand);
    return { subtotal, disc, tax, grand, paid, balance: r2(grand - paid) };
  }, [cart, form.discount, form.tax_rate, form.paid, form.payment_method]);

  const save = async (e) => {
    if (e) e.preventDefault();
    if (busy) return;
    if (!cart.length) { setFormError('Add at least one product.'); return; }
    if (!form.supplier_id) { setFormError('Select a supplier.'); return; }
    if (form.payment_method !== 'Credit' && Number(form.paid) > totals.grand + 0.005) { setFormError('Paid amount cannot be more than the grand total.'); return; }
    setBusy('save'); setFormError('');
    try {
      const purchase = await api.call('createPurchase', [{
        ...form, supplier_id: Number(form.supplier_id), discount: Number(form.discount) || 0, tax_rate: Number(form.tax_rate) || 0,
        paid: form.payment_method === 'Credit' ? 0 : (Number(form.paid) || 0), account_id: form.payment_method === 'Credit' || !(Number(form.paid) > 0) ? null : Number(form.account_id),
        items: cart.map((c) => ({ product_id: c.product_id, qty: Number(c.qty), cost: Number(c.cost) }))
      }]);
      notify(`Purchase ${purchase.purchase_no} saved. Stock increased.`);
      setFormOpen(false); setDetail(purchase); await load(); await loadMasters();
    } catch (err) { setFormError(err.message); }
    finally { setBusy(''); }
  };

  const openDetail = async (r) => {
    try { setDetail(await api.call('getPurchase', [r.id])); }
    catch (err) { notify(err.message, 'error'); }
  };

  const printPurchase = async (purchase, mode) => {
    try {
      setBusy(mode);
      const res = await deliverPrint(api, mode, { html: buildPurchaseHtml(purchase, settings), defaultName: `purchase-${purchase.purchase_no}`, title: 'Print Purchase Voucher', type: 'a4' });
      if (res?.ok) notify(mode === 'pdf' ? `PDF saved: ${res.path}` : res.printed === false && res.failureReason ? `Print not completed: ${res.failureReason}` : 'Purchase voucher sent to the printer.');
      else if (!res?.canceled) notify(res?.error || 'Printing did not complete.', 'error');
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(''); }
  };

  const saveSupplier = async (e) => {
    e.preventDefault(); setSupplierError('');
    try {
      const saved = await api.call('saveParty', ['supplier', { ...supplierModal, opening_balance: 0, active: true }]);
      await loadMasters(); setForm((f) => ({ ...f, supplier_id: saved.id })); setSupplierModal(null); notify(`Supplier "${saved.name}" added.`);
    } catch (err) { setSupplierError(err.message); }
  };

  const onExport = async () => {
    try {
      const res = await exportCsv(api, `purchases-${todayISO()}`, [
        { label: 'Purchase no', key: 'purchase_no' }, { label: 'Date', key: 'date' }, { label: 'Supplier', key: 'supplier_name' }, { label: 'Subtotal', key: 'subtotal' },
        { label: 'Discount', key: 'discount' }, { label: 'Tax', key: 'tax' }, { label: 'Grand total', key: 'grand_total' }, { label: 'Paid', key: 'paid' }, { label: 'Balance', key: 'balance' }
      ], rows);
      if (res.ok) notify(`CSV saved: ${res.path}`);
    } catch (err) { notify(err.message, 'error'); }
  };

  const cols = [
    { key: 'purchase_no', label: 'Purchase no.', render: (r) => <b>{r.purchase_no}</b> },
    { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) },
    { key: 'supplier_name', label: 'Supplier', render: (r) => <div><b>{r.supplier_name}</b>{r.supplier_phone && <div className="muted">{r.supplier_phone}</div>}</div> },
    { key: 'item_count', label: 'Items', align: 'center' },
    { key: 'grand_total', label: 'Total', align: 'right', render: (r) => <b>{money(r.grand_total, sym)}</b> },
    { key: 'paid', label: 'Paid', align: 'right', render: (r) => money(r.paid, sym) },
    { key: 'balance', label: 'Payable', align: 'right', render: (r) => <span className={Number(r.balance) > 0 ? 'text-red' : ''}>{money(r.balance, sym)}</span> },
    { key: 'actions', label: 'Actions', width: 210, render: (r) => <div className="row-actions" onClick={(e) => e.stopPropagation()}><Button size="xs" onClick={() => openDetail(r)}>View</Button><Button size="xs" onClick={() => printPurchase(r, 'print')}>Print</Button>{can('purchase_returns') && <Button size="xs" onClick={() => navigate('purchase-returns', { purchaseId: r.id })}>Return</Button>}</div> }
  ];

  return (
    <div className="page-pad">
      <PageHead
        title="Purchase Management"
        subtitle="Receive supplier stock, record purchase bills and update payables automatically."
        actions={<><Button onClick={onExport}>⇩ Export CSV</Button><Button onClick={() => navigate('purchase-returns')}>Purchase Returns</Button><Button variant="primary" onClick={openNew}>＋ New Purchase</Button></>}
      />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search purchase no., supplier or phone…" />
        <label className="inline-date">From <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="inline-date">To <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {(from || to) && <Button size="sm" onClick={() => { setFrom(''); setTo(''); }}>Clear dates</Button>}
        <div className="toolbar-spacer" /><div className="toolbar-sum"><span><b>{rows.length}</b> purchases</span><span>Total: <b>{money(rows.reduce((s, r) => s + Number(r.grand_total), 0), sym)}</b></span></div>
      </Toolbar>
      <div className="panel"><DataTable columns={cols} rows={rows} empty="No purchases found. Use “New Purchase” to receive stock." /></div>

      {formOpen && (
        <Modal
          title="New Purchase Invoice" subtitle="Stock increases when you save. Supplier payable = grand total − paid." onClose={() => setFormOpen(false)} size="xl"
          footer={<><Button onClick={() => setFormOpen(false)}>Cancel</Button><Button variant="primary" onClick={() => save()} disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save Purchase'}</Button></>}
        >
          {formError && <Notice tone="error" onClose={() => setFormError('')}>{formError}</Notice>}
          <div className="form-grid-4">
            <Field label="Supplier" required className="span-2"><div className="input-with-btn"><select className="input" value={form.supplier_id} onChange={(e) => setField('supplier_id', e.target.value)}><option value="">Select supplier…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{!s.active ? ' (inactive)' : ''}{Number(s.balance) ? ` — payable ${money(s.balance, sym)}` : ''}</option>)}</select><Button onClick={() => { setSupplierError(''); setSupplierModal({ name: '', phone: '', address: '' }); }}>＋ New</Button></div></Field>
            <Field label="Purchase date" required><input className="input" type="date" value={form.date} onChange={(e) => setField('date', e.target.value)} /></Field>
            <Field label="Payment method"><select className="input" value={form.payment_method} onChange={(e) => { const m = e.target.value; setField('payment_method', m); if (m === 'Credit') setField('paid', '0'); }}><option>Cash</option><option>Card</option><option>Bank Transfer</option><option>Credit</option></select></Field>
          </div>

          <div className="purchase-add-row">
            <Field label="Product" className="grow"><select className="input" value={pick.product_id} onChange={(e) => { const product = products.find((p) => p.id === Number(e.target.value)); setPick((p) => ({ ...p, product_id: e.target.value, cost: product ? String(product.purchase_price) : '' })); }}><option value="">Select product…</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.code} (stock {qty(p.stock)} {p.unit_abbr})</option>)}</select></Field>
            <Field label={`Quantity ${pickedProduct ? `(${pickedProduct.unit_abbr})` : ''}`}><input className="input" type="number" min="0" step={pickedProduct?.allow_decimal ? '0.001' : '1'} value={pick.qty} onChange={(e) => setPick((p) => ({ ...p, qty: e.target.value }))} /></Field>
            <Field label="Cost per unit"><input className="input" type="number" min="0" step="0.01" value={pick.cost} onChange={(e) => setPick((p) => ({ ...p, cost: e.target.value }))} placeholder={pickedProduct ? String(pickedProduct.purchase_price) : '0.00'} /></Field>
            <Button variant="teal" onClick={addLine}>＋ Add Item</Button>
          </div>

          <div className="table-wrap purchase-lines">
            <table className="grid">
              <thead><tr><th>Product</th><th style={{ width: 120 }}>Qty</th><th style={{ width: 140 }}>Cost / unit</th><th style={{ width: 130, textAlign: 'right' }}>Line total</th><th style={{ width: 46 }} /></tr></thead>
              <tbody>
                {cart.length === 0 && <tr><td colSpan={5} className="table-empty">No items yet. Select a product above and click “Add Item”.</td></tr>}
                {cart.map((c) => (
                  <tr key={c.product_id}>
                    <td><b>{c.name}</b><div className="muted">{c.code} • {c.unit}</div></td>
                    <td><input className="input" type="number" min="0" step={c.allow_decimal ? '0.001' : '1'} value={c.qty} onChange={(e) => setLine(c.product_id, 'qty', e.target.value)} /></td>
                    <td><input className="input" type="number" min="0" step="0.01" value={c.cost} onChange={(e) => setLine(c.product_id, 'cost', e.target.value)} /></td>
                    <td className="num"><b>{money((Number(c.qty) || 0) * (Number(c.cost) || 0), sym)}</b></td>
                    <td><button type="button" className="line-remove" onClick={() => removeLine(c.product_id)}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="purchase-bottom">
            <div className="purchase-notes">
              <Field label="Notes"><textarea className="input textarea" rows={2} value={form.notes} onChange={(e) => setField('notes', e.target.value)} placeholder="Optional: bill no., vehicle, delivery note…" /></Field>
              <Field label="Received in account (for paid amount)"><select className="input" value={form.account_id} onChange={(e) => setField('account_id', e.target.value)}>{accounts.filter((a) => a.active || String(a.id) === String(form.account_id)).map((a) => <option key={a.id} value={a.id}>{a.name} — {money(a.balance, sym)}</option>)}</select></Field>
            </div>
            <div className="purchase-totals">
              <div className="tot-row"><span>Subtotal</span><b>{money(totals.subtotal, sym)}</b></div>
              <div className="tot-row"><span>Discount</span><input className="input" type="number" min="0" step="0.01" value={form.discount} onChange={(e) => setField('discount', e.target.value)} /></div>
              <div className="tot-row"><span>Tax rate %</span><input className="input" type="number" min="0" max="100" step="0.01" value={form.tax_rate} onChange={(e) => setField('tax_rate', e.target.value)} /></div>
              {totals.tax > 0 && <div className="tot-row"><span>Tax amount</span><b>{money(totals.tax, sym)}</b></div>}
              <div className="tot-grand"><span>GRAND TOTAL</span><b>{money(totals.grand, sym)}</b></div>
              <div className="tot-row"><span>Amount paid</span><input className="input" type="number" min="0" step="0.01" value={form.payment_method === 'Credit' ? '0' : form.paid} disabled={form.payment_method === 'Credit'} onChange={(e) => setField('paid', e.target.value)} /></div>
              <div className="tot-row"><span>Balance payable</span><b className={totals.balance > 0 ? 'text-red' : 'text-green'}>{money(totals.balance, sym)}</b></div>
            </div>
          </div>
        </Modal>
      )}

      {detail && (
        <Modal
          title={`Purchase ${detail.purchase_no}`} subtitle={`${detail.supplier_name} • ${prettyDate(detail.date)} • ${detail.payment_method}`} onClose={() => setDetail(null)} size="lg"
          footer={<><Button onClick={() => setDetail(null)}>Close</Button><Button onClick={() => printPurchase(detail, 'pdf')} disabled={!!busy}>⇩ Save PDF</Button><Button variant="primary" onClick={() => printPurchase(detail, 'print')} disabled={!!busy}>🖨 Print Purchase Voucher</Button></>}
        >
          <div className="detail-top">
            <div><span>Supplier</span><b>{detail.supplier_name}</b></div>
            <div><span>Entered by</span><b>{detail.user_name || '—'}</b></div>
            <div><span>Grand total</span><b>{money(detail.grand_total, sym)}</b></div>
            <div><span>Paid / balance</span><b>{money(detail.paid, sym)} / {money(detail.balance, sym)}</b></div>
            {Number(detail.returned_total) > 0 && <div><span>Returned</span><b className="text-amber">{money(detail.returned_total, sym)}</b></div>}
          </div>
          <div className="table-wrap">
            <table className="grid">
              <thead><tr><th>#</th><th>Product</th><th>Unit</th><th style={{ textAlign: 'right' }}>Qty</th><th style={{ textAlign: 'right' }}>Returned</th><th style={{ textAlign: 'right' }}>Cost</th><th style={{ textAlign: 'right' }}>Line total</th></tr></thead>
              <tbody>{detail.items.map((it, i) => <tr key={it.id}><td>{i + 1}</td><td><b>{it.name}</b><div className="muted">{it.code}</div></td><td>{it.unit}</td><td className="num">{qty(it.qty)}</td><td className="num">{Number(it.returned_qty) > 0 ? <span className="text-amber">{qty(it.returned_qty)}</span> : '—'}</td><td className="num">{money(it.cost, sym)}</td><td className="num"><b>{money(it.line_total, sym)}</b></td></tr>)}</tbody>
            </table>
          </div>
          {detail.notes && <div className="detail-notes"><b>Notes:</b> {detail.notes}</div>}
        </Modal>
      )}

      {supplierModal && (
        <Modal title="Quick New Supplier" subtitle="Add a supplier without leaving the purchase." onClose={() => setSupplierModal(null)} size="sm"
          footer={<><Button onClick={() => setSupplierModal(null)}>Cancel</Button><Button variant="primary" type="submit" form="quick-supplier-form">Save Supplier</Button></>}>
          <form id="quick-supplier-form" onSubmit={saveSupplier} className="form-grid">
            {supplierError && <Notice tone="error">{supplierError}</Notice>}
            <Field label="Supplier name" required><input className="input" value={supplierModal.name} onChange={(e) => setSupplierModal((s) => ({ ...s, name: e.target.value }))} autoFocus placeholder="e.g. Karachi Wholesale Mart" /></Field>
            <Field label="Phone"><input className="input" value={supplierModal.phone} onChange={(e) => setSupplierModal((s) => ({ ...s, phone: e.target.value }))} /></Field>
            <Field label="Address"><input className="input" value={supplierModal.address} onChange={(e) => setSupplierModal((s) => ({ ...s, address: e.target.value }))} /></Field>
          </form>
        </Modal>
      )}
    </div>
  );
}
