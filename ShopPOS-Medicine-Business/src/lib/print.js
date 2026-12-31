import { money, qty, prettyDate, prettyDateTime } from './format.js';

export function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function wordsUnderThousand(n) {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  let out = '';
  if (n >= 100) { out += `${ones[Math.floor(n / 100)]} Hundred `; n %= 100; }
  if (n >= 20) { out += `${tens[Math.floor(n / 10)]} `; n %= 10; }
  if (n > 0) out += `${ones[n]} `;
  return out.trim();
}

export function amountInWords(amount) {
  const total = Math.round(Math.abs(Number(amount) || 0) * 100);
  let rupees = Math.floor(total / 100);
  const paisa = total % 100;
  if (rupees === 0 && paisa === 0) return 'Zero Only';
  const parts = [];
  const crore = Math.floor(rupees / 10000000); rupees %= 10000000;
  const lakh = Math.floor(rupees / 100000); rupees %= 100000;
  const thousand = Math.floor(rupees / 1000); rupees %= 1000;
  if (crore) parts.push(`${wordsUnderThousand(crore)} Crore`);
  if (lakh) parts.push(`${wordsUnderThousand(lakh)} Lakh`);
  if (thousand) parts.push(`${wordsUnderThousand(thousand)} Thousand`);
  if (rupees) parts.push(wordsUnderThousand(rupees));
  let out = `${Number(amount) < 0 ? 'Minus ' : ''}Rupees ${parts.join(' ')}`.replace(/\s+/g, ' ').trim();
  if (paisa) out += ` and ${wordsUnderThousand(paisa)} Paisa`;
  return `${out} Only`;
}

function shopHeader(settings, { small = false } = {}) {
  return `
    <div class="shop-name">${esc(settings.shop_name)}</div>
    ${small ? '' : `<div class="shop-city">${esc(settings.shop_city)}</div>`}
    ${small ? '' : `<div class="shop-tag">${esc(settings.shop_tagline || '')}</div>`}
    <div class="shop-meta">${esc(settings.address || '')}</div>
    <div class="shop-meta">${settings.phone ? `Tel: ${esc(settings.phone)}` : ''}${settings.email ? ` &nbsp;|&nbsp; ${esc(settings.email)}` : ''}${settings.ntn ? ` &nbsp;|&nbsp; NTN: ${esc(settings.ntn)}` : ''}</div>
  `;
}

