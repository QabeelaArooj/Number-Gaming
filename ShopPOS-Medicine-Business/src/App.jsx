import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBrowserApi } from './lib/browser-api.js';
import { AppContext, Button, Modal } from './components/UI.jsx';
import { PAGE_TITLES, ROUTE_PERMISSIONS } from './lib/nav.js';
import { prettyDate, todayISO } from './lib/format.js';
import Login from './pages/Login.jsx';
import Hub from './pages/Hub.jsx';
import Dashboard from './pages/Dashboard.jsx';
import POS from './pages/POS.jsx';
import Products from './pages/Products.jsx';
import CategoriesUnits from './pages/CategoriesUnits.jsx';
import Barcodes from './pages/Barcodes.jsx';
import Stock from './pages/Stock.jsx';
import Purchases from './pages/Purchases.jsx';
import PurchaseReturns from './pages/PurchaseReturns.jsx';
import SaleReturns from './pages/SaleReturns.jsx';
import Parties from './pages/Parties.jsx';
import Ledgers from './pages/Ledgers.jsx';
import Invoices from './pages/Invoices.jsx';
import Cash from './pages/Cash.jsx';
import Expenses from './pages/Expenses.jsx';
import Accounts from './pages/Accounts.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Backup from './pages/Backup.jsx';
import Users from './pages/Users.jsx';
import Bookings from './pages/Bookings.jsx';
import ActivityLog from './pages/ActivityLog.jsx';

const PAGES = {
  dashboard: Dashboard,
  pos: POS,
  invoices: Invoices,
  'sale-returns': SaleReturns,
  purchases: Purchases,
  'purchase-returns': PurchaseReturns,
  products: Products,
  categories: CategoriesUnits,
  barcodes: Barcodes,
  stock: Stock,
  customers: (props) => <Parties {...props} type="customer" />,
  suppliers: (props) => <Parties {...props} type="supplier" />,
  'customer-ledger': (props) => <Ledgers {...props} type="customer" />,
  'supplier-ledger': (props) => <Ledgers {...props} type="supplier" />,
  'cash-in': (props) => <Cash {...props} mode="in" />,
  'cash-out': (props) => <Cash {...props} mode="out" />,
  expenses: Expenses,
  accounts: Accounts,
  reports: Reports,
  settings: Settings,
  backup: Backup,
  users: Users,
  bookings: Bookings,
  'activity-log': ActivityLog
};

const TOP_TABS = [
  { key: '', label: 'HOME' },
  { key: 'entry', label: 'ENTRY' },
  { key: 'edit', label: 'EDIT' },
  { key: 'masters', label: 'MASTERS' },
  { key: 'reports', label: 'REPORTS' },
  { key: 'utilities', label: 'UTILITIES' }
];

