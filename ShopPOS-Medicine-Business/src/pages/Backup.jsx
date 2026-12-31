import { useEffect, useState } from 'react';
import { useApp, PageHead, Button, Notice, ErrorNotice } from '../components/UI.jsx';
import { prettyDateTime } from '../lib/format.js';

export default function Backup() {
  const { api, info, notify, confirm, requireLogin } = useApp();
  const [localInfo, setLocalInfo] = useState(info || {});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => { api.getInfo().then(setLocalInfo).catch(() => {}); }, [api]);

  const makeBackup = async () => {
    setBusy('export'); setError(''); setResult(null);
    try {
      const res = await api.backupExport();
      if (res.ok) { setResult({ kind: 'ok', text: `Backup saved successfully: ${res.path} (${res.bytes ? `${Math.ceil(res.bytes / 1024)} KB` : 'ShopPOS SQLite backup'})` }); notify('Backup saved.'); }
      else if (!res.canceled) setError(res.error || 'Backup failed.');
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  };

  const restore = async () => {
    const ok = await confirm({
      title: 'Restore a backup?', tone: 'danger', confirmLabel: 'Choose Backup File…', cancelLabel: 'Cancel',
      message: 'Restoring replaces ALL current products, sales, purchases, ledgers, users and settings with the backup file. A safety copy of the current database is made first. After restore you must sign in again.'
    });
    if (!ok) return;
    setBusy('restore'); setError(''); setResult(null);
    try {
      const res = await api.backupRestore();
      if (res.ok) {
        notify('Backup restored. Please sign in with an account from the restored database.', 'info');
        requireLogin();
      } else if (!res.canceled) setError(res.error || 'Restore failed.');
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  };

  const openFolder = async (which) => {
    try { const res = await api.openFolder(which); if (res && res.ok === false) notify(res.error || 'Could not open the folder.', 'error'); }
    catch (e) { notify(e.message, 'error'); }
  };

  return (
    <div className="page-pad">
      <PageHead title="Backup & Restore" subtitle="Protect your shop data. Backups are single SQLite files you can copy to a USB drive or another computer." />
      <ErrorNotice error={error} onClose={() => setError('')} />
      {result && <Notice tone="success" onClose={() => setResult(null)}>{result.text}</Notice>}
      <div className="backup-grid">
        <div className="panel backup-card">
          <div className="backup-icon backup-icon-blue">⇩</div>
          <h2>Create a Backup</h2>
          <p>Saves a complete copy of the database: products, stock, sales, purchases, returns, customers, suppliers, ledgers, accounts, expenses, users and settings.</p>
          <ul><li>One file, <b>.sqlite</b>, works fully offline.</li><li>Restore it on the same computer or a new one.</li><li>Keep a copy outside the shop computer.</li></ul>
          <Button variant="primary" onClick={makeBackup} disabled={!!busy}>{busy === 'export' ? 'Preparing backup…' : 'Choose Folder & Save Backup…'}</Button>
        </div>
        <div className="panel backup-card">
          <div className="backup-icon backup-icon-red">⇧</div>
          <h2>Restore from a Backup</h2>
          <p>Replaces the current database with a ShopPOS backup file. ShopPOS first validates the file and makes a safety backup of your current data.</p>
          <ul><li>Use only a backup made by ShopPOS.</li><li>All current data is replaced.</li><li>You must sign in again after restore.</li></ul>
          <Button variant="danger" onClick={restore} disabled={!!busy}>{busy === 'restore' ? 'Restoring…' : 'Choose Backup File & Restore…'}</Button>
        </div>
      </div>

      <div className="backup-detail-grid">
        <div className="panel">
          <div className="panel-head"><div><h2>Where your data lives</h2><span>Permanent local storage on this computer</span></div></div>
          <div className="info-table">
            <div><span>Database file</span><b className="mono">{localInfo.dbPath || '—'}</b></div>
            <div><span>Automatic backups</span><b className="mono">{localInfo.backupDir || (localInfo.desktop ? '—' : 'Browser preview: IndexedDB + downloaded file')}</b></div>
            <div><span>Database engine</span><b>SQLite (embedded, offline)</b></div>
            <div><span>Version</span><b>ShopPOS {localInfo.version || info?.version || '1.0.0'}</b></div>
            <div><span>Last backup</span><b>{result ? prettyDateTime(new Date().toISOString()) : 'Not made in this session'}</b></div>
          </div>
          {localInfo.desktop && <div className="backup-folder-btns"><Button onClick={() => openFolder('data')}>Open Data Folder</Button><Button onClick={() => openFolder('backups')}>Open Automatic Backups Folder</Button></div>}
        </div>
        <div className="panel">
          <div className="panel-head"><div><h2>Safety features</h2><span>Built into ShopPOS</span></div></div>
          <div className="safety-list">
            <div><b>Automatic startup backup</b><span>Each time ShopPOS starts, a copy is placed in the backups folder. The latest 12 automatic backups are kept.</span></div>
            <div><b>Atomic saves</b><span>Every change is written to a temporary file and then renamed. The previous database is kept as a .bak copy.</span></div>
            <div><b>Safety copy before restore</b><span>A “before-restore” copy of your current database is saved before a backup is restored.</span></div>
            <div><b>Backup validation</b><span>A file must contain the ShopPOS tables and pass basic integrity checks before it can replace your data.</span></div>
          </div>
        </div>
      </div>
      <div className="ledger-note">Tip: Make a backup at the end of each week and before restoring data. In the desktop app, backups are saved wherever you choose. In the browser preview, backups download to your Downloads folder and restore opens a file picker.</div>
    </div>
  );
}