export function buildReceiptHtml(invoice, settings) {
  const sym = settings.currency_symbol || 'Rs.';
  const paperWidth = Math.min(120, Math.max(50, Number(settings.thermal_width) || 80));
  const narrow = paperWidth <= 60;
  const receiptWidth = paperWidth - (narrow ? 5 : 4);
  const items = invoice.items.map((it) => `
    <tr>
      <td class="r-name">${esc(it.name)}${Number(it.discount) > 0 ? `<div class="r-sub">Less discount ${money(it.discount, sym)}</div>` : ''}</td>
      <td class="r-qty">${qty(it.qty)} ${esc(it.unit)}</td>
      <td class="r-rate">${money(it.price, sym)}</td>
      <td class="r-amt">${money(it.line_total, sym)}</td>
    </tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(invoice.invoice_no)} - Receipt</title>
<style>
  @page { size: ${paperWidth}mm auto; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #111; font-family: "Courier New", Consolas, monospace; font-size: ${narrow ? '9.8px' : '11.5px'}; line-height: 1.35; }
  .receipt { width: ${receiptWidth}mm; margin: 0 auto; padding: ${narrow ? '4mm 2.5mm 5mm' : '5mm 4mm 6mm'}; }
  .shop-name { text-align: center; font-size: 19px; font-weight: 800; letter-spacing: .5px; line-height: 1.15; }
  .shop-city { text-align: center; font-size: 12px; letter-spacing: 2px; margin-top: 1px; }
  .shop-tag { text-align: center; font-size: 11px; margin-top: 2px; }
  .shop-meta { text-align: center; font-size: 10.5px; }
  .rule { border-top: 1px dashed #111; margin: 7px 0; }
  .double { border-top: 3px double #111; margin: 7px 0; }
  .meta-row { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; }
  .meta-row span:last-child { text-align: right; }
  .copy { text-align: center; font-size: 10px; letter-spacing: 2px; margin-bottom: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 10.5px; border-bottom: 1px solid #111; padding: 2px 0; }
  th:nth-child(2), th:nth-child(3), th:nth-child(4) { text-align: right; }
  td { vertical-align: top; padding: 3px 0; border-bottom: 1px dotted #bbb; font-size: 11px; }
  .r-qty, .r-rate, .r-amt { text-align: right; white-space: nowrap; padding-left: 5px; }
  .r-sub { font-size: 9.5px; color: #333; }
  .totals { margin-top: 5px; }
  .totals .row { display: flex; justify-content: space-between; padding: 1.5px 0; font-size: 11.5px; }
  .totals .grand { font-size: 14px; font-weight: 800; border-top: 1px solid #111; border-bottom: 1px solid #111; margin: 4px 0; padding: 4px 0; }
  .void { text-align: center; font-weight: 800; border: 2px solid #111; padding: 3px; margin: 5px 0; letter-spacing: 3px; }
  .thanks { text-align: center; margin-top: 8px; font-size: 11px; }
  .tiny { text-align: center; font-size: 9.5px; margin-top: 5px; color: #222; }
  @media print { body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
</style></head><body>
<div class="receipt">
  ${shopHeader(settings, { small: true })}
  <div class="double"></div>
  <div class="copy">${invoice.status === 'void' ? '*** VOID INVOICE ***' : 'SALE RECEIPT'}</div>
  <div class="meta-row"><span>Invoice</span><span>${esc(invoice.invoice_no)}</span></div>
  <div class="meta-row"><span>Date</span><span>${esc(prettyDate(invoice.date))}</span></div>
  <div class="meta-row"><span>Customer</span><span>${esc(invoice.customer_name)}</span></div>
  ${invoice.customer_phone ? `<div class="meta-row"><span>Phone</span><span>${esc(invoice.customer_phone)}</span></div>` : ''}
  <div class="meta-row"><span>Cashier</span><span>${esc(invoice.user_name || settings.shop_name)}</span></div>
  <div class="rule"></div>
  <table>
    <thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
    <tbody>${items}</tbody>
  </table>
  <div class="totals">
    <div class="row"><span>Subtotal</span><span>${money(invoice.subtotal, sym)}</span></div>
    ${Number(invoice.discount) > 0 ? `<div class="row"><span>Discount</span><span>-${money(invoice.discount, sym)}</span></div>` : ''}
    ${Number(invoice.tax) > 0 ? `<div class="row"><span>Tax (${qty(invoice.tax_rate)}%)</span><span>${money(invoice.tax, sym)}</span></div>` : ''}
    <div class="row grand"><span>GRAND TOTAL</span><span>${money(invoice.grand_total, sym)}</span></div>
    <div class="row"><span>Paid (${esc(invoice.payment_method)})</span><span>${money(invoice.paid, sym)}</span></div>
    <div class="row"><span>Balance due</span><span>${money(invoice.balance, sym)}</span></div>
  </div>
  ${invoice.status === 'void' ? `<div class="void">VOID: ${esc(invoice.void_reason || '')}</div>` : ''}
  <div class="thanks">${esc(settings.receipt_footer || 'Thank you for shopping with us!')}</div>
  <div class="tiny">${esc(settings.shop_city)} &nbsp;•&nbsp; Powered by ShopPOS</div>
</div>
</body></html>`;
}

export function buildInvoiceHtml(invoice, settings, copyType = 'Original for Recipient') {
  const sym = settings.currency_symbol || 'Rs.';
  const items = invoice.items.map((it, i) => `
    <tr>
      <td class="c">${i + 1}</td>
      <td><b>${esc(it.name)}</b><div class="muted">${esc(it.code)}</div></td>
      <td class="c">${esc(it.unit)}</td>
      <td class="r">${qty(it.qty)}</td>
      <td class="r">${money(it.price, sym)}</td>
      <td class="r">${Number(it.discount) > 0 ? money(it.discount, sym) : '-'}</td>
      <td class="r"><b>${money(it.line_total, sym)}</b></td>
    </tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(invoice.invoice_no)} - Sale Invoice</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #1b1b1b; font-size: 12px; line-height: 1.4; background: #fff; }
  .page { padding: 13mm 13mm 12mm; min-height: 100%; position: relative; }
  .head { display: flex; justify-content: space-between; gap: 20px; border-bottom: 3px solid #8a3a12; padding-bottom: 10px; }
  .shop-name { font-family: Georgia, "Times New Roman", serif; font-size: 30px; font-weight: 700; color: #8a2a12; letter-spacing: 1px; line-height: 1.1; }
  .shop-city { font-size: 12px; letter-spacing: 4px; color: #333; margin-top: 2px; }
  .shop-tag { font-size: 11px; color: #7a4b1e; margin-top: 3px; font-style: italic; }
  .shop-meta { color: #444; font-size: 11px; margin-top: 2px; }
  .doc-box { min-width: 190px; text-align: right; }
  .doc-title { font-size: 25px; font-weight: 800; letter-spacing: 2px; color: #1b4e5e; line-height: 1; }
  .doc-copy { display: inline-block; margin-top: 5px; font-size: 9.5px; letter-spacing: 1px; text-transform: uppercase; background: #f3e6c8; border: 1px solid #c9a96c; padding: 2px 7px; color: #6b3a10; }
  .doc-no { margin-top: 7px; font-size: 13px; font-weight: 700; }
  .parties { display: flex; justify-content: space-between; gap: 20px; margin: 14px 0 10px; }
  .party { flex: 1.4; border: 1px solid #d9c9a5; border-left: 4px solid #1f7f96; padding: 8px 11px; background: #fcf9f1; }
  .party-label { font-size: 9px; letter-spacing: 1.4px; color: #8a5a2b; font-weight: 700; text-transform: uppercase; }
  .party-name { font-size: 16px; font-weight: 700; margin-top: 2px; }
  .party-line { font-size: 11px; color: #444; margin-top: 2px; }
  .meta-box { flex: 1; border: 1px solid #d9c9a5; padding: 8px 11px; background: #fcf9f1; }
  .meta-line { display: flex; justify-content: space-between; font-size: 11px; padding: 1.5px 0; gap: 10px; }
  .meta-line span:first-child { color: #6c5a45; }
  table.items { width: 100%; border-collapse: collapse; margin-top: 6px; }
  table.items th { background: #1f6f86; color: #fff; padding: 7px 7px; font-size: 10.5px; letter-spacing: .4px; text-align: left; border: 1px solid #165466; }
  table.items td { padding: 6px 7px; border: 1px solid #d8cfbb; vertical-align: top; }
  table.items tr:nth-child(even) td { background: #fbf8f0; }
  .r { text-align: right; white-space: nowrap; } .c { text-align: center; }
  .muted { color: #7a7a7a; font-size: 10px; margin-top: 1px; }
  .bottom { display: flex; justify-content: space-between; gap: 22px; margin-top: 12px; align-items: flex-start; }
  .words { flex: 1.15; }
  .words-label { font-size: 9.5px; text-transform: uppercase; letter-spacing: 1.2px; color: #8a5a2b; font-weight: 700; }
  .words-text { border: 1px solid #d9c9a5; padding: 7px 9px; margin-top: 3px; font-style: italic; background: #fcf9f1; font-size: 11px; }
  .pay-details { margin-top: 11px; font-size: 11px; }
  .pay-details div { margin-top: 2px; }
  .summary { width: 265px; border: 1px solid #c9b792; background: #fbf6e8; }
  .sum-line { display: flex; justify-content: space-between; padding: 5px 10px; font-size: 12px; border-bottom: 1px solid #e6d8bb; gap: 16px; }
  .sum-line.grand { background: #1f4d5c; color: #fff; font-weight: 800; font-size: 14px; border-bottom: none; padding: 8px 10px; }
  .sum-line.due { font-weight: 700; color: #9b1c1c; }
  .sum-line.paid { color: #155d34; }
  .notes { margin-top: 12px; font-size: 10.5px; color: #555; }
  .signs { display: flex; justify-content: space-between; margin-top: 42px; gap: 30px; }
  .sign { flex: 1; border-top: 1px solid #555; padding-top: 4px; font-size: 10.5px; text-align: center; color: #444; }
  .foot { margin-top: 18px; border-top: 1px solid #d9c9a5; padding-top: 6px; text-align: center; font-size: 9.5px; color: #6a6a6a; }
  .void-mark { position: fixed; top: 42%; left: 16%; right: 16%; text-align: center; font-size: 108px; letter-spacing: 18px; color: rgba(160, 20, 20, .13); font-weight: 900; transform: rotate(-24deg); z-index: 5; pointer-events: none; }
  @media print { body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
</style></head><body>
<div class="page">
  ${invoice.status === 'void' ? '<div class="void-mark">VOID</div>' : ''}
  <div class="head">
    <div>${shopHeader(settings)}</div>
    <div class="doc-box">
      <div class="doc-title">SALE INVOICE</div>
      <div class="doc-copy">${esc(copyType)}</div>
      <div class="doc-no">${esc(invoice.invoice_no)}</div>
      ${invoice.status === 'void' ? '<div class="doc-copy" style="background:#f7d7d7;border-color:#c77">VOID DOCUMENT</div>' : ''}
    </div>
  </div>
  <div class="parties">
    <div class="party">
      <div class="party-label">Billed to</div>
      <div class="party-name">${esc(invoice.customer_name)}</div>
      ${invoice.customer_phone ? `<div class="party-line">Phone: ${esc(invoice.customer_phone)}</div>` : ''}
      ${invoice.customer_address ? `<div class="party-line">${esc(invoice.customer_address)}</div>` : ''}
      ${invoice.customer_town ? `<div class="party-line">Town: ${esc(invoice.customer_town)}</div>` : ''}
      <div class="party-line">Customer code: ${esc(invoice.customer_code || '-')}</div>
    </div>
    <div class="meta-box">
      <div class="meta-line"><span>Invoice date</span><b>${esc(prettyDate(invoice.date))}</b></div>
      <div class="meta-line"><span>Payment method</span><b>${esc(invoice.payment_method)}</b></div>
      <div class="meta-line"><span>Cashier</span><b>${esc(invoice.user_name || '-')}</b></div>
      <div class="meta-line"><span>Status</span><b>${invoice.status === 'void' ? 'VOID' : 'PAID / CREDIT AS SHOWN'}</b></div>
    </div>
  </div>
  <table class="items">
    <thead><tr><th style="width:34px" class="c">#</th><th>Item description</th><th style="width:48px" class="c">Unit</th><th style="width:60px" class="r">Qty</th><th style="width:88px" class="r">Rate</th><th style="width:76px" class="r">Discount</th><th style="width:100px" class="r">Amount</th></tr></thead>
    <tbody>${items}</tbody>
  </table>
  <div class="bottom">
    <div class="words">
      <div class="words-label">Amount in words</div>
      <div class="words-text">${esc(amountInWords(invoice.grand_total))}</div>
      <div class="pay-details">
        <div><b>Paid:</b> ${money(invoice.paid, sym)} ${invoice.account_name ? `through ${esc(invoice.account_name)}` : ''}</div>
        <div><b>Balance due:</b> ${money(invoice.balance, sym)}</div>
        ${invoice.notes ? `<div><b>Notes:</b> ${esc(invoice.notes)}</div>` : ''}
        ${invoice.status === 'void' ? `<div><b>Void reason:</b> ${esc(invoice.void_reason || '')}</div>` : ''}
      </div>
    </div>
    <div class="summary">
      <div class="sum-line"><span>Subtotal</span><span>${money(invoice.subtotal, sym)}</span></div>
      ${Number(invoice.discount) > 0 ? `<div class="sum-line"><span>Discount</span><span>-${money(invoice.discount, sym)}</span></div>` : ''}
      ${Number(invoice.tax) > 0 ? `<div class="sum-line"><span>Tax (${qty(invoice.tax_rate)}%)</span><span>${money(invoice.tax, sym)}</span></div>` : ''}
      <div class="sum-line grand"><span>GRAND TOTAL</span><span>${money(invoice.grand_total, sym)}</span></div>
      <div class="sum-line paid"><span>Amount paid</span><span>${money(invoice.paid, sym)}</span></div>
      <div class="sum-line due"><span>Balance due</span><span>${money(invoice.balance, sym)}</span></div>
    </div>
  </div>
  ${invoice.notes ? `<div class="notes"><b>Notes:</b> ${esc(invoice.notes)}</div>` : ''}
  <div class="signs"><div class="sign">Customer signature</div><div class="sign">Checked by</div><div class="sign">For ${esc(settings.shop_name)}</div></div>
  <div class="foot">${esc(settings.invoice_footer || '')}<br>${esc(settings.shop_name)} • ${esc(settings.shop_city)} • Printed by ShopPOS</div>
</div>
</body></html>`;
}

export function buildPurchaseHtml(purchase, settings) {
  const sym = settings.currency_symbol || 'Rs.';
  const rows = purchase.items.map((it, i) => `<tr><td class="c">${i + 1}</td><td><b>${esc(it.name)}</b><div class="muted">${esc(it.code)}</div></td><td class="c">${esc(it.unit)}</td><td class="r">${qty(it.qty)}</td><td class="r">${money(it.cost, sym)}</td><td class="r"><b>${money(it.line_total, sym)}</b></td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(purchase.purchase_no)} - Purchase Voucher</title>
<style>
  @page { size: A4 portrait; margin: 0; } * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #1b1b1b; font-size: 12px; background: #fff; }
  .page { padding: 13mm; } .head { display: flex; justify-content: space-between; border-bottom: 3px solid #1f5d4e; padding-bottom: 10px; gap: 20px; }
  .shop-name { font-family: Georgia, serif; font-size: 28px; font-weight: 700; color: #1f5d4e; letter-spacing: 1px; } .shop-city { letter-spacing: 4px; font-size: 11px; }
  .shop-tag { font-size: 11px; color: #7a4b1e; font-style: italic; margin-top: 2px; } .shop-meta { font-size: 11px; color: #444; margin-top: 2px; }
  .doc-box { text-align: right; } .doc-title { font-size: 24px; font-weight: 800; letter-spacing: 2px; color: #1f5d4e; } .doc-no { font-size: 13px; font-weight: 700; margin-top: 5px; }
  .parties { display: flex; justify-content: space-between; gap: 20px; margin: 14px 0 10px; } .box { flex: 1; border: 1px solid #cbd8d0; background: #f8fbf9; padding: 8px 11px; }
  .label { font-size: 9px; letter-spacing: 1.3px; text-transform: uppercase; font-weight: 700; color: #4f6c60; } .name { font-size: 16px; font-weight: 700; margin-top: 2px; } .line { font-size: 11px; color: #444; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; } th { background: #1f5d4e; color: #fff; padding: 7px; font-size: 10.5px; text-align: left; border: 1px solid #164236; }
  td { padding: 6px 7px; border: 1px solid #d7dfda; vertical-align: top; } tr:nth-child(even) td { background: #f8fbf9; } .r { text-align: right; } .c { text-align: center; } .muted { color: #777; font-size: 10px; }
  .bottom { display: flex; justify-content: space-between; gap: 30px; margin-top: 12px; } .words { flex: 1; } .summary { width: 260px; border: 1px solid #bfd0c7; background: #f5faf7; }
  .sum { display: flex; justify-content: space-between; padding: 5px 10px; border-bottom: 1px solid #dbe7e1; gap: 14px; } .sum.grand { background: #1f5d4e; color: #fff; font-weight: 800; font-size: 14px; border: none; } .signs { display: flex; gap: 30px; margin-top: 46px; } .sign { flex: 1; border-top: 1px solid #555; text-align: center; padding-top: 4px; font-size: 10.5px; }
  .foot { margin-top: 18px; border-top: 1px solid #cbd8d0; padding-top: 6px; text-align: center; font-size: 9.5px; color: #666; }
</style></head><body><div class="page">
  <div class="head"><div>${shopHeader(settings)}</div><div class="doc-box"><div class="doc-title">PURCHASE VOUCHER</div><div class="doc-no">${esc(purchase.purchase_no)}</div></div></div>
  <div class="parties"><div class="box"><div class="label">Supplier</div><div class="name">${esc(purchase.supplier_name)}</div>${purchase.supplier_phone ? `<div class="line">Phone: ${esc(purchase.supplier_phone)}</div>` : ''}${purchase.supplier_address ? `<div class="line">${esc(purchase.supplier_address)}</div>` : ''}</div>
  <div class="box"><div class="label">Voucher details</div><div class="line"><b>Date:</b> ${esc(prettyDate(purchase.date))}</div><div class="line"><b>Payment:</b> ${esc(purchase.payment_method)}</div><div class="line"><b>Entered by:</b> ${esc(purchase.user_name || '-')}</div></div></div>
  <table><thead><tr><th style="width:34px" class="c">#</th><th>Item description</th><th style="width:50px" class="c">Unit</th><th style="width:70px" class="r">Qty</th><th style="width:100px" class="r">Cost</th><th style="width:110px" class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="bottom"><div class="words"><div class="label">Amount in words</div><div style="border:1px solid #cbd8d0;background:#f8fbf9;padding:7px 9px;margin-top:3px;font-style:italic">${esc(amountInWords(purchase.grand_total))}</div>${purchase.notes ? `<div class="line" style="margin-top:10px"><b>Notes:</b> ${esc(purchase.notes)}</div>` : ''}</div>
  <div class="summary"><div class="sum"><span>Subtotal</span><span>${money(purchase.subtotal, sym)}</span></div>${Number(purchase.discount) > 0 ? `<div class="sum"><span>Discount</span><span>-${money(purchase.discount, sym)}</span></div>` : ''}${Number(purchase.tax) > 0 ? `<div class="sum"><span>Tax</span><span>${money(purchase.tax, sym)}</span></div>` : ''}<div class="sum grand"><span>GRAND TOTAL</span><span>${money(purchase.grand_total, sym)}</span></div><div class="sum"><span>Paid</span><span>${money(purchase.paid, sym)}</span></div><div class="sum"><span>Balance payable</span><span>${money(purchase.balance, sym)}</span></div></div></div>
  <div class="signs"><div class="sign">Received by</div><div class="sign">Checked by</div><div class="sign">For ${esc(settings.shop_name)}</div></div>
  <div class="foot">${esc(settings.shop_name)} • ${esc(settings.shop_city)} • Printed by ShopPOS</div>
</div></body></html>`;
}

export function buildReportHtml({ title, subtitle = '', settings, columns, rows, summary = [], landscape = false, generatedBy = '' }) {
  const th = columns.map((c) => `<th style="text-align:${c.align || 'left'}"${c.width ? ` width="${c.width}"` : ''}>${esc(c.label)}</th>`).join('');
  const tr = rows.map((r) => `<tr>${columns.map((c) => `<td style="text-align:${c.align || 'left'}">${esc(typeof c.value === 'function' ? c.value(r) : r[c.key])}</td>`).join('')}</tr>`).join('');
  const chips = summary.map((s) => `<div class="chip"><div class="chip-label">${esc(s.label)}</div><div class="chip-value">${esc(s.value)}</div></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 0; } * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #1c1c1c; font-size: 10.5px; background: #fff; }
  .page { padding: 11mm 11mm 10mm; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #8a3a12; padding-bottom: 8px; gap: 20px; }
  .shop-name { font-family: Georgia, serif; font-size: 24px; font-weight: 700; color: #8a2a12; letter-spacing: 1px; } .shop-sub { font-size: 10px; color: #555; margin-top: 2px; }
  .r-title { text-align: right; } .r-title h1 { margin: 0; font-size: 20px; letter-spacing: 1px; color: #1b4e5e; } .r-title div { font-size: 10px; color: #555; margin-top: 3px; }
  .chips { display: flex; flex-wrap: wrap; gap: 7px; margin: 11px 0 9px; } .chip { border: 1px solid #d6c6a4; background: #fbf7ed; padding: 5px 10px; min-width: 112px; border-left: 3px solid #1f7f96; }
  .chip-label { font-size: 8.5px; text-transform: uppercase; letter-spacing: .9px; color: #7b5a34; font-weight: 700; } .chip-value { font-size: 13px; font-weight: 800; margin-top: 1px; }
  table { width: 100%; border-collapse: collapse; margin-top: 5px; } th { background: #245e70; color: #fff; padding: 6px 6px; font-size: 9.5px; border: 1px solid #1a4857; letter-spacing: .2px; }
  td { padding: 5px 6px; border: 1px solid #d9d0bc; vertical-align: top; } tr:nth-child(even) td { background: #faf7f0; } tfoot td { font-weight: 700; background: #f1e7d1 !important; border-top: 2px solid #91723f; }
  .foot { margin-top: 14px; border-top: 1px solid #d6c6a4; padding-top: 5px; display: flex; justify-content: space-between; color: #666; font-size: 9px; }
  @media print { body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
</style></head><body><div class="page">
  <div class="head"><div><div class="shop-name">${esc(settings.shop_name)}</div><div class="shop-sub">${esc(settings.shop_tagline || '')} • ${esc(settings.address || '')} • ${esc(settings.phone || '')}</div></div>
  <div class="r-title"><h1>${esc(title)}</h1><div>${esc(subtitle)}</div></div></div>
  ${chips ? `<div class="chips">${chips}</div>` : ''}
  <table><thead><tr>${th}</tr></thead><tbody>${tr || `<tr><td colspan="${columns.length}" style="text-align:center;color:#777;padding:18px">No records in this period.</td></tr>`}</tbody></table>
  <div class="foot"><span>Generated on ${esc(prettyDateTime(new Date().toISOString()))}${generatedBy ? ` by ${esc(generatedBy)}` : ''}</span><span>${esc(settings.shop_name)} • ShopPOS</span></div>
</div></body></html>`;
}

export async function deliverPrint(api, mode, { html, defaultName, title, landscape = false, type = 'a4', paperWidth = 80 }) {
  if (mode === 'pdf') {
    const res = await api.printPdf({ html, defaultName, type, landscape, paperWidth });
    return res;
  }
  return api.printShow({ html, title: title || 'ShopPOS Print' });
}
