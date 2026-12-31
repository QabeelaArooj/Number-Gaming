import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, PageHead, Button, DataTable, Field, Modal, Notice, SearchBox, Toolbar, Badge } from '../components/UI.jsx';
import { money, qty, todayISO } from '../lib/format.js';

const blank = () => ({ id: null, customer_id: '', booking_date: todayISO(), status: 'Pending', notes: '', assigned_to: '', items: [] });

export default function Bookings() {
  const { api, user, notify, can } = useApp();
  const [mode, setMode] = useState('booking');
  const [rows, setRows] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [staff, setStaff] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r,c,p,u] = await Promise.all([
        api.call(mode === 'booking' ? 'listBookings' : 'listOrders', [search]),
        api.call('listParties', ['customer','']),
        api.call('listProducts', [{ include_inactive: false }]),
        (user.role === 'admin' ? api.call('listUsers') : Promise.resolve([]))
      ]);
      setRows(r); setCustomers(c.filter(x=>x.active)); setProducts(p); setStaff(u.filter(x=>x.active)); setError('');
    } catch(e) { setError(e.message); }
  }, [api, mode, search]);
  useEffect(()=>{ const t=setTimeout(load,120); return ()=>clearTimeout(t); },[load]);

  const set = (k,v) => setForm(f=>({...f,[k]:v}));
  const addLine = () => setForm(f=>({...f,items:[...f.items,{product_id:'',product_name:'',qty:'1',rate:'0',discount:'0',batch_number:'',expiry_date:''}]}));
  const updateLine = (idx,k,v) => setForm(f=>({...f,items:f.items.map((it,i)=>i===idx?{...it,[k]:v}:it)}));
  const chooseProduct = (idx,id) => { const p=products.find(x=>String(x.id)===String(id)); setForm(f=>({...f,items:f.items.map((it,i)=>i===idx?{...it,product_id:id,product_name:p?.name||'',rate:String(p?.sale_price||0),batch_number:p?.batch_number||'',expiry_date:p?.expiry_date||''}:it)})); };
  const total = useMemo(()=>form?.items.reduce((n,i)=>n+Math.max(0,(Number(i.qty)||0)*(Number(i.rate)||0)-(Number(i.discount)||0)),0)||0,[form]);
  const openNew = () => { setForm(blank()); setError(''); };
  const save = async e => { e.preventDefault(); if(busy)return; setBusy(true); setError(''); try {
    const payload={...form,order_date:form.booking_date,customer_id:Number(form.customer_id),user_id:user.id,received_by:user.id,items:form.items.map(i=>({...i,product_id:i.product_id?Number(i.product_id):null,qty:Number(i.qty),rate:Number(i.rate),discount:Number(i.discount)}))};
    await api.call(mode==='booking'?'saveBooking':'saveOrder',[payload]); setForm(null); await load(); notify(`${mode==='booking'?'Booking':'Order'} saved successfully.`);
  } catch(e2){setError(e2.message);} finally{setBusy(false);} };

  const columns = mode==='booking' ? [
    {key:'booking_no',label:'Booking No.'},{key:'booking_date',label:'Date'},
    {key:'customer_name',label:'Customer',render:r=><div><b>{r.customer_name}</b><div className="muted">Town: {r.customer_town||'—'}</div></div>},
    {key:'received_by_name',label:'Booking Taken By',render:r=>r.received_by_name||r.created_by_name||'—'},
    {key:'assigned_to_name',label:'Assigned To',render:r=>r.assigned_to_name||'—'},
    {key:'total',label:'Total',align:'right',render:r=>money(r.total)},
    {key:'status',label:'Status',render:r=><Badge tone={r.status==='Delivered'?'ok':r.status==='Cancelled'?'danger':'warn'}>{r.status}</Badge>}
  ] : [
    {key:'order_no',label:'Order No.'},{key:'order_date',label:'Date'},
    {key:'customer_name',label:'Customer',render:r=><div><b>{r.customer_name}</b><div className="muted">Town: {r.customer_town||'—'}</div></div>},
    {key:'received_by_name',label:'Order Received By',render:r=>r.received_by_name||r.created_by_name||'—'},
    {key:'assigned_to_name',label:'Assigned To',render:r=>r.assigned_to_name||'—'},
    {key:'approved_by_name',label:'Approved By',render:r=>r.approved_by_name||'—'},
    {key:'total',label:'Total',align:'right',render:r=>money(r.total)},
    {key:'status',label:'Status',render:r=><Badge tone={r.status==='Delivered'?'ok':r.status==='Cancelled'?'danger':'warn'}>{r.status}</Badge>}
  ];

  return <div className="page-pad">
    <PageHead title="Medicine Bookings & Orders" subtitle="Track customer town, who received each booking/order, assignment and status." actions={<Button variant="primary" onClick={openNew}>＋ New {mode==='booking'?'Booking':'Order'}</Button>}/>
    <div className="toolbar" style={{gap:8,marginBottom:12}}>
      <Button variant={mode==='booking'?'primary':'default'} onClick={()=>setMode('booking')}>Bookings</Button>
      <Button variant={mode==='order'?'primary':'default'} onClick={()=>setMode('order')}>Orders</Button>
      <SearchBox value={search} onChange={setSearch} placeholder="Search number, customer or town…"/>
    </div>
    {error && !form && <Notice tone="error">{error}</Notice>}
    <div className="panel"><DataTable columns={columns} rows={rows} empty={`No ${mode} records found.`}/></div>
    {form && <Modal title={`New ${mode==='booking'?'Medicine Booking':'Medicine Order'}`} subtitle="The logged-in employee is recorded automatically as the person receiving/creating this record." onClose={()=>setForm(null)} size="xl" footer={<><Button onClick={()=>setForm(null)}>Cancel</Button><Button variant="primary" form="booking-form" type="submit" disabled={busy}>{busy?'Saving…':'Save'}</Button></>}>
      <form id="booking-form" onSubmit={save} className="form-grid">
        {error && <Notice tone="error">{error}</Notice>}
        <div className="form-grid-2">
          <Field label="Customer" required><select className="input" value={form.customer_id} onChange={e=>set('customer_id',e.target.value)} required><option value="">Select customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name} {c.town?`— ${c.town}`:''}</option>)}</select></Field>
          <Field label={mode==='booking'?'Booking Date':'Order Date'}><input className="input" type="date" value={form.booking_date} onChange={e=>set('booking_date',e.target.value)}/></Field>
        </div>
        <div className="form-grid-2">
          <Field label="Assigned To"><select className="input" value={form.assigned_to} onChange={e=>set('assigned_to',e.target.value)}><option value="">Not assigned</option>{staff.map(s=><option key={s.id} value={s.id}>{s.full_name} ({s.username})</option>)}</select></Field>
          <Field label="Status"><select className="input" value={form.status} onChange={e=>set('status',e.target.value)}>{(mode==='booking'?['Pending','Confirmed','Processing','Packed','Dispatched','Delivered','Cancelled']:['Pending','Approved','Processing','Dispatched','Delivered','Cancelled']).map(x=><option key={x}>{x}</option>)}</select></Field>
        </div>
        <div className="row-between"><b>Medicine Items</b><Button size="sm" onClick={addLine}>＋ Add Medicine</Button></div>
        {form.items.map((it,idx)=><div className="panel" key={idx} style={{padding:10,display:'grid',gridTemplateColumns:'2fr 0.7fr 0.8fr 0.8fr auto',gap:8,alignItems:'end'}}>
          <Field label="Medicine"><select className="input" value={it.product_id} onChange={e=>chooseProduct(idx,e.target.value)} required><option value="">Select medicine</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}</select></Field>
          <Field label="Qty"><input className="input" type="number" min="0.001" step="0.001" value={it.qty} onChange={e=>updateLine(idx,'qty',e.target.value)} required/></Field>
          <Field label="Rate"><input className="input" type="number" min="0" step="0.01" value={it.rate} onChange={e=>updateLine(idx,'rate',e.target.value)} required/></Field>
          <Field label="Discount"><input className="input" type="number" min="0" step="0.01" value={it.discount} onChange={e=>updateLine(idx,'discount',e.target.value)}/></Field>
          <Button size="sm" variant="danger-soft" onClick={()=>setForm(f=>({...f,items:f.items.filter((_,i)=>i!==idx)}))}>Remove</Button>
          <div className="muted" style={{gridColumn:'1/-1'}}>Batch: {it.batch_number||'—'} • Expiry: {it.expiry_date||'—'} • Amount: <b>{money(Math.max(0,(Number(it.qty)||0)*(Number(it.rate)||0)-(Number(it.discount)||0)))}</b></div>
        </div>)}
        <Field label="Notes"><textarea className="input textarea" rows={2} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field>
        <div style={{textAlign:'right',fontWeight:700,fontSize:18}}>Total: {money(total)}</div>
        <div className="muted">Created / received by: {user.full_name||user.username}. Booking and order history records the responsible employee.</div>
      </form>
    </Modal>}
  </div>;
}
