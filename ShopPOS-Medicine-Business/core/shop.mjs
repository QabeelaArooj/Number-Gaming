import { scrypt } from '@noble/hashes/scrypt.js';
import { bytesToHex, utf8ToBytes, randomBytes } from '@noble/hashes/utils.js';
import { MIGRATIONS, DEFAULT_SETTINGS, ALL_PERMISSIONS, PERMISSION_DEFS, APP_VERSION } from './schema.mjs';
import {
  AppError, fail, round2, round4, text, toNumber, toBool, today, addDays, startOfMonth,
  checkDate, checkRange, periodKey, likeParam, makeBarcode, randomDigits
} from './helpers.mjs';

const PREFIX_SETTING = {
  sale: 'invoice_prefix',
  purchase: 'purchase_prefix',
  sale_return: 'sale_return_prefix',
  purchase_return: 'purchase_return_prefix',
  cash_in: 'cash_in_prefix',
  cash_out: 'cash_out_prefix',
  expense: 'expense_prefix',
  transfer: 'transfer_prefix',
  adjustment: 'adjustment_prefix',
  customer: 'customer_prefix',
  supplier: 'supplier_prefix'
};

const PAYMENT_METHODS = ['Cash', 'Card', 'Bank Transfer', 'Credit'];
const CASH_METHODS = ['Cash', 'Bank Transfer', 'Cheque', 'Card', 'Other'];
const EXPENSE_CATEGORIES = ['Rent', 'Utilities', 'Salaries', 'Transport', 'Maintenance', 'Marketing', 'Packaging', 'Tax & Fees', 'Other'];

function norm(params) {
  return params.map((v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
  });
}

function hashPassword(password, salt) {
  return bytesToHex(scrypt(utf8ToBytes(String(password)), utf8ToBytes(String(salt)), { N: 16384, r: 8, p: 1, dkLen: 32 }));
}

function parsePerms(value) {
  try {
    const arr = JSON.parse(value || '[]');
    return Array.isArray(arr) ? arr.filter((p) => ALL_PERMISSIONS.includes(p)) : [];
  } catch {
    return [];
  }
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    role: row.role,
    active: !!row.active,
    permissions: row.role === 'admin' ? [...ALL_PERMISSIONS] : parsePerms(row.permissions),
    created_at: row.created_at
  };
}

function requireText(value, label, max = 120) {
  const s = text(value, max);
  if (!s) fail(`${label} is required.`);
  return s;
}

function ledgerBalanceDelta(partyType, debit, credit) {
  return partyType === 'customer' ? debit - credit : credit - debit;
}

export class Shop {
  constructor(db) {
    this.db = db;
    this.dirty = false;
    this._txDepth = 0;
  }

  // ---------------------------------------------------------------- low level
  q(sql, params = []) {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(norm(params));
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  }

  one(sql, params = []) {
    return this.q(sql, params)[0] || null;
  }

  run(sql, params = []) {
    this.db.run(sql, norm(params));
  }

  lastId() {
    return Number(this.one('SELECT last_insert_rowid() AS id').id);
  }

  tx(fn) {
    if (this._txDepth > 0) return fn();
    this.db.run('BEGIN IMMEDIATE');
    this._txDepth += 1;
    try {
      const result = fn();
      this.db.run('COMMIT');
      this._txDepth -= 1;
      this.dirty = true;
      return result;
    } catch (error) {
      this._txDepth = 0;
      try { this.db.run('ROLLBACK'); } catch { /* already rolled back */ }
      if (String(error?.message || '').includes('Insufficient stock')) {
        throw new AppError('Insufficient stock for this operation.');
      }
      throw error;
    }
  }

  exportBytes() {
    return this.db.export();
  }

  markClean() {
    this.dirty = false;
  }

  close() {
    this.db.close();
  }

  // ---------------------------------------------------------------- startup
  settings() {
    const rows = this.q('SELECT key, value FROM settings');
    const out = { ...DEFAULT_SETTINGS };
    for (const r of rows) out[r.key] = r.value;
    return out;
  }

  getPublicInfo() {
    const s = this.settings();
    return {
      shop_name: s.shop_name,
      shop_city: s.shop_city,
      shop_tagline: s.shop_tagline,
      developer: s.developer,
      currency_symbol: s.currency_symbol,
      version: APP_VERSION
    };
  }

  nextSeq(name) {
    const row = this.one('SELECT value FROM sequences WHERE name = ?', [name]);
    let value;
    if (row) {
      value = Number(row.value) + 1;
      this.run('UPDATE sequences SET value = ? WHERE name = ?', [value, name]);
    } else {
      value = 1;
      this.run('INSERT INTO sequences (name, value) VALUES (?, ?)', [name, value]);
    }
    return value;
  }

  nextNo(kind) {
    const s = this.settings();
    const prefix = s[PREFIX_SETTING[kind]] ?? '';
    const value = this.nextSeq(kind);
    return `${prefix}${String(value).padStart(6, '0')}`;
  }

  ensureSeed() {
    const fresh = !this.one('SELECT id FROM users LIMIT 1');
    this.tx(() => {
      for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
        this.run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, String(value)]);
      }
      if (!fresh) return;
      const salt = bytesToHex(randomBytes(16));
      this.run(
        'INSERT INTO users (username, password_hash, salt, full_name, role, permissions, active) VALUES (?,?,?,?,?,?,1)',
        ['admin', hashPassword('admin123', salt), salt, 'Administrator', 'admin', JSON.stringify(ALL_PERMISSIONS)]
      );
      this.run("INSERT INTO accounts (name, type, account_no, opening_balance, balance) VALUES ('Cash in Hand','cash','',0,0)");
      this.run("INSERT INTO accounts (name, type, account_no, opening_balance, balance) VALUES ('Bank Account','bank','',0,0)");
      this.run("INSERT INTO customers (code, name, phone, address, opening_balance, balance, active) VALUES ('WALK-IN','Walk-in Customer','','',0,0,1)");

      const units = [
        ['Piece', 'pcs', 0], ['Kilogram', 'kg', 1], ['Gram', 'g', 1], ['Litre', 'L', 1],
        ['Millilitre', 'ml', 1], ['Pack', 'pack', 0], ['Dozen', 'doz', 0], ['Metre', 'm', 1], ['Bag', 'bag', 0]
      ];
      for (const [name, abbr, dec] of units) this.run('INSERT INTO units (name, abbreviation, allow_decimal) VALUES (?,?,?)', [name, abbr, dec]);

      const cats = ['Grocery', 'Beverages', 'Dairy', 'Bakery', 'Household', 'Personal Care', 'Snacks', 'Stationery'];
      for (const name of cats) this.run('INSERT INTO categories (name) VALUES (?)', [name]);