function TitleBar({ info, publicInfo, settings }) {
  const desktop = !!info?.desktop;
  const shop = settings?.shop_name || publicInfo?.shop_name || 'ShopPOS';
  const city = settings?.shop_city || publicInfo?.shop_city || '';
  return (
    <div className="titlebar" onDoubleClick={() => desktop && window.shopDesktop.windowControl('maximize')}>
      <div className="titlebar-brand">
        <span className="titlebar-mark">SP</span>
        <span className="titlebar-os">ShopPOS</span>
      </div>
      <div className="titlebar-title">{city ? `${city}  |  ${shop}` : `${shop}  |  Shop Management & POS`}</div>
      <div className="titlebar-right">
        {!desktop && <span className="titlebar-preview">BROWSER PREVIEW</span>}
        {desktop && (
          <div className="win-controls">
            <button type="button" aria-label="Minimize" onClick={() => window.shopDesktop.windowControl('minimize')}>—</button>
            <button type="button" aria-label="Maximize" onClick={() => window.shopDesktop.windowControl('maximize')}>□</button>
            <button type="button" aria-label="Close" className="win-close" onClick={() => window.shopDesktop.windowControl('close')}>×</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [api, setApi] = useState(null);
  const [info, setInfo] = useState(null);
  const [publicInfo, setPublicInfo] = useState(null);
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [bootError, setBootError] = useState('');
  const [history, setHistory] = useState([{ name: 'home', params: {} }]);
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const confirmResolve = useRef(null);
  const toastId = useRef(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const a = window.shopDesktop || await createBrowserApi();
        const [i, p, session] = await Promise.all([a.getInfo(), a.call('getPublicInfo'), a.call('session')]);
        if (!alive) return;
        setApi(a);
        setInfo(i);
        setPublicInfo(p);
        if (session) {
          setUser(session);
          setSettings(await a.call('getSettings'));
        }
      } catch (error) {
        if (alive) setBootError(error?.message || 'ShopPOS could not open the local database.');
      }
    })();
    return () => { alive = false; };
  }, []);

  const notify = useCallback((message, tone = 'success') => {
    const id = (toastId.current += 1);
    setToasts((list) => [...list.slice(-3), { id, message: String(message || ''), tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === 'error' ? 6500 : 4200);
  }, []);

  const confirm = useCallback((options = {}) => new Promise((resolve) => {
    confirmResolve.current = resolve;
    setConfirmState({ title: 'Please confirm', message: '', confirmLabel: 'Confirm', cancelLabel: 'Cancel', tone: 'primary', ...options });
  }), []);

  const closeConfirm = (result) => {
    setConfirmState(null);
    if (confirmResolve.current) { confirmResolve.current(result); confirmResolve.current = null; }
  };

  const navigate = useCallback((name, params = {}) => {
    const next = { name, params: params || {} };
    setHistory((h) => {
      const current = h[h.length - 1];
      // Avoid duplicate history entries when the active menu item is clicked again.
      if (current?.name === next.name && JSON.stringify(current?.params || {}) === JSON.stringify(next.params)) return h;
      return [...h, next];
    });
  }, []);

  const back = useCallback(() => {
    setHistory((h) => {
      if (h.length > 1) return h.slice(0, -1);
      // A safe fallback is preferable to a dead Back action if a page was opened
      // directly or the history was reset by login/session restoration.
      return [{ name: 'home', params: {} }];
    });
  }, []);

  useEffect(() => {
    const onBackKey = (event) => {
      if ((event.altKey && event.key === 'ArrowLeft') || event.key === 'BrowserBack') {
        event.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', onBackKey);
    return () => window.removeEventListener('keydown', onBackKey);
  }, [back]);

  const can = useCallback((perm) => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    return Array.isArray(user.permissions) && user.permissions.includes(perm);
  }, [user]);

  const onLogin = useCallback(async (loggedIn) => {
    const freshSettings = await api.call('getSettings');
    setSettings(freshSettings);
    setUser(loggedIn);
    setHistory([{ name: 'home', params: {} }]);
    notify(`Welcome, ${loggedIn.full_name || loggedIn.username}.`, 'success');
  }, [api, notify]);

  const requireLogin = useCallback(() => {
    setUser(null);
    setSettings(null);
    setHistory([{ name: 'home', params: {} }]);
  }, []);

  const onAction = useCallback(async (action) => {
    if (action === 'logout') {
      const ok = await confirm({ title: 'Sign out', message: 'Close the current user session? Unsaved form entries will be lost.', confirmLabel: 'Sign Out', cancelLabel: 'Stay' });
      if (!ok) return;
      await api.call('logout');
      requireLogin();
      notify('You are signed out.', 'info');
    } else if (action === 'exit') {
      const ok = await confirm({ title: 'Close ShopPOS', message: 'Close the application now? All saved data is already stored on this computer.', confirmLabel: 'Close ShopPOS', cancelLabel: 'Cancel', tone: 'danger' });
      if (!ok) return;
      if (info?.desktop) await api.windowControl('close');
      else notify('In the browser preview, close this browser tab to exit. The desktop app closes its window from here.', 'info');
    }
  }, [api, confirm, info, notify, requireLogin]);

  const route = history[history.length - 1];
  const routeName = route.name;
  const routePerm = ROUTE_PERMISSIONS[routeName];
  const permitted = routeName === 'home' || !routePerm || can(routePerm);
  const title = routeName === 'home' ? 'Main Menu' : (PAGE_TITLES[routeName] || routeName);
  const fullHeight = routeName === 'pos';
  const PageComponent = PAGES[routeName];

  const ctx = useMemo(() => ({
    api, info, publicInfo, user, settings, setSettings, can, notify, confirm, navigate, back, onLogin, requireLogin, onAction
  }), [api, info, publicInfo, user, settings, can, notify, confirm, navigate, back, onLogin, requireLogin, onAction]);

  if (bootError) {
    return <div className="boot boot-error"><div><h1>ShopPOS could not start</h1><p>{bootError}</p></div></div>;
  }
  if (!api) {
    return <div className="boot"><div><div className="boot-mark">SP</div><div className="boot-text">Opening your shop…</div><div className="boot-sub">Starting the local SQLite database</div></div></div>;
  }

  const activeTab = routeName === 'home' ? (route.params.tab || '') : '';

  return (
    <AppContext.Provider value={ctx}>
      <div className="app-frame">
        <TitleBar info={info} publicInfo={publicInfo} settings={settings} />
        {!user ? (
          <div className="app-body login-body"><Login /></div>
        ) : (
          <>
            <div className="top-tabs">
              <div className="top-tabs-left">
                {TOP_TABS.map((t) => (
                  <button key={t.key} type="button" className={`top-tab ${activeTab === t.key && routeName === 'home' ? 'active' : ''}`} onClick={() => navigate('home', t.key ? { tab: t.key } : {})}>
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="top-tabs-right">
                <button type="button" className="top-quick" onClick={() => navigate('dashboard')} disabled={!can('dashboard')}>DAY SUMMARY</button>
                <button type="button" className="top-quick top-quick-green" onClick={() => navigate('pos')} disabled={!can('pos')}>＋ NEW SALE</button>
                <span className="top-user">{user.full_name || user.username} <em>{user.role === 'admin' ? 'Admin' : 'User'}</em></span>
              </div>
            </div>
            <div className={`app-body ${fullHeight ? 'app-body-fixed' : ''}`}>
              {routeName === 'home' ? (
                <Hub tab={route.params.tab || null} />
              ) : permitted && PageComponent ? (
                <>
                  <div className="page-bar">
                    <Button variant="back" size="sm" onClick={back}>◀ Back</Button>
                    <div className="page-bar-title">{title}</div>
                    <div className="page-bar-meta">{settings?.shop_name} • {prettyDate(todayISO())}</div>
                  </div>
                  <div className={`page-body ${fullHeight ? 'page-body-fixed' : ''}`}>
                    <PageComponent key={`${routeName}:${JSON.stringify(route.params)}`} params={route.params || {}} />
                  </div>
                </>
              ) : (
                <div className="forbidden">
                  <div className="forbidden-mark">🔒</div>
                  <h1>Access not allowed</h1>
                  <p>Your user account does not have permission to open this screen. Ask an administrator to change your permissions.</p>
                  <Button variant="primary" onClick={() => navigate('home', {})}>Back to Main Menu</Button>
                </div>
              )}
            </div>
            <div className="statusbar">
              <span><i className="dot-online" /> Offline • Local SQLite database</span>
              <span className="statusbar-path">{info?.dbPath || ''}</span>
              <span>User: <b>{user.username}</b> • {prettyDate(todayISO())} • ShopPOS {info?.version || '1.0.0'}</span>
            </div>
          </>
        )}
      </div>

      {toasts.length > 0 && (
        <div className="toast-host" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.tone}`}>
              <span className="toast-mark">{t.tone === 'error' ? '!' : t.tone === 'info' ? 'i' : '✓'}</span>
              <span>{t.message}</span>
              <button type="button" onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))} aria-label="Close">×</button>
            </div>
          ))}
        </div>
      )}

      {confirmState && (
        <div className="modal-overlay confirm-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closeConfirm(false); }}>
          <div className="confirm-box" role="alertdialog" aria-modal="true">
            <div className={`confirm-icon ${confirmState.tone === 'danger' ? 'danger' : ''}`}>{confirmState.tone === 'danger' ? '!' : '?'}</div>
            <div className="confirm-title">{confirmState.title}</div>
            <div className="confirm-msg">{confirmState.message}</div>
            <div className="confirm-actions">
              <Button onClick={() => closeConfirm(false)}>{confirmState.cancelLabel}</Button>
              <Button variant={confirmState.tone === 'danger' ? 'danger' : 'primary'} autoFocus onClick={() => closeConfirm(true)}>{confirmState.confirmLabel}</Button>
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
}
