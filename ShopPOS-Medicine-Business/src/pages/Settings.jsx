import { useState } from 'react';
import { useApp, PageHead, Button, Field, ErrorNotice, Notice } from '../components/UI.jsx';

const SECTIONS = [
  {
    title: 'Shop Identity', note: 'Printed on receipts, A4 invoices, reports and the main menu.',
    fields: [
      ['shop_name', 'Shop name', 'input'], ['shop_tagline', 'Tagline / business type', 'input'], ['shop_city', 'City', 'input'], ['phone', 'Phone', 'input'],
      ['email', 'Email', 'input'], ['ntn', 'NTN / tax number', 'input'], ['developer', 'Software credit', 'input'], ['address', 'Shop address', 'textarea']
    ]
  },
  {
    title: 'Number Prefixes', note: 'Each document type has its own running number. Change a prefix only if you need a new series.',
    fields: [
      ['invoice_prefix', 'Sale invoice prefix'], ['purchase_prefix', 'Purchase prefix'], ['sale_return_prefix', 'Sale return prefix'], ['purchase_return_prefix', 'Purchase return prefix'],
      ['cash_in_prefix', 'Cash in prefix'], ['cash_out_prefix', 'Cash out prefix'], ['expense_prefix', 'Expense prefix'], ['transfer_prefix', 'Transfer prefix'],
      ['adjustment_prefix', 'Stock adjustment prefix'], ['customer_prefix', 'Customer code prefix'], ['supplier_prefix', 'Supplier code prefix'], ['currency', 'Currency code']
    ]
  },
  {
    title: 'Defaults & Printing', note: 'Used when you open a new sale or product form.',
    fields: [
      ['currency_symbol', 'Currency symbol', 'input'], ['default_tax_rate', 'Default tax %', 'number'], ['low_stock_default', 'Default low-stock alert level', 'number'], ['thermal_width', 'Thermal paper width (mm)', 'number']
    ]
  }
];

export default function Settings() {
  const { api, settings, setSettings, notify } = useApp();
  const [form, setForm] = useState({ ...settings });
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  const setField = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setSaved(''); };
  const save = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try {
      const updated = await api.call('saveSettings', [form]);
      setSettings(updated); setForm({ ...updated }); setSaved('Shop settings saved. New bills and printouts use these values now.'); notify('Shop settings saved.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const reload = async () => { setError(''); try { const fresh = await api.call('getSettings'); setForm({ ...fresh }); setSettings(fresh); setSaved(''); notify('Saved settings reloaded.', 'info'); } catch (err) { setError(err.message); } };

  return (
    <div className="page-pad">
      <PageHead title="Shop Settings" subtitle="Name, address, prefixes, currency and print text used across ShopPOS." actions={<><Button onClick={reload}>↻ Reload Saved</Button><Button variant="primary" form="settings-form" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save All Settings'}</Button></>} />
      <ErrorNotice error={error} onClose={() => setError('')} />
      {saved && <Notice tone="success" onClose={() => setSaved('')}>{saved}</Notice>}
      <form id="settings-form" onSubmit={save} className="settings-layout">
        <div className="settings-main">
          {SECTIONS.map((section) => (
            <div className="panel" key={section.title}>
              <div className="panel-head"><div><h2>{section.title}</h2><span>{section.note}</span></div></div>
              <div className={`form-grid ${section.title === 'Shop Identity' ? 'form-grid-2' : 'form-grid-3'}`}>
                {section.fields.map(([key, label, type]) => (
                  <Field key={key} label={label} className={key === 'address' ? 'span-2' : ''} required={key === 'shop_name'}>
                    {type === 'textarea'
                      ? <textarea className="input textarea" rows={2} value={form[key] ?? ''} onChange={(e) => setField(key, e.target.value)} />
                      : <input className="input" type={type === 'number' ? 'number' : 'text'} min={type === 'number' ? '0' : undefined} step={type === 'number' ? 'any' : undefined} value={form[key] ?? ''} onChange={(e) => setField(key, e.target.value)} />}
                  </Field>
                ))}
              </div>
            </div>
          ))}
          <div className="panel">
            <div className="panel-head"><div><h2>Print Messages</h2><span>Shown at the bottom of the thermal receipt and A4 invoice.</span></div></div>
            <div className="form-grid form-grid-2">
              <Field label="Thermal receipt footer"><textarea className="input textarea" rows={2} value={form.receipt_footer ?? ''} onChange={(e) => setField('receipt_footer', e.target.value)} placeholder="Thank you for shopping with us!" /></Field>
              <Field label="A4 invoice footer / terms"><textarea className="input textarea" rows={2} value={form.invoice_footer ?? ''} onChange={(e) => setField('invoice_footer', e.target.value)} placeholder="Goods once sold are returnable within 7 days with the original receipt." /></Field>
            </div>
          </div>
        </div>
        <aside className="settings-side">
          <div className="panel settings-preview">
            <div className="panel-head"><div><h2>Live Preview</h2><span>Receipt header and footer</span></div></div>
            <div className="receipt-preview">
              <div className="rp-shop">{form.shop_name || 'SHOP NAME'}</div>
              <div className="rp-city">{form.shop_city}</div>
              <div className="rp-tag">{form.shop_tagline}</div>
              <div className="rp-line" />
              <div className="rp-row"><span>Invoice</span><span>{form.invoice_prefix || 'INV-'}000001</span></div>
              <div className="rp-row"><span>Customer</span><span>Walk-in Customer</span></div>
              <div className="rp-line" />
              <div className="rp-row"><span>Sugar 1 kg × 2</span><span>{(form.currency_symbol || 'Rs.')} 290.00</span></div>
              <div className="rp-row rp-total"><span>GRAND TOTAL</span><span>{(form.currency_symbol || 'Rs.')} 290.00</span></div>
              <div className="rp-line" />
              <div className="rp-thanks">{form.receipt_footer || 'Thank you for shopping with us!'}</div>
              <div className="rp-tiny">Printed by ShopPOS</div>
            </div>
            <div className="preview-facts">
              <div><span>Tax default</span><b>{form.default_tax_rate || 0}%</b></div>
              <div><span>Low-stock alert</span><b>{form.low_stock_default || 0}</b></div>
              <div><span>Thermal paper</span><b>{form.thermal_width || 80} mm</b></div>
              <div><span>Prefixes</span><b>{form.invoice_prefix} {form.purchase_prefix} {form.sale_return_prefix}</b></div>
            </div>
          </div>
          <div className="panel settings-tip">
            <h3>Good to know</h3>
            <ul>
              <li>Document numbers always stay unique, even if you change a prefix later.</li>
              <li>Changing the shop name does not change old invoices; reprints use the current settings.</li>
              <li>Low-stock alert levels are stored per product. This default only fills new products.</li>
              <li>All settings are stored in the local SQLite database and work offline.</li>
            </ul>
          </div>
        </aside>
      </form>
    </div>
  );
}
