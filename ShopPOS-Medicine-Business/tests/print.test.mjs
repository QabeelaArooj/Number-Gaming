import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReceiptHtml, buildInvoiceHtml, amountInWords } from '../src/lib/print.js';

const settings = {
  shop_name: 'AL-SAEED TRADERS', shop_city: 'MIANWALI', shop_tagline: 'General Store & Wholesale',
  address: 'Main Bazaar, Mianwali', phone: '0300-0000000', email: '', ntn: '', developer: 'SoftTech Services',
  currency_symbol: 'Rs.', thermal_width: 80, receipt_footer: 'Thank you for shopping with us!',
  invoice_footer: 'Goods once sold are returnable within 7 days.'
};

const invoice = {
  invoice_no: 'INV-000001', date: '2026-12-25', customer_name: 'Walk-in Customer', customer_phone: '',
  user_name: 'admin', status: 'completed', subtotal: 300, discount: 10, tax_rate: 5, tax: 14.5,
  grand_total: 304.5, paid: 300, balance: 4.5, payment_method: 'Cash', notes: 'Test note',
  items: [
    { name: 'Sugar <1 kg>', code: 'S-1', unit: 'kg', qty: 2, price: 150, discount: 0, line_total: 300, cost: 100 }
  ]
};

test('receipt HTML uses the configured thermal paper width', () => {
  const html80 = buildReceiptHtml(invoice, { ...settings, thermal_width: 80 });
  assert.match(html80, /@page \{ size: 80mm auto; margin: 0; \}/);
  assert.match(html80, /\.receipt \{ width: 76mm;/);
  assert.match(html80, /INV-000001/);
  assert.match(html80, /Rs\. 304\.50/);
  assert.match(html80, /Thank you for shopping with us!/);
  assert.match(html80, /Sugar &lt;1 kg&gt;/);

  const html58 = buildReceiptHtml(invoice, { ...settings, thermal_width: 58 });
  assert.match(html58, /@page \{ size: 58mm auto; margin: 0; \}/);
  assert.match(html58, /\.receipt \{ width: 53mm;/);
  assert.match(html58, /font-size: 9\.8px/);

  const htmlDefault = buildReceiptHtml(invoice, { ...settings, thermal_width: '' });
  assert.match(htmlDefault, /@page \{ size: 80mm auto; margin: 0; \}/);
  const htmlSmall = buildReceiptHtml(invoice, { ...settings, thermal_width: 10 });
  assert.match(htmlSmall, /@page \{ size: 50mm auto; margin: 0; \}/);
  const htmlBig = buildReceiptHtml(invoice, { ...settings, thermal_width: 999 });
  assert.match(htmlBig, /@page \{ size: 120mm auto; margin: 0; \}/);

  const voidHtml = buildReceiptHtml({ ...invoice, status: 'void', void_reason: 'Wrong customer' }, settings);
  assert.match(voidHtml, /\*\*\* VOID INVOICE \*\*\*/);
  assert.match(voidHtml, /VOID: Wrong customer/);
});

test('A4 invoice HTML contains shop, items, totals and terms', () => {
  const html = buildInvoiceHtml(invoice, settings, 'Office Copy');
  assert.match(html, /AL-SAEED TRADERS/);
  assert.match(html, /INV-000001/);
  assert.match(html, /Walk-in Customer/);
  assert.match(html, /Sugar &lt;1 kg&gt;/);
  assert.match(html, /Office Copy/);
  assert.match(html, /Rs\. 304\.50/);
  assert.match(html, /Main Bazaar, Mianwali/);
});

test('amount in words handles rupees and paisa', () => {
  assert.equal(amountInWords(0), 'Zero Only');
  assert.equal(amountInWords(1234.56), 'Rupees One Thousand Two Hundred Thirty Four and Fifty Six Paisa Only');
  assert.equal(amountInWords(100000), 'Rupees One Lakh Only');
  assert.equal(amountInWords(10000000), 'Rupees One Crore Only');
  assert.equal(amountInWords(15.05), 'Rupees Fifteen and Five Paisa Only');
});
