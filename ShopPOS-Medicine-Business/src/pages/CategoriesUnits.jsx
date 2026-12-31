import { useCallback, useEffect, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Modal, Field, Tabs, Badge, ErrorNotice, Notice } from '../components/UI.jsx';

export default function CategoriesUnits() {
  const { api, notify, confirm } = useApp();
  const [tab, setTab] = useState('categories');
  const [cats, setCats] = useState([]);
  const [units, setUnits] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [modalError, setModalError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [c, u] = await Promise.all([api.call('listCategories'), api.call('listUnits')]);
      setCats(c); setUnits(u);
    } catch (e) { setError(e.message); }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const openCat = (row = null) => { setModalError(''); setForm({ kind: 'category', id: row?.id || null, name: row?.name || '', description: row?.description || '', active: row ? row.active : true }); };
  const openUnit = (row = null) => { setModalError(''); setForm({ kind: 'unit', id: row?.id || null, name: row?.name || '', abbreviation: row?.abbreviation || '', allow_decimal: row ? row.allow_decimal : false, active: row ? row.active : true }); };
  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setModalError('');
    try {
      if (form.kind === 'category') { await api.call('saveCategory', [form]); notify(`Category "${form.name}" saved.`); }
      else { await api.call('saveUnit', [form]); notify(`Unit "${form.name}" saved.`); }
      setForm(null); await load();
    } catch (err) { setModalError(err.message); }
    finally { setBusy(false); }
  };

  const remove = async (kind, row) => {
    const ok = await confirm({ title: `Delete ${kind}?`, message: `Delete "${row.name}"? Categories and units used by products cannot be deleted.`, confirmLabel: 'Delete', tone: 'danger' });
    if (!ok) return;
    try { await api.call(kind === 'category' ? 'deleteCategory' : 'deleteUnit', [row.id]); notify(`${kind === 'category' ? 'Category' : 'Unit'} deleted.`); await load(); }
    catch (err) { notify(err.message, 'error'); }
  };

  const catCols = [
    { key: 'name', label: 'Category', render: (r) => <b>{r.name}</b> },
    { key: 'description', label: 'Description', render: (r) => r.description || <span className="muted">—</span> },
    { key: 'product_count', label: 'Products', align: 'center', render: (r) => <span className="count-pill">{r.product_count}</span> },
    { key: 'active', label: 'State', render: (r) => <Badge tone={r.active ? 'ok' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
    { key: 'actions', label: 'Actions', width: 160, render: (r) => <div className="row-actions"><Button size="xs" onClick={() => openCat(r)}>Edit</Button><Button size="xs" variant="danger-soft" onClick={() => remove('category', r)}>Delete</Button></div> }
  ];
  const unitCols = [
    { key: 'name', label: 'Unit', render: (r) => <b>{r.name}</b> },
    { key: 'abbreviation', label: 'Short form', render: (r) => <span className="mono">{r.abbreviation}</span> },
    { key: 'allow_decimal', label: 'Decimal quantity', render: (r) => <Badge tone={r.allow_decimal ? 'info' : 'neutral'}>{r.allow_decimal ? 'Allowed (weight / length)' : 'Whole numbers only'}</Badge> },
    { key: 'product_count', label: 'Products', align: 'center', render: (r) => <span className="count-pill">{r.product_count}</span> },
    { key: 'active', label: 'State', render: (r) => <Badge tone={r.active ? 'ok' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
    { key: 'actions', label: 'Actions', width: 160, render: (r) => <div className="row-actions"><Button size="xs" onClick={() => openUnit(r)}>Edit</Button><Button size="xs" variant="danger-soft" onClick={() => remove('unit', r)}>Delete</Button></div> }
  ];

  return (
    <div className="page-pad">
      <PageHead
        title="Categories & Units"
        subtitle="Group products into categories and define how they are measured and sold."
        actions={<Button variant="primary" onClick={() => (tab === 'categories' ? openCat() : openUnit())}>＋ New {tab === 'categories' ? 'Category' : 'Unit'}</Button>}
      />
      <ErrorNotice error={error} onClose={() => setError('')} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'categories', label: `Categories (${cats.length})` }, { value: 'units', label: `Units (${units.length})` }]} />
      <div className="panel">
        {tab === 'categories'
          ? <DataTable columns={catCols} rows={cats} empty="No categories yet." rowClass={(r) => (!r.active ? 'row-inactive' : '')} />
          : <DataTable columns={unitCols} rows={units} empty="No units yet." rowClass={(r) => (!r.active ? 'row-inactive' : '')} />}
      </div>

      {form && (
        <Modal
          title={form.id ? `Edit ${form.kind}` : `New ${form.kind}`} onClose={() => setForm(null)} size="sm"
          footer={<><Button onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" type="submit" form="cat-form" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}
        >
          <form id="cat-form" onSubmit={save} className="form-grid">
            {modalError && <Notice tone="error">{modalError}</Notice>}
            <Field label={form.kind === 'category' ? 'Category name' : 'Unit name'} required><input className="input" value={form.name} onChange={(e) => setField('name', e.target.value)} autoFocus placeholder={form.kind === 'category' ? 'e.g. Frozen Food' : 'e.g. Kilogram'} /></Field>
            {form.kind === 'category' ? (
              <Field label="Description"><textarea className="input textarea" rows={2} value={form.description} onChange={(e) => setField('description', e.target.value)} placeholder="Optional note" /></Field>
            ) : (
              <>
                <Field label="Short form" required hint="Shown on invoices and receipts, e.g. kg, pcs, L."><input className="input" value={form.abbreviation} onChange={(e) => setField('abbreviation', e.target.value)} maxLength={12} /></Field>
                <label className="check-inline"><input type="checkbox" checked={!!form.allow_decimal} onChange={(e) => setField('allow_decimal', e.target.checked)} /> Allow decimal quantities (weight, length, liquids)</label>
              </>
            )}
            <label className="check-inline"><input type="checkbox" checked={!!form.active} onChange={(e) => setField('active', e.target.checked)} /> Active</label>
          </form>
        </Modal>
      )}
    </div>
  );
}
