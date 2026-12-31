import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { useApp, PageHead, Button, DataTable, SearchBox, Toolbar, Field, ErrorNotice, Empty, Notice } from '../components/UI.jsx';
import { money, todayISO } from '../lib/format.js';
import { esc, deliverPrint } from '../lib/print.js';

function makeBarcodeSvg(value, { height = 38, width = 1.35, fontSize = 12 } = {}) {
  try {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    JsBarcode(svg, value, { format: 'CODE128', width, height, displayValue: true, fontSize, textMargin: 1, margin: 2, background: '#ffffff', lineColor: '#000000' });
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.width = '100%';
    svg.style.height = 'auto';
    return svg.outerHTML;
  } catch {
    return '<div style="font-size:11px;padding:10px;text-align:center">Barcode unavailable</div>';
  }
}

function buildLabelsHtml(product, settings, copies, size, svgMarkup) {
  const sym = settings.currency_symbol || 'Rs.';
  const dims = size === 'large' ? { w: 62, h: 34, name: '10px', price: '12px', barcodeH: 44 } : { w: 44, h: 26, name: '8.6px', price: '10.5px', barcodeH: 34 };
  const labels = Array.from({ length: copies }, () => `
    <div class="label">
      <div class="l-name">${esc(product.name)}</div>
      <div class="l-code">${esc(product.code)}</div>
      <div class="l-bar">${svgMarkup}</div>
      <div class="l-price">${esc(money(product.sale_price, sym))}</div>
    </div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Barcode Labels - ${esc(product.name)}</title>
<style>
  @page { size: A4 portrait; margin: 0; } * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, sans-serif; color: #000; background: #fff; }
  .sheet { padding: 9mm 8mm; display: flex; flex-wrap: wrap; gap: 2.2mm; align-content: flex-start; }
  .label { width: ${dims.w}mm; height: ${dims.h}mm; border: 1px dashed #b5b5b5; padding: 1.2mm 1.5mm .8mm; display: flex; flex-direction: column; align-items: center; justify-content: space-between; overflow: hidden; page-break-inside: avoid; }
  .l-name { font-size: ${dims.name}; font-weight: 700; line-height: 1.1; text-align: center; max-height: 2.2em; overflow: hidden; width: 100%; }
  .l-code { font-size: 7px; color: #333; letter-spacing: .4px; line-height: 1; }
  .l-bar { width: 100%; flex: 1; display: flex; align-items: center; overflow: hidden; }
  .l-bar svg { width: 100%; height: ${dims.barcodeH}px !important; }
  .l-price { font-size: ${dims.price}; font-weight: 800; line-height: 1.05; }
  @media print { body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } .label { border-color: #d5d5d5; } }
</style></head><body><div class="sheet">${labels}</div></body></html>`;
}

export default function Barcodes() {
  const { api, settings, notify } = useApp();
  const sym = settings?.currency_symbol || 'Rs.';
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [copies, setCopies] = useState(12);
  const [size, setSize] = useState('small');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const previewRef = useRef(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const list = await api.call('listProducts', [{ search, include_inactive: true }]);
      setProducts(list);
      setSelectedId((id) => id || list.find((p) => p.active)?.id || list[0]?.id || null);
    } catch (e) { setError(e.message); }
  }, [api, search]);
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [load]);

  const selected = useMemo(() => products.find((p) => p.id === selectedId) || null, [products, selectedId]);
  const previewSvg = useMemo(() => (selected?.barcode ? makeBarcodeSvg(selected.barcode, { height: 46, width: 1.6, fontSize: 13 }) : ''), [selected?.barcode]);

  const doPrint = async (product, count, mode, labelSize = size) => {
    if (!product) return;
    if (!product.barcode) { notify('This product has no barcode. Edit the product and generate one first.', 'error'); return; }
    setBusy(mode);
    try {
      const svg = makeBarcodeSvg(product.barcode, labelSize === 'large' ? { height: 40, width: 1.6, fontSize: 12 } : { height: 34, width: 1.35, fontSize: 11 });
      const html = buildLabelsHtml(product, settings, count, labelSize, svg);
      const res = await deliverPrint(api, mode, { html, defaultName: `barcode-labels-${product.code}`, title: 'Print Barcode Labels', type: 'a4' });
      if (res?.ok) notify(mode === 'pdf' ? `PDF saved: ${res.path}` : res.printed === false && res.failureReason ? `Print not completed: ${res.failureReason}` : 'Labels sent to the printer.');
      else if (!res?.canceled) notify(res?.error || 'Printing did not complete.', 'error');
    } catch (e) { notify(e.message, 'error'); }
    finally { setBusy(''); }
  };

  const columns = [
    { key: 'code', label: 'Code', width: 95, render: (p) => <span className="mono">{p.code}</span> },
    { key: 'name', label: 'Product', render: (p) => <div><b>{p.name}</b><div className="muted">{p.category_name}</div></div> },
    { key: 'barcode', label: 'Barcode', render: (p) => <span className="mono">{p.barcode || <em className="text-red">Missing</em>}</span> },
    { key: 'sale_price', label: 'Retail price', align: 'right', render: (p) => money(p.sale_price, sym) },
    { key: 'actions', label: 'Label', width: 90, render: (p) => <Button size="xs" onClick={() => { setSelectedId(p.id); setTimeout(() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50); }}>Select</Button> }
  ];

  return (
    <div className="page-pad">
      <PageHead title="Barcode Management" subtitle="Preview Code 128 barcode labels and print them on A4 sticker sheets." />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <div className="barcode-layout">
        <div className="barcode-left">
          <Toolbar><SearchBox value={search} onChange={setSearch} placeholder="Find a product to label…" /><div className="toolbar-spacer" /><span className="toolbar-sum"><b>{products.length}</b> products</span></Toolbar>
          <div className="panel">
            <DataTable columns={columns} rows={products} empty="No products found." onRowClick={(p) => setSelectedId(p.id)} rowClass={(p) => (p.id === selectedId ? 'row-selected' : '')} />
          </div>
        </div>
        <div className="barcode-right" ref={previewRef}>
          <div className="panel label-studio">
            <div className="panel-head"><div><h2>Label Studio</h2><span>Select a product, then preview and print.</span></div></div>
            {!selected ? <Empty title="No product selected">Choose a product from the list to see its label.</Empty> : (
              <>
                <div className="label-preview-wrap">
                  <div className={`label-preview label-${size}`}>
                    <div className="lp-name">{selected.name}</div>
                    <div className="lp-code">{selected.code}</div>
                    <div className="lp-barcode" dangerouslySetInnerHTML={{ __html: previewSvg || '<span class="muted">No barcode</span>' }} />
                    <div className="lp-price">{money(selected.sale_price, sym)}</div>
                  </div>
                </div>
                <div className="label-info"><b>{selected.name}</b><span>Code {selected.code} • Barcode {selected.barcode || 'missing'}</span></div>
                <div className="form-grid-2">
                  <Field label="Label size"><select className="input" value={size} onChange={(e) => setSize(e.target.value)}><option value="small">Small — 44 × 26 mm</option><option value="large">Large — 62 × 34 mm</option></select></Field>
                  <Field label="Number of copies"><input className="input" type="number" min="1" max="120" value={copies} onChange={(e) => setCopies(Math.max(1, Math.min(120, Number(e.target.value) || 1)))} /></Field>
                </div>
                <div className="label-actions">
                  <Button variant="primary" onClick={() => doPrint(selected, copies, 'print')} disabled={!!busy}>{busy === 'print' ? 'Opening printer…' : `🖨 Print ${copies} Label${copies === 1 ? '' : 's'}`}</Button>
                  <Button onClick={() => doPrint(selected, copies, 'pdf')} disabled={!!busy}>{busy === 'pdf' ? 'Making PDF…' : '⇩ Save A4 Sheet as PDF'}</Button>
                </div>
                <div className="label-tip">Labels print on A4 with light cutting guides. Use sticker paper or plain paper and cut along the dashed lines. Printed when: {todayISO()}.</div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
