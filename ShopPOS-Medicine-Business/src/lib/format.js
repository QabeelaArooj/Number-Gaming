export function money(value, symbol = 'Rs.') {
  const n = Number(value) || 0;
  const sign = n < 0 ? '-' : '';
  const formatted = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sign}${symbol} ${formatted}`;
}

export function number(value, digits = 2) {
  return (Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

export function qty(value) {
  const n = Number(value) || 0;
  return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 4 });
}

export function todayISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDaysISO(date, days) {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function monthStartISO(date) {
  return `${date.slice(0, 7)}-01`;
}

export function prettyDate(value) {
  if (!value) return '';
  const s = String(value).slice(0, 10);
  const d = new Date(`${s}T00:00:00`);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function prettyDateTime(value) {
  if (!value) return '';
  const s = String(value).replace(' ', 'T');
  const d = new Date(s.endsWith('Z') ? s : `${s}Z`);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function shortPeriod(period, group) {
  if (group === 'month') {
    const d = new Date(`${period}-01T00:00:00`);
    return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }
  return period;
}

export function maskPhone(value) {
  return value || '-';
}
