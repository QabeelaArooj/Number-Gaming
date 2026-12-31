import { useEffect } from 'react';
import { HUBS } from '../lib/nav.js';
import { useApp } from '../components/UI.jsx';

// Keys 1-4 and X follow the reference video order. MASTERS is an added menu on key M.
const HOME_BUTTONS = [
  { num: '1', label: 'ENTRY', tab: 'entry', hint: 'Sale, purchase, cash' },
  { num: '2', label: 'EDIT', tab: 'edit', hint: 'Changes and records' },
  { num: '3', label: 'UTILITIES', tab: 'utilities', hint: 'Setup, users, backup' },
  { num: '4', label: 'REPORTS', tab: 'reports', hint: 'Sales, profit, stock' },
  { num: 'M', label: 'MASTERS', tab: 'masters', hint: 'Products and parties' },
  { num: 'X', label: 'EXIT', action: 'exit', hint: 'Close the shop software' }
];

export default function Hub({ tab }) {
  const { user, settings, publicInfo, can, navigate, onAction } = useApp();
  const hub = tab ? HUBS[tab] : null;

  useEffect(() => {
    if (hub) return undefined;
    const onKey = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const hit = HOME_BUTTONS.find((b) => b.num.toLowerCase() === e.key.toLowerCase());
      if (hit) {
        e.preventDefault();
        if (hit.tab) navigate('home', { tab: hit.tab });
        else onAction('exit');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hub, navigate, onAction]);

  if (!hub) {
    return (
      <div className="hub-home">
        <div className="hub-panel">
          <div className="hub-menu-box">
            <div className="hub-box-title">MAIN MENU</div>
            {HOME_BUTTONS.map((b) => (
              <button key={b.num} type="button" className={`hub-main-btn ${b.action ? 'hub-exit' : ''}`} onClick={() => (b.tab ? navigate('home', { tab: b.tab }) : onAction(b.action))}>
                <span className="hub-num">{b.num}</span>
                <span className="hub-main-text"><b>{b.label}</b><small>{b.hint}</small></span>
                <span className="hub-arrow">›</span>
              </button>
            ))}
            <div className="hub-key-hint">Tip: press 1–4 or M on this screen. Press X to exit.</div>
          </div>
          <div className="hub-splash">
            <div className="hub-bismillah" lang="ar" dir="rtl">
              <div className="bismillah-main">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْم</div>
              <div className="bismillah-orn">۞</div>
            </div>
            <div className="hub-shop-pill">
              <div className="hub-shop-name">{settings?.shop_name || publicInfo?.shop_name}</div>
              <div className="hub-shop-city">{settings?.shop_city || publicInfo?.shop_city}</div>
              <div className="hub-shop-tag">{settings?.shop_tagline || 'General Store & Wholesale'}</div>
            </div>
            <div className="hub-credit-row">
              <div className="hub-dev-badge"><span>Developed</span><span>by</span></div>
              <div className="hub-dev-name">{settings?.developer || publicInfo?.developer || 'SoftTech Services'}</div>
            </div>
            <div className="hub-version">Offline Shop Management &amp; POS • Version {publicInfo?.version || '1.0.0'}</div>
          </div>
        </div>
        <div className="hub-welcome">Welcome, <b>{user?.full_name || user?.username}</b>. Choose a menu to start your counter work.</div>
      </div>
    );
  }

  return (
    <div className="hub-page">
      <div className="hub-page-head">
        <div>
          <div className="hub-page-kicker">AL-SAEED STYLE SHOP COUNTER MENU</div>
          <h1>{hub.label}</h1>
          <p>{hub.sub}</p>
        </div>
        <div className="hub-mini-brand">
          <div className="hub-mini-ar" lang="ar" dir="rtl">بِسْمِ اللّٰهِ</div>
          <div><b>{settings?.shop_name}</b><span>{settings?.shop_city}</span></div>
        </div>
      </div>
      <div className="hub-groups">
        {hub.groups.map((group) => {
          const items = group.items.filter((it) => !it.perm || can(it.perm));
          return (
            <div className="hub-group" key={group.title}>
              <div className="hub-group-title">{group.title}</div>
              <div className="hub-group-body">
                {items.length === 0 && <div className="hub-no-access">No permitted options.</div>}
                {items.map((it) => (
                  <button key={it.label} type="button" className={`hub-btn ${it.action === 'logout' ? 'hub-btn-warn' : ''}`} onClick={() => (it.action ? onAction(it.action) : navigate(it.route, it.params || {}))}>
                    <span className="hub-btn-mark">▸</span>
                    <span className="hub-btn-text"><b>{it.label}</b>{it.note && <small>{it.note}</small>}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        <div className="hub-group hub-group-note">
          <div className="hub-group-title">Counter Note</div>
          <div className="hub-group-body hub-note-body">
            <div className="hub-note-ar" lang="ar" dir="rtl">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْم</div>
            <p>Use <b>ENTRY</b> for daily bills. Use <b>REPORTS</b> for day, week and month totals. Data is saved on this computer and works without internet.</p>
            <button type="button" className="hub-btn hub-btn-home" onClick={() => navigate('home', {})}><span className="hub-btn-mark">⌂</span><span className="hub-btn-text"><b>Back to Main Menu</b><small>Logo screen</small></span></button>
          </div>
        </div>
      </div>
    </div>
  );
}