      const unitId = (abbr) => this.one('SELECT id FROM units WHERE abbreviation = ?', [abbr]).id;
      const catId = (name) => this.one('SELECT id FROM categories WHERE name = ?', [name]).id;
      const starter = [
        ['P-1001', 'Sugar 1 kg', 'Grocery', 'kg', 135, 145, 142, 10],
        ['P-1002', 'Basmati Rice 1 kg', 'Grocery', 'kg', 260, 285, 278, 8],
        ['P-1003', 'Cooking Oil 1 L', 'Grocery', 'L', 520, 560, 548, 6],
        ['P-1004', 'Wheat Flour 10 kg', 'Grocery', 'bag', 1250, 1350, 1320, 4],
        ['P-1005', 'Tea 250 g', 'Beverages', 'pack', 480, 520, 505, 6],
        ['P-1006', 'Soft Drink 1.5 L', 'Beverages', 'pack', 155, 180, 172, 12],
        ['P-1007', 'Mineral Water 1.5 L', 'Beverages', 'pack', 65, 80, 74, 12],
        ['P-1008', 'Milk Pack 250 ml', 'Dairy', 'pack', 95, 110, 105, 12],
        ['P-1009', 'Yogurt 1 kg', 'Dairy', 'kg', 240, 270, 260, 5],
        ['P-1010', 'Biscuits Family Pack', 'Snacks', 'pack', 145, 170, 162, 10],
        ['P-1011', 'Detergent Powder 1 kg', 'Household', 'pack', 390, 430, 415, 5],
        ['P-1012', 'Bath Soap 100 g', 'Personal Care', 'pcs', 95, 120, 110, 10],
        ['P-1013', 'Shampoo 180 ml', 'Personal Care', 'pcs', 370, 420, 400, 5],
        ['P-1014', 'Notebook 100 Pages', 'Stationery', 'pcs', 70, 90, 82, 8]
      ];
      starter.forEach((p, i) => {
        this.run(
          `INSERT INTO products (code, barcode, name, category_id, unit_id, purchase_price, sale_price, wholesale_price, reorder_level, stock)
           VALUES (?,?,?,?,?,?,?,?,?,0)`,
          [p[0], makeBarcode(String(100000001 + i)), p[1], catId(p[2]), unitId(p[3]), p[4], p[5], p[6], p[7]]
        );
      });
    });
  }

  // ---------------------------------------------------------------- auth & users
  login(username, password) {
    const name = text(username, 60);
    if (!name || !password) fail('Enter your username and password.');
    const row = this.one('SELECT * FROM users WHERE username = ?', [name]);
    if (!row) fail('Invalid username or password.');
    if (!row.active) fail('This user account is disabled. Contact the administrator.');
    const hash = hashPassword(password, row.salt);
    if (hash !== row.password_hash) fail('Invalid username or password.');
    return publicUser(row);
  }

  listUsers() {
    return this.q('SELECT * FROM users ORDER BY id').map(publicUser);
  }

  saveUser(payload = {}) {
    return this.tx(() => {
      const id = payload.id ? Number(payload.id) : null;
      const username = requireText(payload.username, 'Username', 40).toLowerCase();
      const fullName = requireText(payload.full_name, 'Full name', 100);
      const role = ['admin', 'manager', 'cashier', 'custom'].includes(payload.role) ? payload.role : 'cashier';
      const active = toBool(payload.active, true);
      const permissions = role === 'admin' ? [...ALL_PERMISSIONS] : parsePerms(JSON.stringify(payload.permissions || []));
      const clash = this.one('SELECT id FROM users WHERE username = ? AND id <> ?', [username, id || 0]);
      if (clash) fail('That username is already in use.');

      if (id) {
        const old = this.one('SELECT * FROM users WHERE id = ?', [id]);
        if (!old) fail('User not found.');
        const newPassword = text(payload.password, 100);
        if (newPassword) {
          if (newPassword.length < 4) fail('Password must have at least 4 characters.');
          const salt = bytesToHex(randomBytes(16));
          this.run('UPDATE users SET username=?, full_name=?, role=?, permissions=?, active=?, password_hash=?, salt=? WHERE id=?',
            [username, fullName, role, JSON.stringify(permissions), active ? 1 : 0, hashPassword(newPassword, salt), salt, id]);
        } else {
          this.run('UPDATE users SET username=?, full_name=?, role=?, permissions=?, active=? WHERE id=?',
            [username, fullName, role, JSON.stringify(permissions), active ? 1 : 0, id]);
        }
        const adminCount = this.one("SELECT COUNT(*) AS c FROM users WHERE role='admin' AND active=1").c;
        if (adminCount < 1) fail('At least one active administrator is required.');
        return publicUser(this.one('SELECT * FROM users WHERE id = ?', [id]));
      }

      const password = text(payload.password, 100);
      if (password.length < 4) fail('Password must have at least 4 characters.');
      const salt = bytesToHex(randomBytes(16));
      this.run('INSERT INTO users (username, password_hash, salt, full_name, role, permissions, active) VALUES (?,?,?,?,?,?,?)',
        [username, hashPassword(password, salt), salt, fullName, role, JSON.stringify(permissions), active ? 1 : 0]);
      return publicUser(this.one('SELECT * FROM users WHERE id = ?', [this.lastId()]));
    });
  }

  // ---------------------------------------------------------------- settings
  getSettings() {
    return this.settings();
  }

  saveSettings(patch = {}) {
    return this.tx(() => {
      const numeric = ['default_tax_rate', 'low_stock_default', 'thermal_width'];
      const allowed = Object.keys(DEFAULT_SETTINGS);
      for (const [key, raw] of Object.entries(patch)) {
        if (!allowed.includes(key)) continue;
        let value = String(raw ?? '').trim();
        if (key === 'shop_name' && !value) fail('Shop name is required.');
        if (numeric.includes(key)) {
          const n = Number(value);
          if (!Number.isFinite(n) || n < 0) fail(`${key.replaceAll('_', ' ')} must be zero or more.`);
          if (key === 'default_tax_rate' && n > 100) fail('Default tax rate must not be more than 100.');
        }
        if (key.endsWith('_prefix') && value.length > 10) fail('A number prefix must be 10 characters or less.');
        this.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
      }
      return this.settings();
    });
  }

  // ---------------------------------------------------------------- categories & units
  listCategories() {
    return this.q(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
                   FROM categories c ORDER BY c.name`).map((r) => ({ ...r, active: !!r.active }));
  }

  saveCategory(payload = {}) {
    return this.tx(() => {
      const id = payload.id ? Number(payload.id) : null;
      const name = requireText(payload.name, 'Category name', 80);
      const description = text(payload.description, 250);
      const active = toBool(payload.active, true);
      if (this.one('SELECT id FROM categories WHERE name = ? AND id <> ?', [name, id || 0])) fail('That category already exists.');
      if (id) {
        if (!this.one('SELECT id FROM categories WHERE id = ?', [id])) fail('Category not found.');
        this.run('UPDATE categories SET name=?, description=?, active=? WHERE id=?', [name, description, active ? 1 : 0, id]);
      } else {
        this.run('INSERT INTO categories (name, description, active) VALUES (?,?,?)', [name, description, active ? 1 : 0]);
      }
      return { id: id || this.lastId(), name, description, active };
    });
  }

  deleteCategory(id) {
    return this.tx(() => {
      const row = this.one('SELECT * FROM categories WHERE id = ?', [id]);
      if (!row) fail('Category not found.');
      const used = this.one('SELECT COUNT(*) AS c FROM products WHERE category_id = ?', [id]).c;
      if (used > 0) fail(`Cannot delete "${row.name}". ${used} product(s) use it. Mark it inactive instead.`);
      this.run('DELETE FROM categories WHERE id = ?', [id]);
      return { ok: true };
    });
  }

  listUnits() {
    return this.q(`SELECT u.*, (SELECT COUNT(*) FROM products p WHERE p.unit_id = u.id) AS product_count
                   FROM units u ORDER BY u.name`).map((r) => ({ ...r, allow_decimal: !!r.allow_decimal, active: !!r.active }));
  }

  saveUnit(payload = {}) {
    return this.tx(() => {
      const id = payload.id ? Number(payload.id) : null;
      const name = requireText(payload.name, 'Unit name', 60);
      const abbreviation = requireText(payload.abbreviation, 'Abbreviation', 12);
      const allowDecimal = toBool(payload.allow_decimal, false);
      const active = toBool(payload.active, true);
      if (this.one('SELECT id FROM units WHERE name = ? AND id <> ?', [name, id || 0])) fail('That unit already exists.');
      if (id) {
        if (!this.one('SELECT id FROM units WHERE id = ?', [id])) fail('Unit not found.');
        this.run('UPDATE units SET name=?, abbreviation=?, allow_decimal=?, active=? WHERE id=?', [name, abbreviation, allowDecimal ? 1 : 0, active ? 1 : 0, id]);
      } else {
        this.run('INSERT INTO units (name, abbreviation, allow_decimal, active) VALUES (?,?,?,?)', [name, abbreviation, allowDecimal ? 1 : 0, active ? 1 : 0]);
      }
      return { id: id || this.lastId(), name, abbreviation, allow_decimal: allowDecimal, active };
    });
  }

  deleteUnit(id) {
    return this.tx(() => {
      const row = this.one('SELECT * FROM units WHERE id = ?', [id]);
      if (!row) fail('Unit not found.');
      const used = this.one('SELECT COUNT(*) AS c FROM products WHERE unit_id = ?', [id]).c;
      if (used > 0) fail(`Cannot delete "${row.name}". ${used} product(s) use it. Mark it inactive instead.`);
      this.run('DELETE FROM units WHERE id = ?', [id]);
      return { ok: true };
    });
  }

  // ---------------------------------------------------------------- products
  productRow(id) {
    const row = this.one(`SELECT p.*, c.name AS category_name, u.name AS unit_name, u.abbreviation AS unit_abbr, u.allow_decimal
                          FROM products p JOIN categories c ON c.id = p.category_id JOIN units u ON u.id = p.unit_id
                          WHERE p.id = ?`, [id]);
    if (!row) fail('Product not found.');
    return { ...row, active: !!row.active, allow_decimal: !!row.allow_decimal };
  }

  listProducts({ search = '', category_id = null, low_stock = false, include_inactive = true } = {}) {
    const where = [];
    const params = [];
    const s = text(search, 100);
    if (s) {
      where.push('(p.name LIKE ? OR p.code LIKE ? OR p.barcode LIKE ?)');
      const lp = likeParam(s);
      params.push(lp, lp, lp);
    }
    if (category_id) { where.push('p.category_id = ?'); params.push(Number(category_id)); }
    // Older databases may contain products whose category/unit master was removed
    // or whose active flag is NULL. Keep those product records visible in POS;
    // otherwise an INNER JOIN or strict active=1 filter silently hides them.
    if (!include_inactive) where.push('COALESCE(p.active, 1) = 1');
    if (low_stock) where.push('COALESCE(p.stock, 0) <= COALESCE(p.reorder_level, 0)');
    const sql = `SELECT p.*, COALESCE(c.name, 'Uncategorized') AS category_name,
                        COALESCE(u.name, 'Unit') AS unit_name,
                        COALESCE(u.abbreviation, 'Unit') AS unit_abbr,
                        COALESCE(u.allow_decimal, 0) AS allow_decimal
                 FROM products p
                 LEFT JOIN categories c ON c.id = p.category_id
                 LEFT JOIN units u ON u.id = p.unit_id
                 ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY p.name COLLATE NOCASE`;
    return this.q(sql, params).map((r) => ({ ...r, active: r.active == null ? true : !!r.active, allow_decimal: !!r.allow_decimal }));
  }

  getProduct(id) {
    return this.productRow(Number(id));
  }

  generateBarcode() {
    for (let i = 0; i < 20; i += 1) {
      const code = makeBarcode(randomDigits(9));
      if (!this.one('SELECT id FROM products WHERE barcode = ?', [code])) return code;
    }
    fail('Could not make a new barcode. Try again.');
  }

  saveProduct(payload = {}) {
    return this.tx(() => {
      const id = payload.id ? Number(payload.id) : null;
      const code = requireText(payload.code, 'Product code', 40);
      const name = requireText(payload.name, 'Product name', 120);
      const categoryId = Number(payload.category_id);
      const unitId = Number(payload.unit_id);
      const category = this.one('SELECT * FROM categories WHERE id = ?', [categoryId]);
      const unit = this.one('SELECT * FROM units WHERE id = ?', [unitId]);
      if (!category) fail('Select a valid category.');
      if (!unit) fail('Select a valid unit.');
      const purchasePrice = round2(toNumber(payload.purchase_price ?? 0, 'Purchase price', { min: 0 }));
      const salePrice = round2(toNumber(payload.sale_price ?? 0, 'Sale price', { min: 0 }));
      const wholesalePrice = round2(toNumber(payload.wholesale_price ?? payload.sale_price ?? 0, 'Wholesale price', { min: 0 }));
      const taxRate = toNumber(payload.tax_rate ?? 0, 'Tax rate', { min: 0, max: 100 });
      const genericName = text(payload.generic_name, 120);
      const manufacturer = text(payload.manufacturer, 120);
      const batchNumber = text(payload.batch_number, 80);
      const manufacturingDate = text(payload.manufacturing_date, 20);
      const expiryDate = text(payload.expiry_date, 20);
      const reorder = toNumber(payload.reorder_level ?? 0, 'Low-stock level', { min: 0 });
      const active = toBool(payload.active, true);
      let opening = 0;
      if (!id) opening = toNumber(payload.opening_stock ?? 0, 'Opening stock', { min: 0 });
      if (!unit.allow_decimal && !Number.isInteger(opening)) fail(`Opening stock for ${unit.name} must be a whole number.`);

      if (this.one('SELECT id FROM products WHERE code = ? AND id <> ?', [code, id || 0])) fail(`Product code "${code}" is already used.`);
      let barcode = text(payload.barcode, 40);
      if (!barcode) barcode = this.generateBarcode();
      if (this.one('SELECT id FROM products WHERE barcode = ? AND id <> ?', [barcode, id || 0])) fail(`Barcode "${barcode}" is already used by another product.`);

      if (id) {
        if (!this.one('SELECT id FROM products WHERE id = ?', [id])) fail('Product not found.');
        this.run(`UPDATE products SET code=?, barcode=?, name=?, category_id=?, unit_id=?, purchase_price=?, sale_price=?,
                  wholesale_price=?, tax_rate=?, reorder_level=?, generic_name=?, manufacturer=?, batch_number=?, manufacturing_date=?, expiry_date=?, active=?, updated_at=datetime('now') WHERE id=?`,
        [code, barcode, name, categoryId, unitId, purchasePrice, salePrice, wholesalePrice, taxRate, reorder, genericName, manufacturer, batchNumber, manufacturingDate, expiryDate, active ? 1 : 0, id]);
        return this.productRow(id);
      }

      this.run(`INSERT INTO products (code, barcode, name, category_id, unit_id, purchase_price, sale_price, wholesale_price,
                tax_rate, reorder_level, generic_name, manufacturer, batch_number, manufacturing_date, expiry_date, active, stock) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)`,
      [code, barcode, name, categoryId, unitId, purchasePrice, salePrice, wholesalePrice, taxRate, reorder, genericName, manufacturer, batchNumber, manufacturingDate, expiryDate, active ? 1 : 0]);
      const newId = this.lastId();
      if (opening > 0) {
        this.run(`INSERT INTO stock_movements (date, product_id, type, qty_in, qty_out, unit_cost, ref_type, ref_id, ref_no, notes, user_id)
                  VALUES (?,?,?,?,0,?,?,?,?,?,?)`,
        [today(), newId, 'opening', opening, purchasePrice, 'product', newId, code, 'Opening stock', payload.user_id || null]);
      }
      return this.productRow(newId);
    });
  }

  deleteProduct(id) {
    return this.tx(() => {
      const p = this.productRow(id);
      const uses = [
        ['invoice items', 'invoice_items'],
        ['purchase items', 'purchase_items'],
        ['sale return items', 'sale_return_items'],
        ['purchase return items', 'purchase_return_items'],
        ['stock movements', 'stock_movements']
      ];
      for (const [label, table] of uses) {
        if (this.one(`SELECT COUNT(*) AS c FROM ${table} WHERE product_id = ?`, [p.id]).c > 0) {
          fail(`Cannot delete "${p.name}" because it has ${label}. Mark the product inactive instead.`);
        }
      }
      this.run('DELETE FROM products WHERE id = ?', [p.id]);
      return { ok: true };
    });
  }

  adjustStock(payload = {}) {
    return this.tx(() => {
      const productId = Number(payload.product_id);
      const product = this.productRow(productId);
      const date = checkDate(payload.date || today());
      const type = String(payload.type || '');
      const map = { adjustment_in: 'in', adjustment_out: 'out', damage: 'out', expiry: 'out' };
      if (!map[type]) fail('Select a valid adjustment type.');
      const qty = round4(toNumber(payload.qty, 'Quantity', { min: 0, allowZero: false }));
      if (!product.allow_decimal && !Number.isInteger(qty)) fail(`Quantity for ${product.unit_name} must be a whole number.`);
      const reason = requireText(payload.reason, 'Reason', 250);
      if (map[type] === 'out' && product.stock + 0.0000001 < qty) fail(`Insufficient stock for "${product.name}". Available: ${product.stock} ${product.unit_abbr}.`);
      const refNo = this.nextNo('adjustment');
      const qtyIn = map[type] === 'in' ? qty : 0;
      const qtyOut = map[type] === 'out' ? qty : 0;
      this.run(`INSERT INTO stock_movements (date, product_id, type, qty_in, qty_out, unit_cost, ref_type, ref_no, notes, user_id)
                VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [date, productId, type, qtyIn, qtyOut, product.purchase_price, 'adjustment', refNo, reason, payload.user_id || null]);
      return this.one('SELECT * FROM stock_movements WHERE id = ?', [this.lastId()]);
    });
  }

  listStockMovements({ product_id = null, from = '', to = '', type = '', limit = 600 } = {}) {
    const where = [];
    const params = [];
    if (product_id) { where.push('m.product_id = ?'); params.push(Number(product_id)); }
    if (from) { where.push('m.date >= ?'); params.push(checkDate(from, 'From date')); }
    if (to) { where.push('m.date <= ?'); params.push(checkDate(to, 'To date')); }
    if (type) { where.push('m.type = ?'); params.push(String(type)); }
    const lim = Math.max(1, Math.min(5000, Number(limit) || 600));
    return this.q(`SELECT m.*, p.code AS product_code, p.name AS product_name, u.abbreviation AS unit_abbr, us.username
                   FROM stock_movements m JOIN products p ON p.id = m.product_id
                   JOIN units u ON u.id = p.unit_id LEFT JOIN users us ON us.id = m.user_id
                   ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
                   ORDER BY m.date DESC, m.id DESC LIMIT ${lim}`, params);
  }

  // ---------------------------------------------------------------- parties
  partyTable(type) {
    return type === 'customer' ? 'customers' : 'suppliers';
  }

  ledgerBalance(partyType, partyId, beforeDate = null) {
    const table = this.partyTable(partyType);
    const party = this.one(`SELECT * FROM ${table} WHERE id = ?`, [partyId]);
    if (!party) fail(partyType === 'customer' ? 'Customer not found.' : 'Supplier not found.');
    let opening = Number(party.opening_balance) || 0;
    if (beforeDate) {
      const sum = this.one(`SELECT COALESCE(SUM(debit),0) AS d, COALESCE(SUM(credit),0) AS c FROM ledger_entries
                            WHERE party_type = ? AND party_id = ? AND date < ?`, [partyType, partyId, beforeDate]);
      opening += ledgerBalanceDelta(partyType, Number(sum.d), Number(sum.c));
    }
    return opening;
  }

  postLedger(partyType, partyId, { date, ref_type, ref_id = null, ref_no = '', description, debit = 0, credit = 0 }) {
    const table = this.partyTable(partyType);
    const party = this.one(`SELECT * FROM ${table} WHERE id = ?`, [partyId]);
    if (!party) fail(partyType === 'customer' ? 'Customer not found.' : 'Supplier not found.');
    const d = round2(debit);
    const c = round2(credit);
    this.run(`INSERT INTO ledger_entries (party_type, party_id, date, ref_type, ref_id, ref_no, description, debit, credit)
              VALUES (?,?,?,?,?,?,?,?,?)`,
    [partyType, partyId, date, ref_type, ref_id, ref_no, description, d, c]);
    this.run(`UPDATE ${table} SET balance = ROUND(balance + ?, 2) WHERE id = ?`, [ledgerBalanceDelta(partyType, d, c), partyId]);
    return this.lastId();
  }

  listParties(type, search = '') {
    const table = this.partyTable(type);
    const s = text(search, 100);
    const params = [];
    let where = '';
    if (s) {
      where = 'WHERE name LIKE ? OR code LIKE ? OR phone LIKE ? OR town LIKE ?';
      const lp = likeParam(s);
      params.push(lp, lp, lp, lp);
    }
    return this.q(`SELECT * FROM ${table} ${where} ORDER BY name`, params).map((r) => ({ ...r, active: !!r.active }));
  }

  saveParty(type, payload = {}) {
    const table = this.partyTable(type);
    const label = type === 'customer' ? 'Customer' : 'Supplier';
    const prefixKind = type === 'customer' ? 'customer' : 'supplier';
    return this.tx(() => {
      const id = payload.id ? Number(payload.id) : null;
      const name = requireText(payload.name, `${label} name`, 100);
      const phone = text(payload.phone, 40);
      const address = text(payload.address, 250);
      const town = text(payload.town, 100);
      const opening = round2(toNumber(payload.opening_balance ?? 0, 'Opening balance'));
      const active = toBool(payload.active, true);
      let code = text(payload.code, 40);
      if (!code) code = id ? this.one(`SELECT code FROM ${table} WHERE id = ?`, [id])?.code : this.nextNo(prefixKind);
      if (!code) fail(`${label} code is required.`);
      if (this.one(`SELECT id FROM ${table} WHERE code = ? AND id <> ?`, [code, id || 0])) fail(`${label} code "${code}" is already used.`);
      if (id) {
        const old = this.one(`SELECT * FROM ${table} WHERE id = ?`, [id]);
        if (!old) fail(`${label} not found.`);
        const delta = round2(opening - Number(old.opening_balance));
        this.run(`UPDATE ${table} SET code=?, name=?, phone=?, address=?, town=?, opening_balance=?, balance=ROUND(balance + ?,2), active=? WHERE id=?`,
          [code, name, phone, address, town, opening, delta, active ? 1 : 0, id]);
      } else {
        this.run(`INSERT INTO ${table} (code, name, phone, address, town, opening_balance, balance, active) VALUES (?,?,?,?,?,?,?,?)`,
          [code, name, phone, address, town, opening, opening, active ? 1 : 0]);
      }
      const newId = id || this.lastId();
      return { ...this.one(`SELECT * FROM ${table} WHERE id = ?`, [newId]), active };
    });
  }

  // ------------------------------------------------ medicine bookings, orders & audit trail
  logActivity(userId, action, module, recordId, description = '') {
    this.run('INSERT INTO activity_log (user_id, action, module, record_id, description) VALUES (?,?,?,?,?)',
      [userId || null, text(action, 80), text(module, 80), recordId || null, text(description, 500)]);
  }

  listBookings(search = '') {
    const s = text(search, 100); const like = likeParam(s);
    return this.q(`SELECT b.*, c.name AS customer_name, c.phone AS customer_phone,
      u.full_name AS created_by_name, r.full_name AS received_by_name, a.full_name AS assigned_to_name,
      (SELECT COUNT(*) FROM booking_items bi WHERE bi.booking_id=b.id) AS item_count
      FROM bookings b JOIN customers c ON c.id=b.customer_id
      LEFT JOIN users u ON u.id=b.created_by LEFT JOIN users r ON r.id=b.received_by LEFT JOIN users a ON a.id=b.assigned_to
      ${s ? 'WHERE b.booking_no LIKE ? OR c.name LIKE ? OR b.customer_town LIKE ?' : ''}
      ORDER BY b.id DESC`, s ? [like, like, like] : []);
  }

  saveBooking(payload = {}) {
    return this.tx(() => {
      const customer = this.one('SELECT * FROM customers WHERE id=? AND active=1', [Number(payload.customer_id)]);
      if (!customer) fail('Select an active customer.');
      const items = Array.isArray(payload.items) ? payload.items : [];
      if (!items.length) fail('Add at least one medicine to the booking.');
      const clean = items.map((i) => {
        const product = i.product_id ? this.one('SELECT * FROM products WHERE id=? AND active=1', [Number(i.product_id)]) : null;
        const name = requireText(product?.name || i.product_name, 'Medicine name', 140);
        const qty = toNumber(i.qty, 'Quantity'); if (qty <= 0) fail('Quantity must be greater than zero.');
        const rate = toNumber(i.rate ?? product?.sale_price ?? 0, 'Rate');
        const discount = toNumber(i.discount ?? 0, 'Discount');
        const amount = round2(Math.max(0, qty * rate - discount));
        return { product_id: product?.id || null, product_name: name, batch_number: text(i.batch_number || product?.batch_number, 80), expiry_date: text(i.expiry_date || product?.expiry_date, 20), qty, rate, discount, amount };
      });
      const total = round2(clean.reduce((n, i) => n + i.amount, 0));
      const id = payload.id ? Number(payload.id) : null;
      const bookingNo = id ? this.one('SELECT booking_no FROM bookings WHERE id=?', [id])?.booking_no : `BKG-${String(this.nextSeq('booking')).padStart(6,'0')}`;
      const status = ['Pending','Confirmed','Processing','Packed','Dispatched','Delivered','Cancelled'].includes(payload.status) ? payload.status : 'Pending';
      if (id) {
        this.run(`UPDATE bookings SET customer_id=?, customer_town=?, status=?, total=?, notes=?, updated_by=?, received_by=?, assigned_to=? WHERE id=?`,
          [customer.id, customer.town || '', status, total, text(payload.notes,500), payload.user_id || null, payload.received_by || payload.user_id || null, payload.assigned_to || null, id]);
        this.run('DELETE FROM booking_items WHERE booking_id=?', [id]);
      } else {
        this.run(`INSERT INTO bookings (booking_no, booking_date, customer_id, customer_town, status, total, notes, created_by, received_by, assigned_to)
          VALUES (?,?,?,?,?,?,?,?,?,?)`, [bookingNo, text(payload.booking_date,20) || today(), customer.id, customer.town || '', status, total, text(payload.notes,500), payload.user_id || null, payload.received_by || payload.user_id || null, payload.assigned_to || null]);
      }
      const bookingId = id || this.lastId();
      for (const i of clean) this.run(`INSERT INTO booking_items (booking_id,product_id,product_name,batch_number,expiry_date,qty,rate,discount,amount) VALUES (?,?,?,?,?,?,?,?,?)`,
        [bookingId,i.product_id,i.product_name,i.batch_number,i.expiry_date,i.qty,i.rate,i.discount,i.amount]);
      this.logActivity(payload.user_id, id ? 'Updated' : 'Created', 'Booking', bookingId, `${bookingNo} for ${customer.name} (${customer.town || 'Town not set'})`);
      return this.getBooking(bookingId);
    });
  }

  getBooking(id) {
    const booking = this.one(`SELECT b.*, c.name AS customer_name, c.phone AS customer_phone, c.town,
      u.full_name AS created_by_name, r.full_name AS received_by_name, a.full_name AS assigned_to_name
      FROM bookings b JOIN customers c ON c.id=b.customer_id LEFT JOIN users u ON u.id=b.created_by
      LEFT JOIN users r ON r.id=b.received_by LEFT JOIN users a ON a.id=b.assigned_to WHERE b.id=?`, [Number(id)]);
    if (!booking) fail('Booking not found.');
    return { ...booking, items: this.q('SELECT * FROM booking_items WHERE booking_id=? ORDER BY id', [booking.id]) };
  }

  listOrders(search = '') {
    const s = text(search,100); const like = likeParam(s);
    return this.q(`SELECT o.*, c.name AS customer_name, u.full_name AS created_by_name,
      r.full_name AS received_by_name, a.full_name AS assigned_to_name, ap.full_name AS approved_by_name, d.full_name AS delivered_by_name
      FROM orders o JOIN customers c ON c.id=o.customer_id LEFT JOIN users u ON u.id=o.created_by
      LEFT JOIN users r ON r.id=o.received_by LEFT JOIN users a ON a.id=o.assigned_to
      LEFT JOIN users ap ON ap.id=o.approved_by LEFT JOIN users d ON d.id=o.delivered_by
      ${s ? 'WHERE o.order_no LIKE ? OR c.name LIKE ? OR o.customer_town LIKE ?' : ''} ORDER BY o.id DESC`, s ? [like,like,like] : []);
  }

  saveOrder(payload = {}) {
    return this.tx(() => {
      const customer = this.one('SELECT * FROM customers WHERE id=? AND active=1', [Number(payload.customer_id)]);
      if (!customer) fail('Select an active customer.');
      const items = Array.isArray(payload.items) ? payload.items : [];
      if (!items.length) fail('Add at least one medicine to the order.');
      const clean = items.map((i) => { const product = i.product_id ? this.one('SELECT * FROM products WHERE id=? AND active=1', [Number(i.product_id)]) : null; const name=requireText(product?.name || i.product_name,'Medicine name',140); const qty=toNumber(i.qty,'Quantity'); if(qty<=0) fail('Quantity must be greater than zero.'); const rate=toNumber(i.rate ?? product?.sale_price ?? 0,'Rate'); const discount=toNumber(i.discount ?? 0,'Discount'); return {product_id:product?.id||null,product_name:name,batch_number:text(i.batch_number||product?.batch_number,80),expiry_date:text(i.expiry_date||product?.expiry_date,20),qty,rate,discount,amount:round2(Math.max(0,qty*rate-discount))}; });
      const total=round2(clean.reduce((n,i)=>n+i.amount,0)); const id=payload.id?Number(payload.id):null;
      const orderNo=id?this.one('SELECT order_no FROM orders WHERE id=?',[id])?.order_no:`ORD-${String(this.nextSeq('order')).padStart(6,'0')}`;
      const status=['Pending','Approved','Processing','Dispatched','Delivered','Cancelled'].includes(payload.status)?payload.status:'Pending';
      if(id){ this.run('UPDATE orders SET customer_id=?,customer_town=?,status=?,total=?,notes=?,received_by=?,assigned_to=?,approved_by=?,delivered_by=? WHERE id=?',[customer.id,customer.town||'',status,total,text(payload.notes,500),payload.received_by||payload.user_id||null,payload.assigned_to||null,payload.approved_by||null,payload.delivered_by||null,id]); this.run('DELETE FROM order_items WHERE order_id=?',[id]); }
      else { this.run('INSERT INTO orders (order_no,order_date,customer_id,booking_id,customer_town,status,total,notes,created_by,received_by,assigned_to,approved_by,delivered_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',[orderNo,text(payload.order_date,20)||today(),customer.id,payload.booking_id||null,customer.town||'',status,total,text(payload.notes,500),payload.user_id||null,payload.received_by||payload.user_id||null,payload.assigned_to||null,payload.approved_by||null,payload.delivered_by||null]); }
      const orderId=id||this.lastId(); for(const i of clean) this.run('INSERT INTO order_items (order_id,product_id,product_name,batch_number,expiry_date,qty,rate,discount,amount) VALUES (?,?,?,?,?,?,?,?,?)',[orderId,i.product_id,i.product_name,i.batch_number,i.expiry_date,i.qty,i.rate,i.discount,i.amount]);
      this.logActivity(payload.user_id,id?'Updated':'Created','Order',orderId,`${orderNo} for ${customer.name} (${customer.town||'Town not set'})`);
      return this.one('SELECT * FROM orders WHERE id=?',[orderId]);
    });
  }

  listActivity(limit = 300) {
    return this.q(`SELECT l.*, COALESCE(u.full_name,u.username,'Deleted user') AS employee_name FROM activity_log l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.id DESC LIMIT ?`, [Math.max(1,Math.min(1000,Number(limit)||300))]);
  }

  deleteParty(type, id) {
    const table = this.partyTable(type);
    const label = type === 'customer' ? 'Customer' : 'Supplier';
    return this.tx(() => {
      const row = this.one(`SELECT * FROM ${table} WHERE id = ?`, [id]);
      if (!row) fail(`${label} not found.`);
      const ledger = this.one('SELECT COUNT(*) AS c FROM ledger_entries WHERE party_type = ? AND party_id = ?', [type, id]).c;
      const docs = type === 'customer'
        ? this.one('SELECT COUNT(*) AS c FROM invoices WHERE customer_id = ?', [id]).c
        : this.one('SELECT COUNT(*) AS c FROM purchases WHERE supplier_id = ?', [id]).c;
      if (ledger > 0 || docs > 0) fail(`Cannot delete "${row.name}" because it has transactions. Mark it inactive instead.`);
      this.run(`DELETE FROM ${table} WHERE id = ?`, [id]);
      return { ok: true };
    });
  }

  getLedger(type, partyId, { from = '', to = '' } = {}) {
    const table = this.partyTable(type);
    const party = this.one(`SELECT * FROM ${table} WHERE id = ?`, [Number(partyId)]);
    if (!party) fail(type === 'customer' ? 'Customer not found.' : 'Supplier not found.');
    const range = checkRange(from, to);
    let running = this.ledgerBalance(type, party.id, range.from);
    const opening = running;
    const entries = this.q(`SELECT * FROM ledger_entries WHERE party_type = ? AND party_id = ? AND date >= ? AND date <= ?
                            ORDER BY date, id`, [type, party.id, range.from, range.to]);
    let debit = 0;
    let credit = 0;
    const rows = entries.map((e) => {
      running = round2(running + ledgerBalanceDelta(type, Number(e.debit), Number(e.credit)));
      debit += Number(e.debit);
      credit += Number(e.credit);
      return { ...e, running };
    });
    return {
      party: { ...party, active: !!party.active }, from: range.from, to: range.to,
      opening: round2(opening), rows, totals: { debit: round2(debit), credit: round2(credit), closing: round2(running) }
    };
  }

  listOutstanding(type) {
    const table = this.partyTable(type);
    return this.q(`SELECT * FROM ${table} WHERE ROUND(balance,2) <> 0 ORDER BY balance DESC`).map((r) => ({ ...r, active: !!r.active }));
  }

  // ---------------------------------------------------------------- accounts
  listAccounts() {
    return this.q(`SELECT a.*, (SELECT COUNT(*) FROM account_txns t WHERE t.account_id = a.id) AS txn_count
                   FROM accounts a ORDER BY a.id`).map((r) => ({ ...r, active: !!r.active }));
  }

  accountRow(id) {
    const a = this.one('SELECT * FROM accounts WHERE id = ?', [Number(id)]);
    if (!a) fail('Account not found.');
    return { ...a, active: !!a.active };
  }

  saveAccount(payload = {}) {
    return this.tx(() => {
      const id = payload.id ? Number(payload.id) : null;
      const name = requireText(payload.name, 'Account name', 80);
      const type = payload.type === 'bank' ? 'bank' : 'cash';
      const accountNo = text(payload.account_no, 60);
      const opening = round2(toNumber(payload.opening_balance ?? 0, 'Opening balance'));
      const active = toBool(payload.active, true);
      if (this.one('SELECT id FROM accounts WHERE name = ? AND id <> ?', [name, id || 0])) fail('An account with that name already exists.');
      if (id) {
        const old = this.accountRow(id);
        const delta = round2(opening - Number(old.opening_balance));
        this.run('UPDATE accounts SET name=?, type=?, account_no=?, opening_balance=?, balance=ROUND(balance + ?,2), active=? WHERE id=?',
          [name, type, accountNo, opening, delta, active ? 1 : 0, id]);
      } else {
        this.run('INSERT INTO accounts (name, type, account_no, opening_balance, balance, active) VALUES (?,?,?,?,?,?)',
          [name, type, accountNo, opening, opening, active ? 1 : 0]);
      }
      return this.accountRow(id || this.lastId());
    });
  }

  postAccount(accountId, { date, type, amount, source_type = '', source_id = null, description = '', user_id = null }) {
    const account = this.accountRow(accountId);
    if (!account.active) fail(`Account "${account.name}" is inactive.`);
    const amt = round2(toNumber(amount, 'Amount', { min: 0, allowZero: false }));
    this.run('UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', [type === 'in' ? amt : -amt, account.id]);
    this.run('INSERT INTO account_txns (account_id, date, type, amount, source_type, source_id, description, user_id) VALUES (?,?,?,?,?,?,?,?)',
      [account.id, date, type, amt, source_type, source_id, description, user_id]);
    return this.lastId();
  }

  getAccountLedger(accountId, { from = '', to = '' } = {}) {
    const account = this.accountRow(accountId);
    const range = checkRange(from, to);
    const prior = this.one(`SELECT COALESCE(SUM(CASE WHEN type='in' THEN amount ELSE -amount END),0) AS s
                            FROM account_txns WHERE account_id = ? AND date < ?`, [account.id, range.from]);
    let running = round2(Number(account.opening_balance) + Number(prior.s));
    const opening = running;
    const entries = this.q('SELECT * FROM account_txns WHERE account_id = ? AND date >= ? AND date <= ? ORDER BY date, id',
      [account.id, range.from, range.to]);
    let totalIn = 0;
    let totalOut = 0;
    const rows = entries.map((e) => {
      totalIn += e.type === 'in' ? Number(e.amount) : 0;
      totalOut += e.type === 'out' ? Number(e.amount) : 0;
      running = round2(running + (e.type === 'in' ? Number(e.amount) : -Number(e.amount)));
      return { ...e, running };
    });
    return {
      account, from: range.from, to: range.to, opening: round2(opening), rows,
      totals: { in: round2(totalIn), out: round2(totalOut), closing: round2(running) }
    };
  }

  transfer(payload = {}) {
    return this.tx(() => {
      const fromId = Number(payload.from_account_id);
      const toId = Number(payload.to_account_id);
      if (!fromId || !toId) fail('Select both accounts.');
      if (fromId === toId) fail('Choose two different accounts.');
      const from = this.accountRow(fromId);
      const to = this.accountRow(toId);
      const date = checkDate(payload.date || today());
      const amount = round2(toNumber(payload.amount, 'Amount', { min: 0, allowZero: false }));
      const notes = text(payload.notes, 250);
      const refNo = this.nextNo('transfer');
      this.postAccount(fromId, { date, type: 'out', amount, source_type: 'transfer', description: `Transfer ${refNo} to ${to.name}${notes ? ` - ${notes}` : ''}`, user_id: payload.user_id || null });
      this.postAccount(toId, { date, type: 'in', amount, source_type: 'transfer', description: `Transfer ${refNo} from ${from.name}${notes ? ` - ${notes}` : ''}`, user_id: payload.user_id || null });
      return { ref_no: refNo, amount, date, from: from.name, to: to.name };
    });
  }

  // ---------------------------------------------------------------- sales
  createSale(payload = {}) {
    return this.tx(() => {
      const date = checkDate(payload.date || today());
      const customer = this.one('SELECT * FROM customers WHERE id = ?', [Number(payload.customer_id)]);
      if (!customer) fail('Select a customer.');
      if (!customer.active) fail(`Customer "${customer.name}" is inactive.`);
      const method = PAYMENT_METHODS.includes(payload.payment_method) ? payload.payment_method : 'Cash';
      const items = Array.isArray(payload.items) ? payload.items : [];
      if (!items.length) fail('Add at least one product to the invoice.');
      if (items.length > 500) fail('An invoice can have at most 500 lines.');
      const taxRate = toNumber(payload.tax_rate ?? 0, 'Tax rate', { min: 0, max: 100 });
      const discount = round2(toNumber(payload.discount ?? 0, 'Discount', { min: 0 }));
      const paid = round2(toNumber(payload.paid ?? 0, 'Paid amount', { min: 0 }));
      if (method === 'Credit' && paid > 0) fail('A credit sale cannot have a paid amount. Choose Cash, Card or Bank Transfer.');
      if (paid > 0 && !payload.account_id) fail('Select the account that received the payment.');
      const account = paid > 0 ? this.accountRow(payload.account_id) : null;
      if (account && !account.active) fail(`Account "${account.name}" is inactive.`);

      const prepared = [];
      const seen = new Set();
      for (const raw of items) {
        const product = this.productRow(Number(raw.product_id));
        if (!product.active) fail(`Product "${product.name}" is inactive.`);
        if (seen.has(product.id)) fail(`"${product.name}" is already in the invoice. Change its quantity instead.`);
        seen.add(product.id);
        const qty = round4(toNumber(raw.qty, `Quantity for ${product.name}`, { min: 0, allowZero: false }));
        if (!product.allow_decimal && !Number.isInteger(qty)) fail(`Quantity for ${product.name} must be a whole number.`);
        const price = round2(toNumber(raw.price ?? product.sale_price, `Price for ${product.name}`, { min: 0 }));
        const gross = round2(qty * price);
        const lineDiscount = round2(toNumber(raw.discount ?? 0, `Discount for ${product.name}`, { min: 0 }));
        if (lineDiscount > gross) fail(`Line discount for ${product.name} cannot be more than its amount.`);
        if (product.stock + 0.0000001 < qty) fail(`Insufficient stock for "${product.name}". Available: ${product.stock} ${product.unit_abbr}.`);
        prepared.push({
          product, qty, price, gross, discount: lineDiscount, line_total: round2(gross - lineDiscount), cost: round2(product.purchase_price)
        });
      }
      const subtotal = round2(prepared.reduce((s, i) => s + i.line_total, 0));
      if (discount > subtotal) fail('Discount cannot be more than the invoice subtotal.');
      const taxable = round2(subtotal - discount);
      const tax = round2(taxable * taxRate / 100);
      const grand = round2(taxable + tax);
      if (paid > grand + 0.005) fail('Paid amount cannot be more than the grand total.');
      const finalPaid = Math.min(paid, grand);
      const balance = round2(grand - finalPaid);
      const invoiceNo = this.nextNo('sale');
      this.run(`INSERT INTO invoices (invoice_no, date, customer_id, user_id, subtotal, discount, tax_rate, tax, grand_total, paid, balance,
                payment_method, account_id, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [invoiceNo, date, customer.id, payload.user_id || null, subtotal, discount, taxRate, tax, grand, finalPaid, balance, method, finalPaid > 0 ? account.id : null, text(payload.notes, 300)]);
      const invoiceId = this.lastId();
      for (const i of prepared) {
        this.run(`INSERT INTO invoice_items (invoice_id, product_id, code, name, unit, qty, price, discount, cost, line_total)
                  VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [invoiceId, i.product.id, i.product.code, i.product.name, i.product.unit_abbr, i.qty, i.price, i.discount, i.cost, i.line_total]);
        this.run(`INSERT INTO stock_movements (date, product_id, type, qty_in, qty_out, unit_cost, ref_type, ref_id, ref_no, notes, user_id)
                  VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [date, i.product.id, 'sale', 0, i.qty, i.cost, 'invoice', invoiceId, invoiceNo, `Sale to ${customer.name}`, payload.user_id || null]);
      }
      this.postLedger('customer', customer.id, { date, ref_type: 'sale', ref_id: invoiceId, ref_no: invoiceNo, description: `Sale invoice ${invoiceNo}`, debit: grand });
      if (finalPaid > 0) {
        this.postLedger('customer', customer.id, { date, ref_type: 'receipt', ref_id: invoiceId, ref_no: invoiceNo, description: `Payment received with ${invoiceNo}`, credit: finalPaid });
        this.postAccount(account.id, { date, type: 'in', amount: finalPaid, source_type: 'sale', source_id: invoiceId, description: `Receipt against ${invoiceNo} (${customer.name})`, user_id: payload.user_id || null });
      }
      return this.getInvoice(invoiceId);
    });
  }

  getInvoice(id) {
    const invoice = this.one(`SELECT i.*, c.code AS customer_code, c.name AS customer_name, c.phone AS customer_phone, c.address AS customer_address, c.town AS customer_town,
                              a.name AS account_name, u.username AS user_name
                              FROM invoices i JOIN customers c ON c.id = i.customer_id
                              LEFT JOIN accounts a ON a.id = i.account_id LEFT JOIN users u ON u.id = i.user_id
                              WHERE i.id = ?`, [Number(id)]);
    if (!invoice) fail('Invoice not found.');
    const items = this.q(`SELECT ii.*, (SELECT COALESCE(SUM(sri.qty),0) FROM sale_return_items sri
                          JOIN sale_returns sr ON sr.id = sri.return_id WHERE sri.invoice_item_id = ii.id) AS returned_qty
                          FROM invoice_items ii WHERE ii.invoice_id = ? ORDER BY ii.id`, [invoice.id]);
    const ret = this.one('SELECT COALESCE(SUM(grand_total),0) AS total, COALESCE(SUM(refunded),0) AS refunded FROM sale_returns WHERE invoice_id = ?', [invoice.id]);
    return { ...invoice, items, returned_total: round2(ret.total), refunded_total: round2(ret.refunded) };
  }

  listInvoices({ search = '', from = '', to = '', status = 'all', customer_id = null } = {}) {
    const where = [];
    const params = [];
    const s = text(search, 100);
    if (s) {
      where.push('(i.invoice_no LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)');
      const lp = likeParam(s);
      params.push(lp, lp, lp);
    }
    if (from) { where.push('i.date >= ?'); params.push(checkDate(from, 'From date')); }
    if (to) { where.push('i.date <= ?'); params.push(checkDate(to, 'To date')); }
    if (status === 'completed' || status === 'void') { where.push('i.status = ?'); params.push(status); }
    if (customer_id) { where.push('i.customer_id = ?'); params.push(Number(customer_id)); }
    return this.q(`SELECT i.*, c.name AS customer_name, c.phone AS customer_phone, u.username AS user_name,
                   (SELECT COUNT(*) FROM invoice_items ii WHERE ii.invoice_id = i.id) AS item_count,
                   (SELECT COALESCE(SUM(sr.grand_total),0) FROM sale_returns sr WHERE sr.invoice_id = i.id) AS returned_total
                   FROM invoices i JOIN customers c ON c.id = i.customer_id LEFT JOIN users u ON u.id = i.user_id
                   ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY i.date DESC, i.id DESC`, params);
  }

  voidInvoice(id, payload = {}) {
    return this.tx(() => {
      const invoice = this.getInvoice(id);
      if (invoice.status === 'void') fail('This invoice is already void.');
      const reason = requireText(payload.reason, 'Void reason', 250);
      const returns = this.one('SELECT COUNT(*) AS c FROM sale_returns WHERE invoice_id = ?', [invoice.id]).c;
      if (returns > 0) fail('This invoice has sale returns. It cannot be voided.');
      for (const item of invoice.items) {
        const product = this.productRow(item.product_id);
        if (product.stock + 0.0000001 < item.qty) fail(`Cannot void: stock of "${product.name}" is not enough to take back ${item.qty} ${item.unit}.`);
      }
      for (const item of invoice.items) {
        this.run(`INSERT INTO stock_movements (date, product_id, type, qty_in, qty_out, unit_cost, ref_type, ref_id, ref_no, notes, user_id)
                  VALUES (?,?,?,?,0,?,?,?,?,?,?)`,
        [today(), item.product_id, 'void', item.qty, item.cost, 'void_invoice', invoice.id, invoice.invoice_no, `Void: ${reason}`, payload.user_id || invoice.user_id || null]);
      }
      this.postLedger('customer', invoice.customer_id, { date: today(), ref_type: 'void_invoice', ref_id: invoice.id, ref_no: invoice.invoice_no, description: `Void of ${invoice.invoice_no}: ${reason}`, credit: invoice.grand_total });
      if (Number(invoice.paid) > 0) {
        this.postLedger('customer', invoice.customer_id, { date: today(), ref_type: 'void_receipt', ref_id: invoice.id, ref_no: invoice.invoice_no, description: `Reverse payment of ${invoice.invoice_no}`, debit: invoice.paid });
        if (!invoice.account_id) fail('Cannot reverse the payment because the original account was removed.');
        this.postAccount(invoice.account_id, { date: today(), type: 'out', amount: invoice.paid, source_type: 'void_invoice', source_id: invoice.id, description: `Refund for void ${invoice.invoice_no}`, user_id: payload.user_id || invoice.user_id || null });
      }
      this.run("UPDATE invoices SET status='void', void_reason=?, voided_at=datetime('now'), voided_by=? WHERE id=?", [reason, payload.user_id || null, invoice.id]);
      return this.getInvoice(invoice.id);
    });
  }

  // ---------------------------------------------------------------- sale returns
  createSaleReturn(payload = {}) {
    return this.tx(() => {
      const invoice = this.getInvoice(Number(payload.invoice_id));
      if (invoice.status !== 'completed') fail('Only completed invoices can be returned.');
      const date = checkDate(payload.date || today());
      const reqItems = Array.isArray(payload.items) ? payload.items : [];
      if (!reqItems.length) fail('Select at least one item to return.');
      const restock = toBool(payload.restock, true);
      const cashRefund = toBool(payload.cash_refund, false);
      const reason = requireText(payload.reason, 'Return reason', 250);
      if (cashRefund && !payload.account_id) fail('Select the account used for the refund.');
      const account = cashRefund ? this.accountRow(payload.account_id) : null;
      if (account && !account.active) fail(`Account "${account.name}" is inactive.`);

      const invoiceById = new Map(invoice.items.map((i) => [Number(i.id), i]));
      const seen = new Set();
      const prepared = [];
      for (const raw of reqItems) {
        const itemId = Number(raw.invoice_item_id);
        const ii = invoiceById.get(itemId);
        if (!ii) fail('A return item does not belong to this invoice.');
        if (seen.has(itemId)) fail(`Duplicate return line for "${ii.name}".`);
        seen.add(itemId);
        const maxQty = round4(Number(ii.qty) - Number(ii.returned_qty));
        const qty = round4(toNumber(raw.qty, `Return quantity for ${ii.name}`, { min: 0, allowZero: false }));
        if (qty > maxQty + 0.00001) fail(`You can return at most ${maxQty} ${ii.unit} of "${ii.name}".`);
        if (!this.productRow(ii.product_id).allow_decimal && !Number.isInteger(qty)) fail(`Return quantity for ${ii.name} must be a whole number.`);
        const gross = round2(qty * ii.price);
        const lineDisc = round2(Number(ii.discount) * qty / Number(ii.qty));
        const afterLine = round2(gross - lineDisc);
        const orderDisc = Number(invoice.subtotal) > 0 ? round2(Number(invoice.discount) * afterLine / Number(invoice.subtotal)) : 0;
        const taxableBefore = round2(Number(invoice.subtotal) - Number(invoice.discount));
        const taxShare = taxableBefore > 0 ? round2(Number(invoice.tax) * (afterLine - orderDisc) / taxableBefore) : 0;
        prepared.push({
          ii, product_id: ii.product_id, code: ii.code, name: ii.name, unit: ii.unit, qty,
          price: ii.price, discount: round2(lineDisc + orderDisc), cost: round2(ii.cost),
          line_total: round2(afterLine - orderDisc), gross, tax: taxShare
        });
      }
      const subtotal = round2(prepared.reduce((s, i) => s + i.gross, 0));
      const discount = round2(prepared.reduce((s, i) => s + i.discount, 0));
      const tax = round2(prepared.reduce((s, i) => s + i.tax, 0));
      const grand = round2(prepared.reduce((s, i) => s + i.line_total + i.tax, 0));
      if (grand <= 0) fail('Return total must be more than zero.');
      const prior = this.one('SELECT COALESCE(SUM(refunded),0) AS r FROM sale_returns WHERE invoice_id = ?', [invoice.id]).r;
      const maxRefund = Math.max(0, round2(Number(invoice.paid) - Number(prior)));
      const refunded = cashRefund ? Math.min(grand, maxRefund) : 0;
      const returnNo = this.nextNo('sale_return');
      this.run(`INSERT INTO sale_returns (return_no, invoice_id, customer_id, date, subtotal, discount, tax, grand_total, refunded, restock, account_id, reason, user_id)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [returnNo, invoice.id, invoice.customer_id, date, subtotal, discount, tax, grand, refunded, restock ? 1 : 0, refunded > 0 ? account.id : null, reason, payload.user_id || null]);
      const returnId = this.lastId();
      for (const i of prepared) {
        this.run(`INSERT INTO sale_return_items (return_id, invoice_item_id, product_id, code, name, unit, qty, price, discount, cost, line_total)
                  VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [returnId, i.ii.id, i.product_id, i.code, i.name, i.unit, i.qty, i.price, i.discount, i.cost, i.line_total]);
        if (restock) {
          this.run(`INSERT INTO stock_movements (date, product_id, type, qty_in, qty_out, unit_cost, ref_type, ref_id, ref_no, notes, user_id)
                    VALUES (?,?,?,?,0,?,?,?,?,?,?)`,
          [date, i.product_id, 'sale_return', i.qty, i.cost, 'sale_return', returnId, returnNo, `Sale return against ${invoice.invoice_no}`, payload.user_id || null]);
        }
      }
      this.postLedger('customer', invoice.customer_id, { date, ref_type: 'sale_return', ref_id: returnId, ref_no: returnNo, description: `Sale return ${returnNo} against ${invoice.invoice_no}`, credit: grand });
      if (refunded > 0) {
        this.postLedger('customer', invoice.customer_id, { date, ref_type: 'sale_refund', ref_id: returnId, ref_no: returnNo, description: `Refund paid for ${returnNo}`, debit: refunded });
        this.postAccount(account.id, { date, type: 'out', amount: refunded, source_type: 'sale_return', source_id: returnId, description: `Refund for ${returnNo} (${invoice.customer_name})`, user_id: payload.user_id || null });
      }
      return this.getSaleReturn(returnId);
    });
  }

  getSaleReturn(id) {
    const ret = this.one(`SELECT sr.*, c.name AS customer_name, i.invoice_no FROM sale_returns sr
                          JOIN customers c ON c.id = sr.customer_id JOIN invoices i ON i.id = sr.invoice_id WHERE sr.id = ?`, [Number(id)]);
    if (!ret) fail('Sale return not found.');
    const items = this.q('SELECT * FROM sale_return_items WHERE return_id = ? ORDER BY id', [ret.id]);
    return { ...ret, items };
  }

  listSaleReturns({ from = '', to = '', search = '' } = {}) {
    const where = [];
    const params = [];
    const s = text(search, 100);
    if (s) { where.push('(sr.return_no LIKE ? OR i.invoice_no LIKE ? OR c.name LIKE ?)'); const lp = likeParam(s); params.push(lp, lp, lp); }
    if (from) { where.push('sr.date >= ?'); params.push(checkDate(from, 'From date')); }
    if (to) { where.push('sr.date <= ?'); params.push(checkDate(to, 'To date')); }
    return this.q(`SELECT sr.*, c.name AS customer_name, i.invoice_no, u.username AS user_name,
                   (SELECT COUNT(*) FROM sale_return_items x WHERE x.return_id = sr.id) AS item_count
                   FROM sale_returns sr JOIN customers c ON c.id = sr.customer_id JOIN invoices i ON i.id = sr.invoice_id
                   LEFT JOIN users u ON u.id = sr.user_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
                   ORDER BY sr.date DESC, sr.id DESC`, params);
  }

  // ---------------------------------------------------------------- purchases
  createPurchase(payload = {}) {
    return this.tx(() => {
      const date = checkDate(payload.date || today());
      const supplier = this.one('SELECT * FROM suppliers WHERE id = ?', [Number(payload.supplier_id)]);
      if (!supplier) fail('Select a supplier.');
      if (!supplier.active) fail(`Supplier "${supplier.name}" is inactive.`);
      const method = PAYMENT_METHODS.includes(payload.payment_method) ? payload.payment_method : 'Cash';
      const items = Array.isArray(payload.items) ? payload.items : [];
      if (!items.length) fail('Add at least one product to the purchase.');
      if (items.length > 500) fail('A purchase can have at most 500 lines.');
      const taxRate = toNumber(payload.tax_rate ?? 0, 'Tax rate', { min: 0, max: 100 });
      const discount = round2(toNumber(payload.discount ?? 0, 'Discount', { min: 0 }));
      const paid = round2(toNumber(payload.paid ?? 0, 'Paid amount', { min: 0 }));
      if (method === 'Credit' && paid > 0) fail('A credit purchase cannot have a paid amount. Choose Cash, Card or Bank Transfer.');
      if (paid > 0 && !payload.account_id) fail('Select the account that paid the supplier.');
      const account = paid > 0 ? this.accountRow(payload.account_id) : null;
      if (account && !account.active) fail(`Account "${account.name}" is inactive.`);

      const prepared = [];
      const seen = new Set();
      for (const raw of items) {
        const product = this.productRow(Number(raw.product_id));
        if (!product.active) fail(`Product "${product.name}" is inactive.`);
        if (seen.has(product.id)) fail(`"${product.name}" is already in the purchase. Change its quantity instead.`);
        seen.add(product.id);
        const qty = round4(toNumber(raw.qty, `Quantity for ${product.name}`, { min: 0, allowZero: false }));
        if (!product.allow_decimal && !Number.isInteger(qty)) fail(`Quantity for ${product.name} must be a whole number.`);
        const cost = round2(toNumber(raw.cost ?? product.purchase_price, `Cost for ${product.name}`, { min: 0 }));
        prepared.push({ product, qty, cost, line_total: round2(qty * cost) });
      }
      const subtotal = round2(prepared.reduce((s, i) => s + i.line_total, 0));
      if (discount > subtotal) fail('Discount cannot be more than the purchase subtotal.');
      const taxable = round2(subtotal - discount);
      const tax = round2(taxable * taxRate / 100);
      const grand = round2(taxable + tax);
      if (paid > grand + 0.005) fail('Paid amount cannot be more than the grand total.');
      const finalPaid = Math.min(paid, grand);
      const balance = round2(grand - finalPaid);
      const purchaseNo = this.nextNo('purchase');
      this.run(`INSERT INTO purchases (purchase_no, date, supplier_id, user_id, subtotal, discount, tax_rate, tax, grand_total, paid, balance,
                payment_method, account_id, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [purchaseNo, date, supplier.id, payload.user_id || null, subtotal, discount, taxRate, tax, grand, finalPaid, balance, method, finalPaid > 0 ? account.id : null, text(payload.notes, 300)]);
      const purchaseId = this.lastId();
      for (const i of prepared) {
        this.run('INSERT INTO purchase_items (purchase_id, product_id, code, name, unit, qty, cost, line_total) VALUES (?,?,?,?,?,?,?,?)',
          [purchaseId, i.product.id, i.product.code, i.product.name, i.product.unit_abbr, i.qty, i.cost, i.line_total]);
        this.run(`INSERT INTO stock_movements (date, product_id, type, qty_in, qty_out, unit_cost, ref_type, ref_id, ref_no, notes, user_id)
                  VALUES (?,?,?,?,0,?,?,?,?,?,?)`,
        [date, i.product.id, 'purchase', i.qty, i.cost, 'purchase', purchaseId, purchaseNo, `Purchase from ${supplier.name}`, payload.user_id || null]);
        this.run("UPDATE products SET purchase_price = ?, updated_at = datetime('now') WHERE id = ?", [i.cost, i.product.id]);
      }
      this.postLedger('supplier', supplier.id, { date, ref_type: 'purchase', ref_id: purchaseId, ref_no: purchaseNo, description: `Purchase invoice ${purchaseNo}`, credit: grand });
      if (finalPaid > 0) {
        this.postLedger('supplier', supplier.id, { date, ref_type: 'payment', ref_id: purchaseId, ref_no: purchaseNo, description: `Payment made with ${purchaseNo}`, debit: finalPaid });
        this.postAccount(account.id, { date, type: 'out', amount: finalPaid, source_type: 'purchase', source_id: purchaseId, description: `Payment against ${purchaseNo} (${supplier.name})`, user_id: payload.user_id || null });
      }
      return this.getPurchase(purchaseId);
    });
  }

  getPurchase(id) {
    const purchase = this.one(`SELECT p.*, s.code AS supplier_code, s.name AS supplier_name, s.phone AS supplier_phone, s.address AS supplier_address,
                               a.name AS account_name, u.username AS user_name FROM purchases p JOIN suppliers s ON s.id = p.supplier_id
                               LEFT JOIN accounts a ON a.id = p.account_id LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?`, [Number(id)]);
    if (!purchase) fail('Purchase not found.');
    const items = this.q(`SELECT pi.*, (SELECT COALESCE(SUM(pri.qty),0) FROM purchase_return_items pri
                          JOIN purchase_returns pr ON pr.id = pri.return_id WHERE pri.purchase_item_id = pi.id) AS returned_qty
                          FROM purchase_items pi WHERE pi.purchase_id = ? ORDER BY pi.id`, [purchase.id]);
    const ret = this.one('SELECT COALESCE(SUM(grand_total),0) AS total, COALESCE(SUM(refunded),0) AS refunded FROM purchase_returns WHERE purchase_id = ?', [purchase.id]);
    return { ...purchase, items, returned_total: round2(ret.total), refunded_total: round2(ret.refunded) };
  }

  listPurchases({ search = '', from = '', to = '' } = {}) {
    const where = [];
    const params = [];
    const s = text(search, 100);
    if (s) { where.push('(p.purchase_no LIKE ? OR s.name LIKE ? OR s.phone LIKE ?)'); const lp = likeParam(s); params.push(lp, lp, lp); }
    if (from) { where.push('p.date >= ?'); params.push(checkDate(from, 'From date')); }
    if (to) { where.push('p.date <= ?'); params.push(checkDate(to, 'To date')); }
    return this.q(`SELECT p.*, s.name AS supplier_name, s.phone AS supplier_phone, u.username AS user_name,
                   (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS item_count,
                   (SELECT COALESCE(SUM(pr.grand_total),0) FROM purchase_returns pr WHERE pr.purchase_id = p.id) AS returned_total
                   FROM purchases p JOIN suppliers s ON s.id = p.supplier_id LEFT JOIN users u ON u.id = p.user_id
                   ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY p.date DESC, p.id DESC`, params);
  }

  // ---------------------------------------------------------------- purchase returns
  createPurchaseReturn(payload = {}) {
    return this.tx(() => {
      const purchase = this.getPurchase(Number(payload.purchase_id));
      const date = checkDate(payload.date || today());
      const reqItems = Array.isArray(payload.items) ? payload.items : [];
      if (!reqItems.length) fail('Select at least one item to return.');
      const restock = toBool(payload.restock, true);
      const cashRefund = toBool(payload.cash_refund, false);
      const reason = requireText(payload.reason, 'Return reason', 250);
      if (cashRefund && !payload.account_id) fail('Select the account that received the refund.');
      const account = cashRefund ? this.accountRow(payload.account_id) : null;
      if (account && !account.active) fail(`Account "${account.name}" is inactive.`);

      const byId = new Map(purchase.items.map((i) => [Number(i.id), i]));
      const seen = new Set();
      const prepared = [];
      for (const raw of reqItems) {
        const itemId = Number(raw.purchase_item_id);
        const pi = byId.get(itemId);
        if (!pi) fail('A return item does not belong to this purchase.');
        if (seen.has(itemId)) fail(`Duplicate return line for "${pi.name}".`);
        seen.add(itemId);
        const maxQty = round4(Number(pi.qty) - Number(pi.returned_qty));
        const qty = round4(toNumber(raw.qty, `Return quantity for ${pi.name}`, { min: 0, allowZero: false }));
        if (qty > maxQty + 0.00001) fail(`You can return at most ${maxQty} ${pi.unit} of "${pi.name}".`);
        const product = this.productRow(pi.product_id);
        if (!product.allow_decimal && !Number.isInteger(qty)) fail(`Return quantity for ${pi.name} must be a whole number.`);
        if (restock && product.stock + 0.0000001 < qty) fail(`Insufficient stock for "${pi.name}" to send back. Available: ${product.stock} ${product.unit_abbr}. Untick "Put stock back" if the goods have already been used.`);
        const gross = round2(qty * pi.cost);
        const discShare = Number(purchase.subtotal) > 0 ? round2(Number(purchase.discount) * gross / Number(purchase.subtotal)) : 0;
        const taxableBefore = round2(Number(purchase.subtotal) - Number(purchase.discount));
        const taxShare = taxableBefore > 0 ? round2(Number(purchase.tax) * (gross - discShare) / taxableBefore) : 0;
        prepared.push({ pi, product_id: pi.product_id, code: pi.code, name: pi.name, unit: pi.unit, qty, cost: round2(pi.cost), discount: discShare, gross, tax: taxShare, line_total: round2(gross - discShare) });
      }
      const subtotal = round2(prepared.reduce((s, i) => s + i.gross, 0));
      const discount = round2(prepared.reduce((s, i) => s + i.discount, 0));
      const tax = round2(prepared.reduce((s, i) => s + i.tax, 0));
      const grand = round2(prepared.reduce((s, i) => s + i.line_total + i.tax, 0));
      if (grand <= 0) fail('Return total must be more than zero.');
      const prior = this.one('SELECT COALESCE(SUM(refunded),0) AS r FROM purchase_returns WHERE purchase_id = ?', [purchase.id]).r;
      const maxRefund = Math.max(0, round2(Number(purchase.paid) - Number(prior)));
      const refunded = cashRefund ? Math.min(grand, maxRefund) : 0;
      const returnNo = this.nextNo('purchase_return');
      this.run(`INSERT INTO purchase_returns (return_no, purchase_id, supplier_id, date, subtotal, discount, tax, grand_total, refunded, restock, account_id, reason, user_id)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [returnNo, purchase.id, purchase.supplier_id, date, subtotal, discount, tax, grand, refunded, restock ? 1 : 0, refunded > 0 ? account.id : null, reason, payload.user_id || null]);
      const returnId = this.lastId();
      for (const i of prepared) {
        this.run(`INSERT INTO purchase_return_items (return_id, purchase_item_id, product_id, code, name, unit, qty, cost, discount, line_total)
                  VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [returnId, i.pi.id, i.product_id, i.code, i.name, i.unit, i.qty, i.cost, i.discount, i.line_total]);
        if (restock) {
          this.run(`INSERT INTO stock_movements (date, product_id, type, qty_in, qty_out, unit_cost, ref_type, ref_id, ref_no, notes, user_id)
                    VALUES (?,?,?,0,?,?,?,?,?,?,?)`,
          [date, i.product_id, 'purchase_return', i.qty, i.cost, 'purchase_return', returnId, returnNo, `Purchase return against ${purchase.purchase_no}`, payload.user_id || null]);
        }
      }
      this.postLedger('supplier', purchase.supplier_id, { date, ref_type: 'purchase_return', ref_id: returnId, ref_no: returnNo, description: `Purchase return ${returnNo} against ${purchase.purchase_no}`, debit: grand });
      if (refunded > 0) {
        this.postLedger('supplier', purchase.supplier_id, { date, ref_type: 'purchase_refund', ref_id: returnId, ref_no: returnNo, description: `Refund received for ${returnNo}`, credit: refunded });
        this.postAccount(account.id, { date, type: 'in', amount: refunded, source_type: 'purchase_return', source_id: returnId, description: `Refund from ${purchase.supplier_name} for ${returnNo}`, user_id: payload.user_id || null });
      }
      return this.getPurchaseReturn(returnId);
    });
  }

  getPurchaseReturn(id) {
    const ret = this.one(`SELECT pr.*, s.name AS supplier_name, p.purchase_no FROM purchase_returns pr
                          JOIN suppliers s ON s.id = pr.supplier_id JOIN purchases p ON p.id = pr.purchase_id WHERE pr.id = ?`, [Number(id)]);
    if (!ret) fail('Purchase return not found.');
    return { ...ret, items: this.q('SELECT * FROM purchase_return_items WHERE return_id = ? ORDER BY id', [ret.id]) };
  }

  listPurchaseReturns({ from = '', to = '', search = '' } = {}) {
    const where = [];
    const params = [];
    const s = text(search, 100);
    if (s) { where.push('(pr.return_no LIKE ? OR p.purchase_no LIKE ? OR s.name LIKE ?)'); const lp = likeParam(s); params.push(lp, lp, lp); }
    if (from) { where.push('pr.date >= ?'); params.push(checkDate(from, 'From date')); }
    if (to) { where.push('pr.date <= ?'); params.push(checkDate(to, 'To date')); }
    return this.q(`SELECT pr.*, s.name AS supplier_name, p.purchase_no, u.username AS user_name,
                   (SELECT COUNT(*) FROM purchase_return_items x WHERE x.return_id = pr.id) AS item_count
                   FROM purchase_returns pr JOIN suppliers s ON s.id = pr.supplier_id JOIN purchases p ON p.id = pr.purchase_id
                   LEFT JOIN users u ON u.id = pr.user_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
                   ORDER BY pr.date DESC, pr.id DESC`, params);
  }

  // ---------------------------------------------------------------- cash, expenses
  createCashEntry(payload = {}) {
    return this.tx(() => {
      const type = payload.type === 'out' ? 'out' : 'in';
      const purpose = String(payload.purpose || '');
      const allowed = type === 'in' ? ['customer_receipt', 'other_income'] : ['supplier_payment', 'other_payment'];
      if (!allowed.includes(purpose)) fail('Select a valid cash entry type.');
      const date = checkDate(payload.date || today());
      const account = this.accountRow(payload.account_id);
      if (!account.active) fail(`Account "${account.name}" is inactive.`);
      const amount = round2(toNumber(payload.amount, 'Amount', { min: 0, allowZero: false }));
      const method = CASH_METHODS.includes(payload.method) ? payload.method : 'Cash';
      const reference = text(payload.reference, 80);
      const description = text(payload.description, 250);
      let party = null;
      let partyType = '';
      if (purpose === 'customer_receipt' || purpose === 'supplier_payment') {
        partyType = purpose === 'customer_receipt' ? 'customer' : 'supplier';
        party = this.one(`SELECT * FROM ${this.partyTable(partyType)} WHERE id = ?`, [Number(payload.party_id)]);
        if (!party) fail(partyType === 'customer' ? 'Select a customer.' : 'Select a supplier.');
      }
      const voucherNo = this.nextNo(type === 'in' ? 'cash_in' : 'cash_out');
      this.run(`INSERT INTO cash_txns (voucher_no, date, type, purpose, party_type, party_id, account_id, amount, method, reference, description, user_id)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [voucherNo, date, type, purpose, partyType, party ? party.id : null, account.id, amount, method, reference, description, payload.user_id || null]);
      const id = this.lastId();
      if (purpose === 'customer_receipt') {
        this.postLedger('customer', party.id, { date, ref_type: 'receipt', ref_id: id, ref_no: voucherNo, description: description || `Receipt from ${party.name}`, credit: amount });
      } else if (purpose === 'supplier_payment') {
        this.postLedger('supplier', party.id, { date, ref_type: 'payment', ref_id: id, ref_no: voucherNo, description: description || `Payment to ${party.name}`, debit: amount });
      }
      this.postAccount(account.id, { date, type, amount, source_type: 'cash_txn', source_id: id, description: `${voucherNo}${party ? ` - ${party.name}` : ''}${description ? ` - ${description}` : ''}`, user_id: payload.user_id || null });
      return this.getCashEntry(id);
    });
  }

  getCashEntry(id) {
    const row = this.one(`SELECT t.*, a.name AS account_name,
                          CASE WHEN t.party_type = 'customer' THEN (SELECT name FROM customers WHERE id=t.party_id)
                               WHEN t.party_type = 'supplier' THEN (SELECT name FROM suppliers WHERE id=t.party_id) ELSE '' END AS party_name
                          FROM cash_txns t JOIN accounts a ON a.id = t.account_id WHERE t.id = ?`, [Number(id)]);
    if (!row) fail('Cash entry not found.');
    return row;
  }

  listCashBook({ from = '', to = '', type = '' } = {}) {
    const range = checkRange(from, to);
    const params = [range.from, range.to];
    let typeClause = '';
    if (type === 'in' || type === 'out') { typeClause = ' AND t.type = ?'; params.push(type); }
    const cash = this.q(`SELECT t.id, 'cash' AS kind, t.voucher_no, t.date, t.type, t.purpose, t.party_id,
                         CASE WHEN t.party_type = 'customer' THEN (SELECT name FROM customers WHERE id=t.party_id)
                              WHEN t.party_type = 'supplier' THEN (SELECT name FROM suppliers WHERE id=t.party_id) ELSE '' END AS party_name,
                         a.name AS account_name, t.amount, t.method, t.reference, t.description, t.created_at
                         FROM cash_txns t JOIN accounts a ON a.id = t.account_id
                         WHERE t.date >= ? AND t.date <= ?${typeClause}`, params);
    let expenses = [];
    if (type !== 'in') {
      const p2 = [range.from, range.to];
      expenses = this.q(`SELECT e.id, 'expense' AS kind, e.voucher_no, e.date, 'out' AS type, 'expense' AS purpose, NULL AS party_id,
                         e.paid_to AS party_name, a.name AS account_name, e.amount, 'Cash' AS method, e.reference,
                         CASE WHEN e.description <> '' THEN e.category || ' - ' || e.description ELSE e.category END AS description, e.created_at
                         FROM expenses e JOIN accounts a ON a.id = e.account_id WHERE e.date >= ? AND e.date <= ?`, p2);
    }
    return [...cash, ...expenses].sort((a, b) => (a.date === b.date ? (b.id - a.id) : (a.date < b.date ? 1 : -1)));
  }

  createExpense(payload = {}) {
    return this.tx(() => {
      const date = checkDate(payload.date || today());
      const category = requireText(payload.category, 'Expense category', 60);
      const description = text(payload.description, 250);
      const amount = round2(toNumber(payload.amount, 'Amount', { min: 0, allowZero: false }));
      const account = this.accountRow(payload.account_id);
      if (!account.active) fail(`Account "${account.name}" is inactive.`);
      const paidTo = text(payload.paid_to, 100);
      const reference = text(payload.reference, 80);
      const voucherNo = this.nextNo('expense');
      this.run(`INSERT INTO expenses (voucher_no, date, category, description, amount, account_id, paid_to, reference, user_id)
                VALUES (?,?,?,?,?,?,?,?,?)`, [voucherNo, date, category, description, amount, account.id, paidTo, reference, payload.user_id || null]);
      const id = this.lastId();
      this.postAccount(account.id, { date, type: 'out', amount, source_type: 'expense', source_id: id, description: `${voucherNo} - ${category}${description ? ` - ${description}` : ''}`, user_id: payload.user_id || null });
      return this.getExpense(id);
    });
  }

  getExpense(id) {
    const row = this.one('SELECT e.*, a.name AS account_name, u.username AS user_name FROM expenses e JOIN accounts a ON a.id = e.account_id LEFT JOIN users u ON u.id = e.user_id WHERE e.id = ?', [Number(id)]);
    if (!row) fail('Expense not found.');
    return row;
  }

  deleteExpense(id, payload = {}) {
    return this.tx(() => {
      const expense = this.getExpense(id);
      this.postAccount(expense.account_id, { date: today(), type: 'in', amount: expense.amount, source_type: 'expense_reversal', source_id: expense.id, description: `Reversal of ${expense.voucher_no} (${expense.category})`, user_id: payload.user_id || null });
      this.run('DELETE FROM expenses WHERE id = ?', [expense.id]);
      return { ok: true };
    });
  }

  listExpenses({ from = '', to = '', search = '' } = {}) {
    const where = [];
    const params = [];
    const s = text(search, 80);
    if (s) { where.push('(e.voucher_no LIKE ? OR e.category LIKE ? OR e.description LIKE ? OR e.paid_to LIKE ?)'); const lp = likeParam(s); params.push(lp, lp, lp, lp); }
    if (from) { where.push('e.date >= ?'); params.push(checkDate(from, 'From date')); }
    if (to) { where.push('e.date <= ?'); params.push(checkDate(to, 'To date')); }
    return this.q(`SELECT e.*, a.name AS account_name, u.username AS user_name FROM expenses e JOIN accounts a ON a.id = e.account_id
                   LEFT JOIN users u ON u.id = e.user_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY e.date DESC, e.id DESC`, params);
  }

  expenseCategories() {
    return EXPENSE_CATEGORIES;
  }

  // ---------------------------------------------------------------- reports
  salesReport({ from = '', to = '', group = 'day' } = {}) {
    const range = checkRange(from, to);
    const grp = ['day', 'week', 'month'].includes(group) ? group : 'day';
    const invoices = this.q(`SELECT i.*, c.name AS customer_name FROM invoices i JOIN customers c ON c.id = i.customer_id
                             WHERE i.date >= ? AND i.date <= ? AND i.status = 'completed' ORDER BY i.date, i.id`, [range.from, range.to]);
    const returns = this.q(`SELECT sr.*, c.name AS customer_name, i.invoice_no FROM sale_returns sr JOIN customers c ON c.id = sr.customer_id
                            JOIN invoices i ON i.id = sr.invoice_id WHERE sr.date >= ? AND sr.date <= ? ORDER BY sr.date, sr.id`, [range.from, range.to]);
    const map = new Map();
    const row = (period) => {
      if (!map.has(period)) map.set(period, { period, invoices: 0, gross_sales: 0, discounts: 0, returns: 0, net_sales: 0, tax: 0, total_billed: 0, received: 0, credit: 0 });
      return map.get(period);
    };
    for (const inv of invoices) {
      const r = row(periodKey(inv.date, grp));
      r.invoices += 1;
      r.gross_sales = round2(r.gross_sales + Number(inv.subtotal));
      r.discounts = round2(r.discounts + Number(inv.discount));
      r.tax = round2(r.tax + Number(inv.tax));
      r.total_billed = round2(r.total_billed + Number(inv.grand_total));
      r.received = round2(r.received + Number(inv.paid));
      r.credit = round2(r.credit + Number(inv.balance));
    }
    for (const ret of returns) {
      const r = row(periodKey(ret.date, grp));
      const net = round2(Number(ret.grand_total) - Number(ret.tax));
      r.returns = round2(r.returns + net);
      r.tax = round2(r.tax - Number(ret.tax));
      r.total_billed = round2(r.total_billed - Number(ret.grand_total));
    }
    const rows = [...map.values()].sort((a, b) => (a.period < b.period ? -1 : 1)).map((r) => ({ ...r, net_sales: round2(r.gross_sales - r.discounts - r.returns) }));
    const totals = rows.reduce((t, r) => {
      t.invoices += r.invoices;
      for (const key of ['gross_sales', 'discounts', 'returns', 'net_sales', 'tax', 'total_billed', 'received', 'credit']) t[key] = round2(t[key] + r[key]);
      return t;
    }, { invoices: 0, gross_sales: 0, discounts: 0, returns: 0, net_sales: 0, tax: 0, total_billed: 0, received: 0, credit: 0 });
    return { from: range.from, to: range.to, group: grp, rows, totals, invoices, returns };
  }

  purchaseReport({ from = '', to = '' } = {}) {
    const range = checkRange(from, to);
    const purchases = this.q(`SELECT p.*, s.name AS supplier_name FROM purchases p JOIN suppliers s ON s.id = p.supplier_id
                              WHERE p.date >= ? AND p.date <= ? ORDER BY p.date, p.id`, [range.from, range.to]);
    const returns = this.q(`SELECT pr.*, s.name AS supplier_name, p.purchase_no FROM purchase_returns pr JOIN suppliers s ON s.id = pr.supplier_id
                            JOIN purchases p ON p.id = pr.purchase_id WHERE pr.date >= ? AND pr.date <= ? ORDER BY pr.date, pr.id`, [range.from, range.to]);
    const totals = purchases.reduce((t, p) => {
      t.purchases = round2(t.purchases + Number(p.grand_total));
      t.paid = round2(t.paid + Number(p.paid));
      t.balance = round2(t.balance + Number(p.balance));
      t.tax = round2(t.tax + Number(p.tax));
      return t;
    }, { purchases: 0, purchase_returns: 0, net_purchases: 0, paid: 0, balance: 0, tax: 0 });
    totals.purchase_returns = round2(returns.reduce((s, r) => s + Number(r.grand_total), 0));
    totals.net_purchases = round2(totals.purchases - totals.purchase_returns);
    return { from: range.from, to: range.to, purchases, returns, totals };
  }

  expenseReport({ from = '', to = '' } = {}) {
    const range = checkRange(from, to);
    const rows = this.q(`SELECT e.*, a.name AS account_name FROM expenses e JOIN accounts a ON a.id = e.account_id
                         WHERE e.date >= ? AND e.date <= ? ORDER BY e.date, e.id`, [range.from, range.to]);
    const byCategory = new Map();
    for (const r of rows) {
      const e = byCategory.get(r.category) || { category: r.category, count: 0, amount: 0 };
      e.count += 1;
      e.amount = round2(e.amount + Number(r.amount));
      byCategory.set(r.category, e);
    }
    return { from: range.from, to: range.to, rows, by_category: [...byCategory.values()].sort((a, b) => b.amount - a.amount), totals: { amount: round2(rows.reduce((s, r) => s + Number(r.amount), 0)), count: rows.length } };
  }

  profitLoss({ from = '', to = '' } = {}) {
    const range = checkRange(from, to);
    const sale = this.one(`SELECT COALESCE(SUM(subtotal),0) AS gross_sales, COALESCE(SUM(discount),0) AS discounts, COALESCE(SUM(tax),0) AS tax
                           FROM invoices WHERE status='completed' AND date >= ? AND date <= ?`, [range.from, range.to]);
    const saleReturns = this.one(`SELECT COALESCE(SUM(grand_total - tax),0) AS net_returns, COALESCE(SUM(tax),0) AS tax
                                  FROM sale_returns WHERE date >= ? AND date <= ?`, [range.from, range.to]);
    const cogsSales = this.one(`SELECT COALESCE(SUM(ii.qty * ii.cost),0) AS cogs FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
                                WHERE i.status='completed' AND i.date >= ? AND i.date <= ?`, [range.from, range.to]);
    const cogsReturns = this.one(`SELECT COALESCE(SUM(sri.qty * sri.cost),0) AS cogs FROM sale_return_items sri JOIN sale_returns sr ON sr.id = sri.return_id
                                  WHERE sr.restock = 1 AND sr.date >= ? AND sr.date <= ?`, [range.from, range.to]);
    const otherIncome = this.one("SELECT COALESCE(SUM(amount),0) AS s FROM cash_txns WHERE purpose='other_income' AND date >= ? AND date <= ?", [range.from, range.to]);
    const exp = this.one('SELECT COALESCE(SUM(amount),0) AS s FROM expenses WHERE date >= ? AND date <= ?', [range.from, range.to]);
    const grossSales = round2(sale.gross_sales);
    const discounts = round2(sale.discounts);
    const salesReturns = round2(saleReturns.net_returns);
    const netSales = round2(grossSales - discounts - salesReturns);
    const cogs = round2(Number(cogsSales.cogs) - Number(cogsReturns.cogs));
    const grossProfit = round2(netSales - cogs);
    const income = round2(otherIncome.s);
    const expenses = round2(exp.s);
    const netProfit = round2(grossProfit + income - expenses);
    const taxCollected = round2(Number(sale.tax) - Number(saleReturns.tax));
    return {
      from: range.from, to: range.to,
      gross_sales: grossSales, discounts, sales_returns: salesReturns, net_sales: netSales,
      cogs, gross_profit: grossProfit, other_income: income, expenses, net_profit: netProfit,
      tax_collected: taxCollected, gross_margin: netSales > 0 ? round2(grossProfit / netSales * 100) : 0,
      net_margin: netSales > 0 ? round2(netProfit / netSales * 100) : 0,
      lines: [
        { label: 'Gross sales', amount: grossSales, kind: 'income' },
        { label: 'Less: invoice discounts', amount: -discounts, kind: 'deduction' },
        { label: 'Less: sale returns (net of tax)', amount: -salesReturns, kind: 'deduction' },
        { label: 'Net sales', amount: netSales, kind: 'subtotal' },
        { label: 'Less: cost of goods sold', amount: -cogs, kind: 'deduction' },
        { label: 'Gross profit', amount: grossProfit, kind: 'subtotal' },
        { label: 'Add: other income', amount: income, kind: 'income' },
        { label: 'Less: operating expenses', amount: -expenses, kind: 'deduction' },
        { label: 'Net profit', amount: netProfit, kind: 'total' }
      ]
    };
  }

  stockReport({ from = '', to = '' } = {}) {
    const range = checkRange(from, to);
    const products = this.q(`SELECT p.id, p.code, p.barcode, p.name, c.name AS category_name, u.abbreviation AS unit_abbr,
                            p.stock, p.purchase_price, p.sale_price, p.reorder_level, p.active
                            FROM products p JOIN categories c ON c.id=p.category_id JOIN units u ON u.id=p.unit_id ORDER BY p.name`);
    const mv = this.q(`SELECT product_id,
                       COALESCE(SUM(CASE WHEN date < ? THEN qty_in - qty_out ELSE 0 END),0) AS opening,
                       COALESCE(SUM(CASE WHEN date >= ? AND date <= ? THEN qty_in ELSE 0 END),0) AS stock_in,
                       COALESCE(SUM(CASE WHEN date >= ? AND date <= ? THEN qty_out ELSE 0 END),0) AS stock_out
                       FROM stock_movements GROUP BY product_id`, [range.from, range.from, range.to, range.from, range.to]);
    const map = new Map(mv.map((m) => [m.product_id, m]));
    const rows = products.map((p) => {
      const m = map.get(p.id) || { opening: 0, stock_in: 0, stock_out: 0 };
      const opening = round4(Number(m.opening));
      const stockIn = round4(Number(m.stock_in));
      const stockOut = round4(Number(m.stock_out));
      const closing = round4(opening + stockIn - stockOut);
      const active = !!p.active;
      return {
        ...p, active, opening, stock_in: stockIn, stock_out: stockOut, closing,
        opening_value: round2(opening * p.purchase_price), closing_value: round2(closing * p.purchase_price),
        retail_value: round2(closing * p.sale_price),
        low_stock: active && closing <= Number(p.reorder_level)
      };
    });
    const totals = rows.reduce((t, r) => {
      t.products += 1;
      if (r.active) t.active_products += 1;
      if (r.low_stock) t.low_stock += 1;
      t.opening_value = round2(t.opening_value + r.opening_value);
      t.closing_value = round2(t.closing_value + r.closing_value);
      t.retail_value = round2(t.retail_value + r.retail_value);
      return t;
    }, { products: 0, active_products: 0, low_stock: 0, opening_value: 0, closing_value: 0, retail_value: 0 });
    return { from: range.from, to: range.to, rows, totals };
  }

  outstandingReport(type) {
    const rows = this.listOutstanding(type);
    const totals = rows.reduce((t, r) => {
      const b = Number(r.balance);
      if (b > 0) t.receivable_or_payable = round2(t.receivable_or_payable + b);
      else t.advances = round2(t.advances + b);
      t.net = round2(t.net + b);
      return t;
    }, { receivable_or_payable: 0, advances: 0, net: 0 });
    return { party_type: type, rows, totals };
  }

  dashboard() {
    const day = today();
    const monthStart = startOfMonth(day);
    const salesToday = this.salesReport({ from: day, to: day }).totals;
    const salesMonth = this.salesReport({ from: monthStart, to: day }).totals;
    const returnsToday = this.one('SELECT COALESCE(SUM(grand_total),0) AS s FROM sale_returns WHERE date = ?', [day]).s;
    const expensesToday = this.one('SELECT COALESCE(SUM(amount),0) AS s FROM expenses WHERE date = ?', [day]).s;
    const purchasesToday = this.one('SELECT COALESCE(SUM(grand_total),0) AS s FROM purchases WHERE date = ?', [day]).s;
    const accounts = this.q('SELECT id, name, type, balance FROM accounts WHERE active = 1 ORDER BY id');
    const cashTotal = round2(accounts.reduce((s, a) => s + Number(a.balance), 0));
    const customers = this.one('SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END),0) AS receivable, COALESCE(SUM(CASE WHEN balance < 0 THEN balance ELSE 0 END),0) AS advances FROM customers');
    const suppliers = this.one('SELECT COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END),0) AS payable, COALESCE(SUM(CASE WHEN balance < 0 THEN balance ELSE 0 END),0) AS advances FROM suppliers');
    const stock = this.stockReport({});
    const lowStock = this.listProducts({ low_stock: true, include_inactive: false }).slice(0, 8);
    const recentInvoices = this.listInvoices({ status: 'all' }).slice(0, 6);
    const chart = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = addDays(day, -i);
      const t = this.salesReport({ from: d, to: d }).totals;
      chart.push({ date: d, net_sales: t.net_sales, invoices: t.invoices });
    }
    return {
      date: day,
      today: {
        invoices: salesToday.invoices, net_sales: salesToday.net_sales, gross_sales: salesToday.gross_sales, returns: salesToday.returns,
        total_billed: salesToday.total_billed, received: salesToday.received, credit: salesToday.credit,
        returns_docs: round2(returnsToday), expenses: round2(Number(expensesToday)), purchases: round2(Number(purchasesToday))
      },
      month: { net_sales: salesMonth.net_sales, invoices: salesMonth.invoices },
      cash_total: cashTotal, accounts,
      receivable: round2(customers.receivable), customer_advances: round2(customers.advances),
      payable: round2(suppliers.payable), supplier_advances: round2(suppliers.advances),
      stock_value: stock.totals.closing_value, stock_retail_value: stock.totals.retail_value, low_stock_count: stock.totals.low_stock,
      counts: {
        products: this.one('SELECT COUNT(*) AS c FROM products WHERE active=1').c,
        customers: this.one('SELECT COUNT(*) AS c FROM customers WHERE active=1').c,
        suppliers: this.one('SELECT COUNT(*) AS c FROM suppliers WHERE active=1').c
      },
      low_stock: lowStock, recent_invoices: recentInvoices, chart
    };
  }

  report(kind, params = {}) {
    switch (kind) {
      case 'sales': return this.salesReport(params);
      case 'purchases': return this.purchaseReport(params);
      case 'expenses': return this.expenseReport(params);
      case 'profit_loss': return this.profitLoss(params);
      case 'stock': return this.stockReport(params);
      case 'customer_outstanding': return this.outstandingReport('customer');
      case 'supplier_outstanding': return this.outstandingReport('supplier');
      default: fail(`Unknown report: ${kind}`);
    }
  }
}

export function createShop(SQL, initialBytes = null) {
  const db = initialBytes ? new SQL.Database(initialBytes) : new SQL.Database();
  db.run('PRAGMA foreign_keys = ON');
  db.run(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const current = Number((db.exec('SELECT COALESCE(MAX(version),0) AS v FROM schema_migrations')[0]?.values?.[0]?.[0]) || 0);
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    db.run('BEGIN');
    try {
      db.run(migration.sql);
      db.run('INSERT INTO schema_migrations (version, name) VALUES (?, ?)', [migration.version, migration.name]);
      db.run('COMMIT');
    } catch (error) {
      try { db.run('ROLLBACK'); } catch { /* ignore */ }
      db.close();
      throw error;
    }
  }
  db.run('PRAGMA foreign_keys = ON');
  const shop = new Shop(db);
  shop.ensureSeed();
  return shop;
}

export { ALL_PERMISSIONS, PERMISSION_DEFS, APP_VERSION, EXPENSE_CATEGORIES, PAYMENT_METHODS, DEFAULT_SETTINGS };
