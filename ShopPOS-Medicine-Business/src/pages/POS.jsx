import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp, Button, DataTable, Field, Modal, Badge, Notice } from '../components/UI.jsx';
import { money, qty, todayISO } from '../lib/format.js';
import { buildInvoiceHtml, buildReceiptHtml, deliverPrint } from '../lib/print.js';

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export default function POS() {
  const { api, settings, user, can, notify, navigate } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [catId, setCatId] = useState('');
  const [cart, setCart] = useState([]);
  const [date, setDate] = useState(todayISO());
  const [customerId, setCustomerId] = useState('');
  const [discount, setDiscount] = useState('0');
  const [taxRate, setTaxRate] = useState(settings?.default_tax_rate || '0');
  const [paid, setPaid] = useState('0');
  const [method, setMethod] = useState('Cash');
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [barcodeMsg, setBarcodeMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [lastInvoice, setLastInvoice] = useState(null);
  const [custModal, setCustModal] = useState(null);
  const [custError, setCustError] = useState('');
  const searchRef = useRef(null);
  const saveRef = useRef(null);

  const loadBase = useCallback(async () => {
    try {
      const [p, c, cu, a] = await Promise.all([
        api.call('listProducts', [{ include_inactive: true }]), api.call('listCategories'),
        api.call('listParties', ['customer', '']), api.call('listAccounts')
      ]);
      setProducts(p); setCats(c); setCustomers(cu); setAccounts(a);
      setCustomerId((old) => (cu.some((x) => String(x.id) === String(old) && x.active) ? old : (cu.find((x) => x.active && x.name === 'Walk-in Customer')?.id || cu.find((x) => x.active)?.id || '')));
      setAccountId((old) => (a.some((x) => String(x.id) === String(old) && x.active) ? old : (a.find((x) => x.active && x.type === 'cash')?.id || a.find((x) => x.active)?.id || '')));
    } catch (e) { setError(e.message); }
  }, [api]);
  useEffect(() => { loadBase(); }, [loadBase]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((p) => (catId ? String(p.category_id) === String(catId) : true)
      && (!term || p.name.toLowerCase().includes(term) || p.code.toLowerCase().includes(term) || (p.barcode || '').toLowerCase().includes(term)));
  }, [products, search, catId]);

  const inCartQty = (productId) => cart.filter((c) => c.product_id === productId).reduce((s, c) => s + (Number(c.qty) || 0), 0);

  const addProduct = useCallback((p, silent = false) => {
    if (!p) return false;
    if (!p.active) { notify(`${p.name} is inactive.`, 'error'); return false; }
    if (Number(p.stock) <= 0) { notify(`${p.name} is out of stock.`, 'error'); return false; }
    const existing = cart.find((c) => c.product_id === p.id);
    if (existing && inCartQty(p.id) + 1 > Number(p.stock) + 0.000001) { notify(`Only ${qty(p.stock)} ${p.unit_abbr} of ${p.name} in stock.`, 'error'); return false; }
    setCart((list) => {
      if (existing) return list.map((c) => (c.product_id === p.id ? { ...c, qty: String(r2((Number(c.qty) || 0) + 1)) } : c));
      return [...list, { product_id: p.id, code: p.code, name: p.name, unit: p.unit_abbr, allow_decimal: p.allow_decimal, stock: Number(p.stock), qty: '1', price: String(p.sale_price), discount: '0', cost: Number(p.purchase_price), category: p.category_name }];
    });
    if (!silent) { setBarcodeMsg(''); setSearch(''); searchRef.current?.focus(); }
    return true;
  }, [cart, notify]);

  const onSearchEnter = (e) => {
    const raw = search.trim();
    if (!raw) return;
    e.preventDefault();
    const lower = raw.toLowerCase();
    const exact = products.find((p) => (p.barcode || '').toLowerCase() === lower) || products.find((p) => p.code.toLowerCase() === lower);
    if (exact) {
      if (addProduct(exact)) setBarcodeMsg(`Added: ${exact.name}`);
      return;
    }
    if (filtered.length === 1) {
      if (addProduct(filtered[0])) setBarcodeMsg(`Added: ${filtered[0].name} (matched by name)`);
      return;
    }
    if (filtered.length === 0) setBarcodeMsg(`No product found for "${raw}". Check the barcode or code.`);
    else { setBarcodeMsg(`${filtered.length} matches. Select one from the list or type the full code.`); return; }
    setSearch('');
    searchRef.current?.focus();
  };

  const setLine = (productId, key, value) => setCart((list) => list.map((c) => (c.product_id === productId ? { ...c, [key]: value } : c)));
  const removeLine = (productId) => setCart((list) => list.filter((c) => c.product_id !== productId));
  const bumpQty = (c, delta) => {
    const next = r2((Number(c.qty) || 0) + delta);
    if (next <= 0) { removeLine(c.product_id); return; }
    if (next > c.stock + 0.000001) { notify(`Only ${qty(c.stock)} ${c.unit} of ${c.name} in stock.`, 'error'); return; }
    setLine(c.product_id, 'qty', String(next));
  };

  const totals = useMemo(() => {
    let subtotal = 0; let lineDiscount = 0; let cost = 0;
    for (const c of cart) {
      const q = Number(c.qty) || 0; const p = Number(c.price) || 0; const d = Number(c.discount) || 0;
      subtotal += q * p - Math.min(d, q * p);
      lineDiscount += Math.min(d, q * p);
      cost += q * c.cost;
    }
    subtotal = r2(subtotal);
    const orderDisc = Math.min(r2(Number(discount) || 0), subtotal);
    const taxable = r2(subtotal - orderDisc);
    const tax = r2(taxable * (Number(taxRate) || 0) / 100);
    const grand = r2(taxable + tax);
    const paidNum = method === 'Credit' ? 0 : Math.min(r2(Number(paid) || 0), grand);
    const balance = r2(grand - paidNum);
    return { subtotal, lineDiscount, cost: r2(cost), orderDisc, taxable, tax, grand, paidNum, balance, profit: r2(taxable - cost) };
  }, [cart, discount, taxRate, paid, method]);

  const itemCount = cart.length;
  const totalUnits = cart.reduce((s, c) => s + (Number(c.qty) || 0), 0);
  const selectedCustomer = customers.find((c) => String(c.id) === String(customerId));

  const printInvoice = useCallback(async (inv, mode, kind) => {
    try {
      const html = kind === 'receipt' ? buildReceiptHtml(inv, settings) : buildInvoiceHtml(inv, settings, 'Original for Recipient');
      const res = await deliverPrint(api, mode, {
        html, defaultName: `${kind === 'receipt' ? 'receipt' : 'invoice'}-${inv.invoice_no}`, title: kind === 'receipt' ? 'Print Receipt' : 'Print A4 Invoice', type: kind === 'receipt' ? 'receipt' : 'a4', paperWidth: settings?.thermal_width || 80
      });
      if (res?.ok) {
        if (mode === 'pdf') notify(`PDF saved: ${res.path}`);
        else if (res.printed === false && res.failureReason) notify(`Print job not completed: ${res.failureReason}`, 'error');
        else notify(kind === 'receipt' ? 'Receipt sent to the printer.' : 'A4 invoice sent to the printer.');
      } else if (!res?.canceled) notify(res?.error || 'Printing did not complete.', 'error');
    } catch (e) { notify(e.message, 'error'); }
  }, [api, settings, notify]);

  const validate = () => {
    if (!cart.length) return 'Add at least one product to the cart.';
    if (!customerId) return 'Select a customer. Use "+ New" to add one quickly.';
    for (const c of cart) {
      const q = Number(c.qty); const p = Number(c.price); const d = Number(c.discount) || 0;
      if (!Number.isFinite(q) || q <= 0) return `Enter a valid quantity for ${c.name}.`;
      if (!c.allow_decimal && !Number.isInteger(q)) return `Quantity for ${c.name} must be a whole number.`;
      if (q > c.stock + 0.000001) return `Only ${qty(c.stock)} ${c.unit} of ${c.name} in stock.`;
      if (!Number.isFinite(p) || p < 0) return `Enter a valid price for ${c.name}.`;
      if (d < 0 || d > q * p) return `Discount for ${c.name} cannot be more than its line amount.`;
    }
    if ((Number(discount) || 0) > totals.subtotal) return 'Invoice discount cannot be more than the subtotal.';
    if (method !== 'Credit' && Number(paid) > totals.grand + 0.005) return 'Paid amount cannot be more than the grand total.';
    if (method !== 'Credit' && Number(paid) > 0 && !accountId) return 'Select the cash or bank account that received the payment.';
    return '';
  };

  const save = useCallback(async (saveMode = 'none') => {
    if (busy) return;
    const problem = validate();
    if (problem) { setError(problem); return; }
    setError(''); setBusy(saveMode || 'save');
    try {
      const payload = {
        date, customer_id: Number(customerId),
        items: cart.map((c) => ({ product_id: c.product_id, qty: Number(c.qty), price: Number(c.price), discount: Number(c.discount) || 0 })),
        discount: Number(discount) || 0, tax_rate: Number(taxRate) || 0, paid: method === 'Credit' ? 0 : (Number(paid) || 0),
        payment_method: method, account_id: method === 'Credit' || !(Number(paid) > 0) ? null : Number(accountId), notes
      };
      const inv = await api.call('createSale', [payload]);
      setLastInvoice(inv);
      setCart([]); setDiscount('0'); setPaid('0'); setMethod('Cash'); setNotes(''); setTaxRate(settings?.default_tax_rate || '0'); setSearch(''); setBarcodeMsg('');
      notify(`Invoice ${inv.invoice_no} saved. Stock updated.`);
      await loadBase();
      searchRef.current?.focus();
      if (saveMode === 'receipt') await printInvoice(inv, 'print', 'receipt');
      if (saveMode === 'a4') await printInvoice(inv, 'print', 'a4');
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }, [api, accountId, busy, cart, customerId, date, discount, loadBase, method, notes, paid, printInvoice, settings, taxRate, totals, notify]);

  saveRef.current = save;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'F2') { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
      if (e.key === 'F9') { e.preventDefault(); saveRef.current?.('receipt'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const changeMethod = (value) => {
    setMethod(value);
    if (value === 'Credit') { setPaid('0'); return; }
    if (value === 'Bank Transfer') {
      const bank = accounts.find((a) => a.active && a.type === 'bank');
      if (bank) setAccountId(String(bank.id));
    }
    if (value === 'Cash') {
      const cash = accounts.find((a) => a.active && a.type === 'cash');
      if (cash) setAccountId(String(cash.id));
    }
  };

  const saveCustomer = async (e) => {
    e.preventDefault(); setCustError('');
    try {
      const saved = await api.call('saveParty', ['customer', { ...custModal, opening_balance: 0, active: true }]);
      await loadBase(); setCustomerId(String(saved.id)); setCustModal(null); notify(`Customer "${saved.name}" added.`);
    } catch (err) { setCustError(err.message); }
  };

  const productCols = [
    { key: 'name', label: 'Product', render: (p) => <div><b>{p.name}</b><div className="muted">{p.code} {p.barcode ? `• ${p.barcode}` : ''}</div></div> },
    { key: 'category_name', label: 'Category', render: (p) => <span className="muted">{p.category_name}</span> },
    { key: 'stock', label: 'In stock', align: 'right', render: (p) => <span className={`stock-pill ${p.stock <= 0 ? 'out' : p.stock <= p.reorder_level ? 'low' : ''}`}>{qty(p.stock)} {p.unit_abbr}</span> },
    { key: 'sale_price', label: 'Price', align: 'right', render: (p) => <b>{money(p.sale_price, sym)}</b> },
    { key: 'add', label: '', width: 74, render: (p) => <Button size="xs" variant={p.stock > 0 ? 'primary' : 'default'} disabled={!p.active || p.stock <= 0} onClick={(e) => { e.stopPropagation(); addProduct(p); }}>{!p.active ? 'Inactive' : p.stock > 0 ? '＋ Add' : 'Out'}</Button> }
  ];

  return (
    <div className="pos">
      <section className="pos-left card">
        <div className="pos-head-row">
          <div><div className="pos-title">Sale Invoice</div><div className="pos-sub">Search by name, code or barcode. Press <kbd>Enter</kbd> to add. <kbd>F2</kbd> search • <kbd>F9</kbd> save &amp; print receipt.</div></div>
          <div className="pos-meta-mini">
            <label>Date<input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <div className="pos-auto-no"><span>Invoice no.</span><b>Auto</b></div>
          </div>
        </div>
        <div className="pos-search-row">
          <div className="pos-search">
            <span className="search-icon">⌕</span>
            <input ref={searchRef} className="input" value={search} onChange={(e) => { setSearch(e.target.value); setBarcodeMsg(''); }} onKeyDown={onSearchEnter} placeholder="Scan barcode or type product name / code, then press Enter…" autoFocus />
            {search && <button type="button" className="pos-search-clear" onClick={() => { setSearch(''); searchRef.current?.focus(); }}>×</button>}
          </div>
          <select className="input pos-cat" value={catId} onChange={(e) => setCatId(e.target.value)} aria-label="Filter by category">
            <option value="">All categories</option>
            {cats.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {barcodeMsg && <div className={`pos-scan-msg ${barcodeMsg.startsWith('No product') ? 'warn' : ''}`}>{barcodeMsg}</div>}
        <div className="pos-products">
          <DataTable
            columns={productCols} rows={filtered} rowKey="id" empty="No products match your search." onRowClick={(p) => addProduct(p)}
            rowClass={(p) => (!p.active || p.stock <= 0 ? 'row-inactive' : '')}
          />
        </div>
        <div className="pos-left-foot">
          <span>Showing <b>{filtered.length}</b> of {products.length} active products</span>
          <span>{selectedCustomer ? <>Customer: <b>{selectedCustomer.name}</b>{selectedCustomer.town ? <> • Town: <b>{selectedCustomer.town}</b></> : null} • Balance: <b className={Number(selectedCustomer.balance) > 0 ? 'text-red' : ''}>{money(selectedCustomer.balance, sym)}</b></> : 'No customer selected'}</span>
        </div>
      </section>

      <section className="pos-right card">
        <div className="pos-cart-head">
          <div>
            <div className="pos-title">Current Bill</div>
            <div className="pos-sub">{itemCount} line{itemCount === 1 ? '' : 's'} • {qty(totalUnits)} unit{totalUnits === 1 ? '' : 's'}</div>
          </div>
          <div className="pos-cust">
            <label className="pos-cust-label">Customer</label>
            <div className="pos-cust-row">
              <select className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                {customers.filter((c) => c.active || String(c.id) === String(customerId)).map((c) => <option key={c.id} value={c.id}>{c.name}{Number(c.balance) !== 0 ? ` (${money(c.balance, sym)})` : ''}</option>)}
              </select>
              {can('customers') && <Button size="sm" onClick={() => { setCustError(''); setCustModal({ name: '', phone: '', address: '', town: '' }); }}>＋ New</Button>}
            </div>
          </div>
        </div>

        {lastInvoice && (
          <div className="pos-last">
            <span>Last saved: <b>{lastInvoice.invoice_no}</b> • {money(lastInvoice.grand_total, sym)}</span>
            <div className="pos-last-btns">
              <Button size="xs" onClick={() => printInvoice(lastInvoice, 'print', 'receipt')}>Receipt</Button>
              <Button size="xs" onClick={() => printInvoice(lastInvoice, 'print', 'a4')}>A4</Button>
              <Button size="xs" onClick={() => printInvoice(lastInvoice, 'pdf', 'a4')}>PDF</Button>
            </div>
          </div>
        )}

        <div className="pos-cart-body">
          {cart.length === 0 ? (
            <div className="pos-empty-cart">
              <div className="pos-empty-mark">🛒</div>
              <b>Cart is empty</b>
              <span>Search or scan a product on the left to start the bill. Click a row or press Enter to add it quickly.</span>
            </div>
          ) : (
            <table className="pos-cart-table">
              <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Disc.</th><th className="r">Amount</th><th /></tr></thead>
              <tbody>
                {cart.map((c) => {
                  const lineMax = r2((Number(c.qty) || 0) * (Number(c.price) || 0));
                  const lineAmt = r2(lineMax - Math.min(Number(c.discount) || 0, lineMax));
                  return (
                    <tr key={c.product_id}>
                      <td><b>{c.name}</b><div className="muted">{c.code} • {money(c.cost, sym)} cost • stock {qty(c.stock)} {c.unit}</div></td>
                      <td>
                        <div className="qty-box">
                          <button type="button" onClick={() => bumpQty(c, -1)} tabIndex={-1}>−</button>
                          <input className="input" type="number" min="0" step={c.allow_decimal ? '0.001' : '1'} value={c.qty} onChange={(e) => setLine(c.product_id, 'qty', e.target.value)} aria-label={`Quantity for ${c.name}`} />
                          <button type="button" onClick={() => bumpQty(c, 1)} tabIndex={-1}>+</button>
                        </div>
                      </td>
                      <td>{can('edit_price') ? <input className="input pos-price-input" type="number" min="0" step="0.01" value={c.price} onChange={(e) => setLine(c.product_id, 'price', e.target.value)} aria-label={`Price for ${c.name}`} /> : <span>{money(c.price, sym)}</span>}</td>
                      <td>{can('discount') ? <input className="input pos-price-input" type="number" min="0" step="0.01" value={c.discount} onChange={(e) => setLine(c.product_id, 'discount', e.target.value)} aria-label={`Discount for ${c.name}`} /> : <span>{money(c.discount || 0, sym)}</span>}</td>
                      <td className="r"><b>{money(lineAmt, sym)}</b></td>
                      <td><button type="button" className="line-remove" onClick={() => removeLine(c.product_id)} title="Remove line" aria-label={`Remove ${c.name}`}>×</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {error && <div className="pos-error"><Notice tone="error" onClose={() => setError('')}>{error}</Notice></div>}

        <div className="pos-checkout">
          <div className="pos-totals">
            <div className="tot-row"><span>Subtotal (after line discounts)</span><b>{money(totals.subtotal, sym)}</b></div>
            <div className="tot-row tot-discount"><span>Invoice discount {!can('discount') && <small>(no permission)</small>}</span><input className="input" type="number" min="0" step="0.01" value={discount} disabled={!can('discount')} onChange={(e) => setDiscount(e.target.value)} aria-label="Invoice discount" /></div>
            <div className="tot-row"><span>Tax rate %</span><input className="input" type="number" min="0" max="100" step="0.01" value={taxRate} disabled={!can('discount')} onChange={(e) => setTaxRate(e.target.value)} aria-label="Tax rate" /></div>
            {totals.tax > 0 && <div className="tot-row"><span>Tax amount</span><b>{money(totals.tax, sym)}</b></div>}
            <div className="tot-grand"><span>GRAND TOTAL</span><b>{money(totals.grand, sym)}</b></div>
            {can('view_cost') && cart.length > 0 && <div className="tot-profit">Estimated gross profit on this bill: <b>{money(totals.profit, sym)}</b></div>}
          </div>
          <div className="pos-pay">
            <div className="pay-row">
              <Field label="Payment method"><select className="input" value={method} onChange={(e) => changeMethod(e.target.value)}><option>Cash</option><option>Card</option><option>Bank Transfer</option><option>Credit</option></select></Field>
              <Field label="Amount paid"><input className="input pay-amount" type="number" min="0" step="0.01" value={method === 'Credit' ? '0' : paid} disabled={method === 'Credit'} onChange={(e) => setPaid(e.target.value)} /></Field>
            </div>
            <div className="pay-quick">
              <Button size="xs" onClick={() => { if (method === 'Credit') { notify('Choose Cash, Card or Bank Transfer to receive payment.', 'info'); return; } setPaid(String(totals.grand)); }}>Exact amount</Button>
              <Button size="xs" onClick={() => { setMethod('Credit'); setPaid('0'); }}>Full credit</Button>
              <span>Balance / credit: <b className={totals.balance > 0 ? 'text-red' : 'text-green'}>{money(totals.balance, sym)}</b></span>
            </div>
            {method !== 'Credit' && Number(paid) > 0 && (
              <Field label="Received in account"><select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.filter((a) => a.active || String(a.id) === String(accountId)).map((a) => <option key={a.id} value={a.id}>{a.name} — {money(a.balance, sym)}</option>)}</select></Field>
            )}
            <Field label="Note on invoice (optional)"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Delivery by 5 pm, customer CNIC…" /></Field>
            <div className="pay-actions">
              <Button onClick={() => { setCart([]); setError(''); setDiscount('0'); setPaid('0'); setNotes(''); }} disabled={!cart.length || !!busy}>Clear</Button>
              <Button onClick={() => save('none')} disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save Only'}</Button>
              <Button onClick={() => save('a4')} disabled={!!busy}>{busy === 'a4' ? 'Saving…' : 'Save + A4'}</Button>
              <Button variant="save" className="btn-save-bill" onClick={() => save('receipt')} disabled={!!busy}>{busy === 'receipt' ? 'Saving…' : 'Save + Print Receipt'}</Button>
            </div>
          </div>
        </div>
      </section>

      {custModal && (
        <Modal title="Quick New Customer" subtitle="Add a customer without leaving the sale." onClose={() => setCustModal(null)} size="sm"
          footer={<><Button onClick={() => setCustModal(null)}>Cancel</Button><Button variant="primary" type="submit" form="quick-cust-form">Save Customer</Button></>}>
          <form id="quick-cust-form" onSubmit={saveCustomer} className="form-grid">
            {custError && <Notice tone="error">{custError}</Notice>}
            <Field label="Customer name" required><input className="input" value={custModal.name} onChange={(e) => setCustModal((c) => ({ ...c, name: e.target.value }))} autoFocus placeholder="e.g. Ahmed General Store" /></Field>
            <Field label="Phone"><input className="input" value={custModal.phone} onChange={(e) => setCustModal((c) => ({ ...c, phone: e.target.value }))} placeholder="03xx-xxxxxxx" /></Field>
            <Field label="Town"><input className="input" value={custModal.town || ''} onChange={(e) => setCustModal((c) => ({ ...c, town: e.target.value }))} placeholder="Customer town" /></Field>
            <Field label="Address"><input className="input" value={custModal.address} onChange={(e) => setCustModal((c) => ({ ...c, address: e.target.value }))} placeholder="Optional" /></Field>
          </form>
        </Modal>
      )}
    </div>
  );
}
