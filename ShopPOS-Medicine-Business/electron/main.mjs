import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadSqlJs } from '../core/node-runtime.mjs';
import { createShop, ALL_PERMISSIONS, PERMISSION_DEFS, APP_VERSION } from '../core/shop.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let mainWindow = null;
let shop = null;
let session = null;
let dbPath = '';
let SQL = null;
let backupDir = '';

const WRITE_PERMISSIONS = {
  saveUser: 'users',
  saveSettings: 'settings',
  saveCategory: 'categories',
  deleteCategory: 'categories',
  saveUnit: 'categories',
  deleteUnit: 'categories',
  saveProduct: 'products',
  deleteProduct: 'products',
  adjustStock: 'stock',
  saveAccount: 'accounts',
  transfer: 'accounts',
  createSale: 'pos',
  voidInvoice: 'invoices',
  createSaleReturn: 'sale_returns',
  createPurchase: 'purchases',
  createPurchaseReturn: 'purchase_returns',
  createCashEntry: 'cash',
  createExpense: 'expenses',
  deleteExpense: 'expenses',
  saveBooking: 'bookings',
  saveOrder: 'bookings'
};

const USER_OVERRIDDEN = new Set([
  'createSale', 'voidInvoice', 'createSaleReturn', 'createPurchase', 'createPurchaseReturn',
  'adjustStock', 'createCashEntry', 'createExpense', 'deleteExpense', 'transfer', 'saveProduct', 'saveBooking', 'saveOrder'
]);

const PUBLIC_METHODS = new Set(['getPublicInfo', 'login', 'session', 'logout']);

function hasPerm(user, perm) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return Array.isArray(user.permissions) && user.permissions.includes(perm);
}

function writeAtomic(target, bytes) {
  const tmp = `${target}.tmp`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(fd, bytes, 0, bytes.length, 0);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  if (fs.existsSync(target)) {
    try { fs.copyFileSync(target, `${target}.bak`); } catch { /* keep going */ }
  }
  fs.renameSync(tmp, target);
}

function persist() {
  if (!shop) return;
  writeAtomic(dbPath, Buffer.from(shop.exportBytes()));
  shop.markClean();
}

function autoBackup() {
  try {
    if (!fs.existsSync(dbPath)) return;
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const dest = path.join(backupDir, `auto-${stamp}.sqlite`);
    if (!fs.existsSync(dest)) fs.copyFileSync(dbPath, dest);
    const files = fs.readdirSync(backupDir).filter((f) => /^auto-.*\.sqlite$/.test(f)).sort();
    while (files.length > 12) {
      const old = files.shift();
      try { fs.unlinkSync(path.join(backupDir, old)); } catch { /* ignore */ }
    }
  } catch (error) {
    console.error('Auto backup skipped:', error.message);
  }
}

function readDatabaseBytes() {
  if (!fs.existsSync(dbPath)) return null;
  try {
    return new Uint8Array(fs.readFileSync(dbPath));
  } catch (error) {
    const bak = `${dbPath}.bak`;
    if (fs.existsSync(bak)) {
      fs.copyFileSync(bak, dbPath);
      return new Uint8Array(fs.readFileSync(dbPath));
    }
    throw error;
  }
}

async function openDatabase() {
  SQL = await loadSqlJs();
  const bytes = readDatabaseBytes();
  try {
    shop = createShop(SQL, bytes);
  } catch (error) {
    if (bytes) {
      const broken = `${dbPath}.failed-${Date.now()}`;
      fs.copyFileSync(dbPath, broken);
      shop = createShop(SQL, null);
      dialog.showErrorBox('Database was reset', `The database file could not be opened. A copy was saved as:\n${broken}\n\nDetails: ${error.message}`);
    } else {
      throw error;
    }
  }
  persist();
  autoBackup();
}

