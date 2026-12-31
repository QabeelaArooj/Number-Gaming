import { createContext, useContext, useEffect } from 'react';

export const AppContext = createContext(null);
export function useApp() {
  return useContext(AppContext);
}

export function Modal({ title, subtitle, children, footer, onClose, size = 'md', className = '' }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && onClose) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div className={`modal modal-${size} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <div className="modal-title">{title}</div>
            {subtitle && <div className="modal-sub">{subtitle}</div>}
          </div>
          {onClose && <button type="button" className="modal-x" onClick={onClose} aria-label="Close">×</button>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, required, error, children, className = '', style }) {
  return (
    <label className={`field ${className}`} style={style}>
      {label && <span className="field-label">{label}{required && <em> *</em>}</span>}
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Button({ variant = 'default', size = '', className = '', children, type = 'button', ...rest }) {
  return <button type={type} className={`btn btn-${variant} ${size ? `btn-${size}` : ''} ${className}`} {...rest}>{children}</button>;
}

export function Badge({ tone = 'neutral', children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function PageHead({ title, subtitle, actions, children }) {
  return (
    <div className="page-head">
      <div className="page-head-main">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-head-actions">{actions}</div>}
      {children}
    </div>
  );
}

export function Toolbar({ children, className = '' }) {
  return <div className={`toolbar ${className}`}>{children}</div>;
}

export function SearchBox({ value, onChange, placeholder = 'Search...', onEnter, autoFocus, inputRef }) {
  return (
    <div className="search-box">
      <span className="search-icon" aria-hidden="true">⌕</span>
      <input
        ref={inputRef}
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) onEnter(e); }}
        placeholder={placeholder}
        autoFocus={autoFocus}
      />
    </div>
  );
}

export function DataTable({ columns, rows, rowKey = 'id', empty = 'No records found.', onRowClick, rowClass, footer, loading = false, className = '' }) {
  return (
    <div className={`table-wrap ${className}`}>
      <table className="grid">
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={c.key || i} style={{ width: c.width, textAlign: c.align || 'left' }} className={c.className || ''}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && <tr><td colSpan={columns.length} className="table-empty">Loading…</td></tr>}
          {!loading && rows.length === 0 && <tr><td colSpan={columns.length} className="table-empty">{empty}</td></tr>}
          {!loading && rows.map((row, ri) => {
            const key = typeof rowKey === 'function' ? rowKey(row) : row[rowKey] ?? ri;
            return (
              <tr key={key} className={`${onRowClick ? 'clickable' : ''} ${rowClass ? rowClass(row) : ''}`} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                {columns.map((c, i) => (
                  <td key={c.key || i} style={{ textAlign: c.align || 'left', width: c.width }} className={`${c.align === 'right' || c.align === 'center' ? 'num' : ''} ${c.cellClass || ''}`}>
                    {c.render ? c.render(row, ri) : row[c.key]}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        {footer && <tfoot>{footer}</tfoot>}
      </table>
    </div>
  );
}

export function StatCard({ label, value, sub, tone = 'teal', icon, onClick }) {
  return (
    <div className={`stat-card stat-${tone} ${onClick ? 'clickable' : ''}`} onClick={onClick}>
      <div className="stat-icon" aria-hidden="true">{icon}</div>
      <div className="stat-content">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={value === t.value} className={`tab ${value === t.value ? 'active' : ''}`} onClick={() => onChange(t.value)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = 'info', children, onClose }) {
  return (
    <div className={`notice notice-${tone}`}>
      <div className="notice-body">{children}</div>
      {onClose && <button type="button" className="notice-x" onClick={onClose} aria-label="Close">×</button>}
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-mark">▤</div>
      <div className="empty-title">{title}</div>
      {children && <div className="empty-text">{children}</div>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function Loading() {
  return <div className="loading">Loading…</div>;
}

export function ErrorNotice({ error, onClose }) {
  if (!error) return null;
  return <Notice tone="error" onClose={onClose}>{typeof error === 'string' ? error : error.message || 'Something went wrong.'}</Notice>;
}
