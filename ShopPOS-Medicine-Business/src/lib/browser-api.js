// Browser fallback used by the Vite preview (npm run dev).
// It runs the same SQLite schema and business logic as the desktop app and
// stores the database file bytes in IndexedDB, so the preview is fully usable.
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { createShop, APP_VERSION } from '../../core/shop.mjs';

const DB_NAME = 'shoppos-preview';
const STORE = 'files';
const DB_KEY = 'shoppos.sqlite';
const SESSION_KEY = 'shoppos-preview-session';

function openIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => { resolve(req.result || null); db.close(); };
    req.onerror = () => { reject(req.error); db.close(); };
  });
}

async function idbSet(key, value) {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
}

function stamp() {
  return new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
}

const SESSION_OVERRIDDEN = new Set([
  'createSale', 'voidInvoice', 'createSaleReturn', 'createPurchase', 'createPurchaseReturn',
  'adjustStock', 'createCashEntry', 'createExpense', 'deleteExpense', 'transfer', 'saveProduct', 'saveBooking', 'saveOrder'
]);

export async function createBrowserApi() {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const saved = await idbGet(DB_KEY);
  const initial = saved ? new Uint8Array(saved) : null;
  let shop = createShop(SQL, initial);
  let session = null;

  async function persist() {
    if (!shop.dirty) return;
    await idbSet(DB_KEY, shop.exportBytes());
    shop.markClean();
  }
  await persist();

  try {
    const stored = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (stored?.id) {
      const row = shop.listUsers().find((u) => u.id === stored.id && u.active);
      if (row) session = row;
    }
  } catch { /* ignore */ }

  function setSession(user) {
    session = user;
    if (user) localStorage.setItem(SESSION_KEY, JSON.stringify({ id: user.id }));
    else localStorage.removeItem(SESSION_KEY);
  }

  async function call(method, args = []) {
    if (method === 'login') {
      const user = shop.login(args[0], args[1]);
      setSession(user);
      return user;
    }
    if (method === 'session') return session;
    if (method === 'logout') { setSession(null); return { ok: true }; }
    if (!session && method !== 'getPublicInfo') throw new Error('Please sign in first.');
    let callArgs = Array.isArray(args) ? [...args] : [];
    if (SESSION_OVERRIDDEN.has(method)) callArgs[0] = { ...(callArgs[0] || {}), user_id: session.id };
    const result = shop[method](...callArgs);
    await persist();
    return result;
  }

  async function backupExport() {
    const filename = `ShopPOS-backup-${stamp()}.sqlite`;
    downloadBlob(new Blob([shop.exportBytes()], { type: 'application/octet-stream' }), filename);
    return { ok: true, path: `Downloads/${filename}` };
  }

  async function backupRestore() {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.sqlite,.db,application/octet-stream';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) { resolve({ ok: false, canceled: true }); return; }
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (bytes.length < 100) throw new Error('The selected file is too small to be a ShopPOS backup.');
          const candidate = createShop(SQL, bytes);
          const checks = candidate.q("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','products','invoices','ledger_entries','stock_movements')");
          if (checks.length < 5) throw new Error('Required tables are missing.');
          candidate.profitLoss({});
          await idbSet(DB_KEY, candidate.exportBytes());
          candidate.close();
          shop = createShop(SQL, new Uint8Array(await idbGet(DB_KEY)));
          shop.markClean();
          setSession(null);
          resolve({ ok: true, requireLogin: true, path: file.name, safety_backup: '' });
        } catch (error) {
          resolve({ ok: false, error: `This is not a valid ShopPOS backup. ${error.message}` });
        }
      };
      input.click();
    });
  }

  async function saveFile({ defaultName = 'export.csv', content = '' } = {}) {
    downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), defaultName);
    return { ok: true, path: `Downloads/${defaultName}` };
  }

  async function printDocument({ html = '<html><body></body></html>', defaultName = 'ShopPOS-print' } = {}) {
    return new Promise((resolve) => {
      const frame = document.createElement('iframe');
      frame.style.position = 'fixed';
      frame.style.right = '0';
      frame.style.bottom = '0';
      frame.style.width = '1px';
      frame.style.height = '1px';
      frame.style.border = '0';
      frame.style.opacity = '0';
      document.body.appendChild(frame);
      const doc = frame.contentWindow.document;
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        try {
          frame.contentWindow.focus();
          frame.contentWindow.print();
          resolve({ ok: true, path: `Print dialog (${defaultName})` });
        } catch (error) {
          resolve({ ok: false, error: error.message });
        }
        setTimeout(() => frame.remove(), 30000);
      }, 350);
    });
  }

  return {
    desktop: false,
    call,
    windowControl: async () => false,
    onMaximized: () => () => {},
    getInfo: async () => ({ desktop: false, version: APP_VERSION, dbPath: 'Browser preview storage (IndexedDB)', userData: '', backupDir: '' }),
    openFolder: async () => ({ ok: false, error: 'Only available in the desktop app.' }),
    backupExport,
    backupRestore,
    saveFile,
    printPdf: printDocument,
    printShow: printDocument
  };
}
