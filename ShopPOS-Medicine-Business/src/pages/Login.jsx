import { useState } from 'react';
import { useApp } from '../components/UI.jsx';

export default function Login() {
  const { api, publicInfo, onLogin } = useApp();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const user = await api.call('login', [username, password]);
      await onLogin(user);
    } catch (err) {
      setError(err.message || 'Sign in failed.');
      setBusy(false);
    }
  };

  return (
    <div className="login-bg">
      <div className="login-card">
        <div className="login-brand">
          <div className="login-bismillah" lang="ar" dir="rtl">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْم</div>
          <div className="login-shop">{publicInfo?.shop_name || 'SHOP POS'}</div>
          <div className="login-city">{publicInfo?.shop_city || ''}</div>
          <div className="login-tag">{publicInfo?.shop_tagline || 'Shop Management & Point of Sale'}</div>
        </div>
        <form className="login-form" onSubmit={submit}>
          <div className="login-title">Counter Sign In</div>
          <div className="login-sub">Enter your user name and password to open the shop.</div>
          {error && <div className="login-error" role="alert">{error}</div>}
          <label className="field">
            <span className="field-label">User name</span>
            <input className="input login-input" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" placeholder="admin" />
          </label>
          <label className="field">
            <span className="field-label">Password</span>
            <input className="input login-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="Enter password" />
          </label>
          <button type="submit" className="btn btn-primary login-submit" disabled={busy}>{busy ? 'Checking…' : 'Sign In  ▸'}</button>
          <div className="login-hint">First sign in: <b>admin</b> / <b>admin123</b>. Change this password in Users &amp; Permissions after setup.</div>
        </form>
      </div>
      <div className="login-foot">Offline shop software • Local SQLite storage • Version {publicInfo?.version || '1.0.0'}</div>
    </div>
  );
}
