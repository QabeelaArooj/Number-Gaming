import { useCallback, useEffect, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Modal, Field, SearchBox, Toolbar, Tabs, Badge, ErrorNotice, Notice } from '../components/UI.jsx';
import { money, qty, prettyDate, prettyDateTime, todayISO } from '../lib/format.js';
import { buildInvoiceHtml, buildReceiptHtml, deliverPrint } from '../lib/print.js';
import { exportCsv } from '../lib/files.js';

const COPY_TYPES = ['Original for Recipient', 'Duplicate for Supplier', 'Office Copy'];

export default function Invoices() {
  const { api, settings, can, notify, confirm, navigate } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);
  const [copyType, setCopyType] = useState(COPY_TYPES[0]);
  const [busy, setBusy] = useState('');
  const [voidBox, setVoidBox] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setRows(await api.call('listInvoices', [{ search, status, from, to }])); }
    catch (e) { setError(e.message); }
  }, [api, search, status, from, to]);
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [load]);

  const openDetail = async (row) => {
    try { setDetail(await api.call('getInvoice', [row.id])); setCopyType(COPY_TYPES[0]); }
    catch (e) { notify(e.message, 'error'); }
  };

  const print = async (inv, mode, kind, copy = copyType) => {
    try {
      setBusy(`${mode}-${kind}`);
      const html = kind === 'receipt' ? buildReceiptHtml(inv, settings) : buildInvoiceHtml(inv, settings, copy);
      const res = await deliverPrint(api, mode, { html, defaultName: `${kind === 'receipt' ? 'receipt' : 'invoice'}-${inv.invoice_no}`, title: kind === 'receipt' ? 'Print Receipt' : 'Print A4 Invoice', type: kind === 'receipt' ? 'receipt' : 'a4', paperWidth: settings?.thermal_width || 80 });
      if (res?.ok) notify(mode === 'pdf' ? `PDF saved: ${res.path}` : res.printed === false && res.failureReason ? `Print not completed: ${res.failureReason}` : `${kind === 'receipt' ? 'Receipt' : 'A4 invoice'} sent to the printer.`);
      else if (!res?.canceled) notify(res?.error || 'Printing did not complete.', 'error');
    } catch (e) { notify(e.message, 'error'); }
    finally { setBusy(''); }
  };

  const startVoid = (inv) => {
    if (Number(inv.returned_total) > 0) { notify('This invoice has sale returns. It cannot be voided.', 'error'); return; }
    setVoidReason(''); setVoidError(''); setVoidBox(inv);
  };

  const doVoid = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy('void'); setVoidError('');
    try {
      const updated = await api.call('voidInvoice', [voidBox.id, { reason: voidReason }]);
      setVoidBox(null); notify(`Invoice ${updated.invoice_no} voided. Stock, customer ledger and account were reversed.`);
      if (detail?.id === updated.id) setDetail(updated);
      await load();
    } catch (err) { setVoidError(err.message); }
    finally { setBusy(''); }
  };

  const onExport = async () => {
    try {
      const res = await exportCsv(api, `invoices-${todayISO()}`, [
        { label: 'Invoice no', key: 'invoice_no' }, { label: 'Date', key: 'date' }, { label: 'Customer', key: 'customer_name' }, { label: 'Items', key: 'item_count' },
        { label: 'Subtotal', key: 'subtotal' }, { label: 'Discount', key: 'discount' }, { label: 'Tax', key: 'tax' }, { label: 'Grand total', key: 'grand_total' },
        { label: 'Paid', key: 'paid' }, { label: 'Balance', key: 'balance' }, { label: 'Payment method', key: 'payment_method' }, { label: 'Status', key: 'status' }
      ], rows);
      if (res.ok) notify(`CSV saved: ${res.path}`);
    } catch (err) { notify(err.message, 'error'); }
  };

  const cols = [
    { key: 'invoice_no', label: 'Invoice no.', render: (r) => <div><b>{r.invoice_no}</b>{Number(r.returned_total) > 0 && <div className="muted text-amber">Returned {money(r.returned_total, sym)}</div>}</div> },
    { key: 'date', label: 'Date', render: (r) => prettyDate(r.date) },
    { key: 'customer_name', label: 'Customer', render: (r) => <div><b>{r.customer_name}</b>{r.customer_phone && <div className="muted">{r.customer_phone}</div>}</div> },
    { key: 'item_count', label: 'Items', align: 'center' },
    { key: 'grand_total', label: 'Total', align: 'right', render: (r) => <b>{money(r.grand_total, sym)}</b> },
    { key: 'paid', label: 'Paid', align: 'right', render: (r) => money(r.paid, sym) },
    { key: 'balance', label: 'Balance', align: 'right', render: (r) => <span className={Number(r.balance) > 0 ? 'text-red' : ''}>{money(r.balance, sym)}</span> },
    { key: 'status', label: 'Status', width: 88, render: (r) => <Badge tone={r.status === 'void' ? 'danger' : 'ok'}>{r.status === 'void' ? 'VOID' : 'COMPLETED'}</Badge> },
    { key: 'actions', label: 'Actions', width: 270, render: (r) => (
      <div className="row-actions" onClick={(e) => e.stopPropagation()}>
        <Button size="xs" onClick={() => openDetail(r)}>View</Button>
        <Button size="xs" onClick={() => print(r, 'print', 'receipt')}>Receipt</Button>
        <Button size="xs" onClick={() => print(r, 'print', 'a4')}>A4</Button>
        {r.status === 'completed' && can('sale_returns') && <Button size="xs" onClick={() => navigate('sale-returns', { invoiceId: r.id })}>Return</Button>}
        {r.status === 'completed' && can('invoices') && <Button size="xs" variant="danger-soft" onClick={() => startVoid(r)}>Void</Button>}
      </div>
    ) }
  ];

  return (
    <div className="page-pad">
      <PageHead
        title="Invoice Management"
        subtitle="Find any sale invoice, reprint receipts and A4 copies, handle sale returns or void a bill safely."
        actions={<><Button onClick={onExport}>⇩ Export CSV</Button>{can('pos') && <Button variant="primary" onClick={() => navigate('pos')}>＋ New Sale</Button>}</>}
      />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <Tabs value={status} onChange={setStatus} tabs={[{ value: 'all', label: 'All invoices' }, { value: 'completed', label: 'Completed' }, { value: 'void', label: 'Void' }]} />
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search invoice no., customer name or phone…" />
        <label className="inline-date">From <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="inline-date">To <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {(from || to) && <Button size="sm" onClick={() => { setFrom(''); setTo(''); }}>Clear dates</Button>}
        <div className="toolbar-spacer" /><div className="toolbar-sum"><span><b>{rows.length}</b> invoices</span><span>Total: <b>{money(rows.reduce((s, r) => s + (r.status === 'completed' ? Number(r.grand_total) : 0), 0), sym)}</b></span></div>
      </Toolbar>
      <div className="panel"><DataTable columns={cols} rows={rows} empty="No invoices found for these filters." onRowClick={openDetail} rowClass={(r) => (r.status === 'void' ? 'row-void' : '')} /></div>

      {detail && (
        <Modal
          title={`Invoice ${detail.invoice_no}`} subtitle={`${detail.customer_name} • ${prettyDate(detail.date)} • ${detail.payment_method}`} onClose={() => setDetail(null)} size="lg"
          footer={<><Button onClick={() => setDetail(null)}>Close</Button><select className="input copy-select" value={copyType} onChange={(e) => setCopyType(e.target.value)} aria-label="A4 copy type">{COPY_TYPES.map((c) => <option key={c}>{c}</option>)}</select><Button onClick={() => print(detail, 'pdf', 'a4')} disabled={!!busy}>⇩ PDF</Button><Button onClick={() => print(detail, 'print', 'receipt')} disabled={!!busy}>🖨 Receipt</Button><Button variant="primary" onClick={() => print(detail, 'print', 'a4')} disabled={!!busy}>🖨 Print A4</Button></>}
        >
          {detail.status === 'void' && <Notice tone="error">VOID invoice — {detail.void_reason}. Voided on {prettyDateTime(detail.voided_at)}. Stock, customer ledger and account entries were reversed.</Notice>}
          <div className="detail-top">
            <div><span>Customer</span><b>{detail.customer_name}</b></div>
            <div><span>Cashier</span><b>{detail.user_name || '—'}</b></div>
            <div><span>Grand total</span><b>{money(detail.grand_total, sym)}</b></div>
            <div><span>Paid / balance</span><b>{money(detail.paid, sym)} / {money(detail.balance, sym)}</b></div>
            {Number(detail.returned_total) > 0 && <div><span>Sale returns</span><b className="text-amber">{money(detail.returned_total, sym)}</b></div>}
          </div>
          <div className="table-wrap">
            <table className="grid">
              <thead><tr><th>#</th><th>Product</th><th>Unit</th><th style={{ textAlign: 'right' }}>Qty</th><th style={{ textAlign: 'right' }}>Returned</th><th style={{ textAlign: 'right' }}>Price</th><th style={{ textAlign: 'right' }}>Disc.</th><th style={{ textAlign: 'right' }}>Line total</th></tr></thead>
              <tbody>{detail.items.map((it, i) => <tr key={it.id}><td>{i + 1}</td><td><b>{it.name}</b><div className="muted">{it.code}</div></td><td>{it.unit}</td><td className="num">{qty(it.qty)}</td><td className="num">{Number(it.returned_qty) > 0 ? <span className="text-amber">{qty(it.returned_qty)}</span> : '—'}</td><td className="num">{money(it.price, sym)}</td><td className="num">{money(it.discount, sym)}</td><td className="num"><b>{money(it.line_total, sym)}</b></td></tr>)}</tbody>
            </table>
          </div>
          <div className="invoice-summary-strip">
            <span>Subtotal <b>{money(detail.subtotal, sym)}</b></span>
            {Number(detail.discount) > 0 && <span>Discount <b>-{money(detail.discount, sym)}</b></span>}
            {Number(detail.tax) > 0 && <span>Tax <b>{money(detail.tax, sym)}</b></span>}
            <span>Grand total <b>{money(detail.grand_total, sym)}</b></span>
            {detail.notes && <span>Notes <b>{detail.notes}</b></span>}
          </div>
          {detail.status === 'completed' && Number(detail.returned_total) === 0 && can('invoices') && <div className="detail-danger-zone"><div><b>Void this invoice</b><span>Reverses stock, customer ledger and the received payment. The invoice number stays on record as VOID.</span></div><Button variant="danger-soft" onClick={() => startVoid(detail)}>Void Invoice…</Button></div>}
        </Modal>
      )}

      {voidBox && (
        <Modal title={`Void invoice ${voidBox.invoice_no}`} subtitle="This action cannot be undone. Create a new sale if you billed by mistake." onClose={() => setVoidBox(null)} size="sm"
          footer={<><Button onClick={() => setVoidBox(null)}>Cancel</Button><Button variant="danger" type="submit" form="void-form" disabled={busy === 'void'}>{busy === 'void' ? 'Voiding…' : 'Void Invoice'}</Button></>}>
          <form id="void-form" onSubmit={doVoid} className="form-grid">
            {voidError && <Notice tone="error">{voidError}</Notice>}
            <Notice tone="warn">The following will be reversed: {voidBox.items?.length ? '' : `${voidBox.item_count} item line(s) stock, `}customer ledger debit of {money(voidBox.grand_total, sym)}, received payment of {money(voidBox.paid, sym)}, and the customer balance change.</Notice>
            <Field label="Reason for void" required><textarea className="input textarea" rows={2} value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="e.g. Wrong customer selected, duplicate bill, customer cancelled" autoFocus /></Field>
          </form>
        </Modal>
      )}
    </div>
  );
}
