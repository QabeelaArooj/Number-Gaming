import { useEffect, useState } from 'react';
import { useApp, PageHead, DataTable, Badge, Notice } from '../components/UI.jsx';

export default function ActivityLog() {
  const { api } = useApp(); const [rows,setRows]=useState([]); const [error,setError]=useState('');
  useEffect(()=>{ api.call('listActivity',[500]).then(setRows).catch(e=>setError(e.message)); },[api]);
  const columns=[
    {key:'created_at',label:'Date / Time'},
    {key:'employee_name',label:'Employee',render:r=><b>{r.employee_name}</b>},
    {key:'module',label:'Module'},
    {key:'action',label:'Action',render:r=><Badge tone={r.action==='Created'?'ok':r.action==='Deleted'?'danger':'neutral'}>{r.action}</Badge>},
    {key:'record_id',label:'Record ID'},
    {key:'description',label:'Details'}
  ];
  return <div className="page-pad"><PageHead title="Employee Activity Log" subtitle="Read-only history of booking and order creation and updates."/><>{error&&<Notice tone="error">{error}</Notice>}<div className="panel"><DataTable columns={columns} rows={rows} empty="No activity has been recorded yet."/></div></></div>;
}
