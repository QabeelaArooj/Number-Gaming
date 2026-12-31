export class AppError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AppError';
  }
}

export function fail(message) {
  throw new AppError(message);
}

export function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round4(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

export function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function text(value, max = 500) {
  return String(value ?? '').trim().slice(0, max);
}

export function toNumber(value, label, { min = null, max = null, allowZero = true } = {}) {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(n)) {
    fail(`${label} must be a number.`);
  }
  if (!allowZero && n === 0) fail(`${label} must not be zero.`);
  if (min !== null && n < min) fail(`${label} must be at least ${min}.`);
  if (max !== null && n > max) fail(`${label} must not be more than ${max}.`);
  return n;
}

export function toBool(value, fallback = false) {
  if (value === undefined || value === null) return fallback;
  return value === true || value === 1 || value === '1' || value === 'true';
}

function pad(n, len = 2) {
  return String(n).padStart(len, '0');
}

export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today() {
  return localDate(new Date());
}

export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

export function startOfMonth(date) {
  return `${date.slice(0, 7)}-01`;
}

export function checkDate(value, label = 'Date') {
  const s = text(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) fail(`${label} must be in YYYY-MM-DD format.`);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) fail(`${label} is not a valid date.`);
  return s;
}

export function checkRange(from, to) {
  const f = from ? checkDate(from, 'From date') : '0000-01-01';
  const t = to ? checkDate(to, 'To date') : '9999-12-31';
  if (f > t) fail('From date must not be after To date.');
  return { from: f, to: t };
}

export function isoWeekKey(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad(week)}`;
}

export function periodKey(dateStr, group) {
  if (group === 'month') return dateStr.slice(0, 7);
  if (group === 'week') return isoWeekKey(dateStr);
  return dateStr;
}

export function likeParam(value) {
  return `%${String(value ?? '').trim().replace(/[%_]/g, '')}%`;
}

export function ean13CheckDigit(first12) {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return String((10 - (sum % 10)) % 10);
}

export function makeBarcode(random9) {
  const body = `200${String(random9).padStart(9, '0').slice(-9)}`;
  return body + ean13CheckDigit(body);
}

export function randomDigits(count) {
  let s = '';
  const cryptoObj = globalThis.crypto;
  if (cryptoObj?.getRandomValues) {
    const arr = new Uint32Array(count);
    cryptoObj.getRandomValues(arr);
    for (let i = 0; i < count; i += 1) s += String(arr[i] % 10);
  } else {
    for (let i = 0; i < count; i += 1) s += String(Math.floor(Math.random() * 10));
  }
  return s;
}

export function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(columns, rows) {
  const head = columns.map((c) => csvCell(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => csvCell(typeof c.key === 'function' ? c.key(r) : r[c.key])).join(','));
  return [head, ...body].join('\r\n');
}