async function initialise() {
  dbPath = path.join(app.getPath('userData'), 'data', 'shoppos.sqlite');
  backupDir = path.join(app.getPath('userData'), 'backups');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  await openDatabase();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1180, minHeight: 720,
    frame: false, show: false, backgroundColor: '#d8c49a',
    title: `ShopPOS ${APP_VERSION}`,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: false, spellcheck: false
    }
  });
  Menu.setApplicationMenu(null);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('maximize', () => mainWindow.webContents.send('window:maximized', true));
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('window:maximized', false));
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file:') && !url.startsWith('http://localhost')) event.preventDefault();
  });
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) mainWindow.loadURL(devUrl);
  else mainWindow.loadFile(path.join(ROOT, 'dist', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

function checkMethodAccess(method) {
  if (PUBLIC_METHODS.has(method)) return;
  if (!session) throw new Error('Please sign in first.');
  if (method === 'listUsers') {
    if (!hasPerm(session, 'users')) throw new Error('You do not have permission to manage users.');
    return;
  }
  const readPermissions = { listBookings: 'bookings', getBooking: 'bookings', listOrders: 'bookings', listActivity: 'activity_log' };
  const perm = WRITE_PERMISSIONS[method] || readPermissions[method];
  if (perm && !hasPerm(session, perm)) {
    const label = PERMISSION_DEFS.find((p) => p.key === perm)?.label || perm;
    throw new Error(`You do not have permission: ${label}.`);
  }
}

async function callShop(method, args = []) {
  if (!shop) throw new Error('Database is not ready.');
  const allowed = new Set([
    'getPublicInfo', 'login', 'session', 'logout', 'getSettings', 'saveSettings', 'dashboard', 'report',
    'listUsers', 'saveUser', 'listCategories', 'saveCategory', 'deleteCategory', 'listUnits', 'saveUnit', 'deleteUnit',
    'listProducts', 'getProduct', 'generateBarcode', 'saveProduct', 'deleteProduct', 'adjustStock', 'listStockMovements',
    'listParties', 'saveParty', 'deleteParty', 'getLedger', 'listOutstanding',
    'listAccounts', 'saveAccount', 'getAccountLedger', 'transfer', 'createSale', 'getInvoice', 'listInvoices', 'voidInvoice',
    'createSaleReturn', 'getSaleReturn', 'listSaleReturns', 'createPurchase', 'getPurchase', 'listPurchases',
    'createPurchaseReturn', 'getPurchaseReturn', 'listPurchaseReturns', 'createCashEntry', 'getCashEntry', 'listCashBook',
    'createExpense', 'deleteExpense', 'listExpenses', 'expenseCategories',
    'salesReport', 'purchaseReport', 'expenseReport', 'profitLoss', 'stockReport', 'outstandingReport',
    'listBookings', 'saveBooking', 'getBooking', 'listOrders', 'saveOrder', 'listActivity'
  ]);
  if (!allowed.has(method)) throw new Error(`Unknown operation: ${method}`);
  checkMethodAccess(method);
  let callArgs = Array.isArray(args) ? [...args] : [];

  if (method === 'login') {
    const user = shop.login(callArgs[0], callArgs[1]);
    session = user;
    return user;
  }
  if (method === 'session') return session;
  if (method === 'logout') {
    session = null;
    return { ok: true };
  }
  if (method === 'saveParty') {
    const type = callArgs[0];
    checkMethodAccessType(type, 'customers', 'suppliers');
  }
  if (method === 'deleteParty') {
    checkMethodAccessType(callArgs[0], 'customers', 'suppliers');
  }
  if (USER_OVERRIDDEN.has(method)) {
    if (method === 'saveProduct') {
      callArgs[0] = { ...(callArgs[0] || {}), user_id: session.id };
    } else {
      const payload = { ...(callArgs[0] || {}), user_id: session.id };
      callArgs[0] = payload;
    }
  }
  const result = shop[method](...callArgs);
  if (shop.dirty) persist();
  return result;
}

function checkMethodAccessType(type, customerPerm, supplierPerm) {
  if (!session) throw new Error('Please sign in first.');
  const perm = type === 'supplier' ? supplierPerm : customerPerm;
  if (!hasPerm(session, perm)) {
    const label = PERMISSION_DEFS.find((p) => p.key === perm)?.label || perm;
    throw new Error(`You do not have permission: ${label}.`);
  }
}

function registerIpc() {
  ipcMain.handle('shop:call', async (_event, method, args) => {
    try {
      const data = await callShop(String(method), args);
      return { ok: true, data };
    } catch (error) {
      return { ok: false, error: error?.message || String(error) };
    }
  });

  ipcMain.handle('window:control', async (_event, action) => {
    if (!mainWindow) return false;
    if (action === 'minimize') { mainWindow.minimize(); return true; }
    if (action === 'close') { mainWindow.close(); return true; }
    if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize(); else mainWindow.maximize();
      return mainWindow.isMaximized();
    }
    return false;
  });

  ipcMain.handle('app:info', async () => ({
    desktop: true, version: APP_VERSION, dbPath, userData: app.getPath('userData'), backupDir
  }));

  ipcMain.handle('app:open-folder', async (_event, which) => {
    const folder = which === 'backups' ? backupDir : path.dirname(dbPath);
    const error = await shell.openPath(folder);
    return { ok: !error, error };
  });

  ipcMain.handle('backup:export', async () => {
    try {
      if (!session || !hasPerm(session, 'backup')) throw new Error('You do not have permission to make backups.');
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const picked = await dialog.showSaveDialog(mainWindow, {
        title: 'Save ShopPOS backup',
        defaultPath: path.join(app.getPath('documents'), `ShopPOS-backup-${stamp}.sqlite`),
        filters: [{ name: 'ShopPOS SQLite backup', extensions: ['sqlite', 'db'] }]
      });
      if (picked.canceled || !picked.filePath) return { ok: false, canceled: true };
      const bytes = shop.exportBytes();
      writeAtomic(picked.filePath, Buffer.from(bytes));
      return { ok: true, path: picked.filePath, bytes: bytes.length };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('backup:restore', async () => {
    try {
      if (!session || !hasPerm(session, 'backup')) throw new Error('You do not have permission to restore backups.');
      const picked = await dialog.showOpenDialog(mainWindow, {
        title: 'Choose a ShopPOS backup to restore',
        properties: ['openFile'],
        filters: [{ name: 'ShopPOS SQLite backup', extensions: ['sqlite', 'db'] }, { name: 'All files', extensions: ['*'] }]
      });
      if (picked.canceled || !picked.filePaths?.[0]) return { ok: false, canceled: true };
      const source = picked.filePaths[0];
      const bytes = new Uint8Array(fs.readFileSync(source));
      if (bytes.length < 100) throw new Error('The selected file is too small to be a ShopPOS backup.');
      let candidate;
      try {
        candidate = createShop(SQL, bytes);
        const checks = candidate.q("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','products','invoices','ledger_entries','stock_movements')");
        if (checks.length < 5) throw new Error('Required tables are missing.');
        candidate.profitLoss({});
      } catch (error) {
        throw new Error(`This is not a valid ShopPOS backup. ${error.message}`);
      }
      // Safety copy of the current data before replacing it.
      fs.mkdirSync(backupDir, { recursive: true });
      const safety = path.join(backupDir, `before-restore-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}.sqlite`);
      fs.copyFileSync(dbPath, safety);
      writeAtomic(dbPath, Buffer.from(candidate.exportBytes()));
      candidate.close();
      shop = createShop(SQL, new Uint8Array(fs.readFileSync(dbPath)));
      shop.markClean();
      session = null;
      return { ok: true, requireLogin: true, path: source, safety_backup: safety };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('file:save', async (_event, options = {}) => {
    try {
      if (!session) throw new Error('Please sign in first.');
      const picked = await dialog.showSaveDialog(mainWindow, {
        title: options.title || 'Save file',
        defaultPath: path.join(app.getPath('documents'), options.defaultName || 'export.txt'),
        filters: options.filters || [{ name: 'All files', extensions: ['*'] }]
      });
      if (picked.canceled || !picked.filePath) return { ok: false, canceled: true };
      fs.writeFileSync(picked.filePath, options.content ?? '', 'utf8');
      return { ok: true, path: picked.filePath };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('print:show', async (_event, options = {}) => {
    let printWindow = null;
    let tmpFile = '';
    try {
      if (!session) throw new Error('Please sign in first.');
      tmpFile = path.join(os.tmpdir(), `shoppos-print-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
      fs.writeFileSync(tmpFile, options.html || '<html><body></body></html>', 'utf8');
      printWindow = new BrowserWindow({ width: 920, height: 760, show: true, title: options.title || 'ShopPOS Print', autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true } });
      await printWindow.loadFile(tmpFile);
      const result = await new Promise((resolve) => {
        printWindow.webContents.print({ silent: false, printBackground: true, margins: { marginType: 'none' } }, (success, failureReason) => resolve({ success, failureReason }));
      });
      if (!printWindow.isDestroyed()) printWindow.close();
      return { ok: true, printed: !!result.success, failureReason: result.failureReason || '' };
    } catch (error) {
      if (printWindow && !printWindow.isDestroyed()) printWindow.destroy();
      return { ok: false, error: error.message };
    } finally {
      if (tmpFile) { try { fs.unlinkSync(tmpFile); } catch { /* ignore */ } }
    }
  });

  ipcMain.handle('print:pdf', async (_event, options = {}) => {
    let printWindow = null;
    let tmpFile = '';
    try {
      if (!session) throw new Error('Please sign in first.');
      const isReceipt = options.type === 'receipt';
      const baseName = (options.defaultName || 'ShopPOS-print').replace(/[^a-zA-Z0-9_-]/g, '-');
      const picked = await dialog.showSaveDialog(mainWindow, {
        title: 'Save PDF',
        defaultPath: path.join(app.getPath('documents'), `${baseName}.pdf`),
        filters: [{ name: 'PDF document', extensions: ['pdf'] }]
      });
      if (picked.canceled || !picked.filePath) return { ok: false, canceled: true };
      tmpFile = path.join(os.tmpdir(), `shoppos-print-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
      fs.writeFileSync(tmpFile, options.html || '<html><body></body></html>', 'utf8');
      printWindow = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
      await printWindow.loadFile(tmpFile);
      const receiptWidthMm = Math.min(120, Math.max(50, Number(options.paperWidth) || 80));
      const pdf = await printWindow.webContents.printToPDF({
        printBackground: true,
        landscape: isReceipt ? false : !!options.landscape,
        pageSize: isReceipt ? { width: receiptWidthMm / 25.4, height: 11 } : 'A4',
        margins: { marginType: 'none' },
        preferCSSPageSize: false
      });
      fs.writeFileSync(picked.filePath, pdf);
      return { ok: true, path: picked.filePath };
    } catch (error) {
      return { ok: false, error: error.message };
    } finally {
      if (printWindow && !printWindow.isDestroyed()) printWindow.destroy();
      if (tmpFile) { try { fs.unlinkSync(tmpFile); } catch { /* ignore */ } }
    }
  });
}

app.whenReady().then(async () => {
  try {
    await initialise();
    registerIpc();
    createWindow();
  } catch (error) {
    dialog.showErrorBox('ShopPOS could not start', error?.message || String(error));
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (shop) { try { if (shop.dirty) persist(); } catch { /* ignore */ } }
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
