// Database structure, migrations, defaults, and permission list.
// Every migration is applied once and recorded in schema_migrations.

export const APP_VERSION = '1.1.0';

export const PERMISSION_DEFS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'pos', label: 'POS / Sale Billing' },
  { key: 'invoices', label: 'Invoice Management' },
  { key: 'sale_returns', label: 'Sale Returns' },
  { key: 'products', label: 'Products' },
  { key: 'categories', label: 'Categories and Units' },
  { key: 'barcodes', label: 'Barcode Management' },
  { key: 'stock', label: 'Stock Management' },
  { key: 'purchases', label: 'Purchase Management' },
  { key: 'purchase_returns', label: 'Purchase Returns' },
  { key: 'customers', label: 'Customers' },
  { key: 'suppliers', label: 'Suppliers' },
  { key: 'ledgers', label: 'Customer and Supplier Ledgers' },
  { key: 'cash', label: 'Cash In / Cash Out' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'accounts', label: 'Accounts' },
  { key: 'reports', label: 'Reports' },
  { key: 'settings', label: 'Shop Settings' },
  { key: 'backup', label: 'Backup and Restore' },
  { key: 'users', label: 'Users and Permissions' },
  { key: 'edit_price', label: 'Change item price in POS' },
  { key: 'discount', label: 'Give discount in POS' },
  { key: 'view_cost', label: 'See cost and profit' },
  { key: 'bookings', label: 'Medicine Bookings' },
  { key: 'orders', label: 'Order Management' },
  { key: 'activity_log', label: 'Employee Activity Log' }
];
export const ALL_PERMISSIONS = PERMISSION_DEFS.map((p) => p.key);

export const DEFAULT_SETTINGS = {
  shop_name: 'AL-SAEED TRADERS',
  shop_city: 'MIANWALI',
  shop_tagline: 'General Store & Wholesale',
  address: 'Main Bazaar, Mianwali, Punjab, Pakistan',
  phone: '0300-0000000',
  email: '',
  ntn: '',
  currency: 'PKR',
  currency_symbol: 'Rs.',
  invoice_prefix: 'INV-',
  purchase_prefix: 'PUR-',
  sale_return_prefix: 'SR-',
  purchase_return_prefix: 'PR-',
  cash_in_prefix: 'CR-',
  cash_out_prefix: 'CP-',
  expense_prefix: 'EXP-',
  transfer_prefix: 'TR-',
  adjustment_prefix: 'ADJ-',
  customer_prefix: 'CUS-',
  supplier_prefix: 'SUP-',
  receipt_footer: 'Thank you for shopping with us!',
  invoice_footer: 'Goods once sold are returnable within 7 days with the original receipt.',
  developer: 'SoftTech Services',
  default_tax_rate: '0',
  low_stock_default: '5',
  thermal_width: '80'
};

export const MIGRATIONS = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'cashier' CHECK (role IN ('admin','manager','cashier','custom')),
  permissions TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE sequences (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE units (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  abbreviation TEXT NOT NULL,
  allow_decimal INTEGER NOT NULL DEFAULT 0 CHECK (allow_decimal IN (0,1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  barcode TEXT UNIQUE,
  name TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  unit_id INTEGER NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
  purchase_price REAL NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  sale_price REAL NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
  wholesale_price REAL NOT NULL DEFAULT 0 CHECK (wholesale_price >= 0),
  tax_rate REAL NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
  stock REAL NOT NULL DEFAULT 0 CHECK (stock >= 0),
  reorder_level REAL NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  opening_balance REAL NOT NULL DEFAULT 0,
  balance REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  opening_balance REAL NOT NULL DEFAULT 0,
  balance REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE ledger_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  party_type TEXT NOT NULL CHECK (party_type IN ('customer','supplier')),
  party_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  ref_type TEXT NOT NULL,
  ref_id INTEGER,
  ref_no TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  debit REAL NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit REAL NOT NULL DEFAULT 0 CHECK (credit >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_ledger_party ON ledger_entries(party_type, party_id, date, id);

CREATE TABLE stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  type TEXT NOT NULL,
  qty_in REAL NOT NULL DEFAULT 0 CHECK (qty_in >= 0),
  qty_out REAL NOT NULL DEFAULT 0 CHECK (qty_out >= 0),
  unit_cost REAL NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  ref_type TEXT NOT NULL DEFAULT '',
  ref_id INTEGER,
  ref_no TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (qty_in = 0 OR qty_out = 0),
  CHECK (qty_in > 0 OR qty_out > 0)
);
CREATE INDEX idx_stock_product ON stock_movements(product_id, date, id);

CREATE TRIGGER trg_stock_guard
BEFORE INSERT ON stock_movements
WHEN (SELECT stock FROM products WHERE id = NEW.product_id) + NEW.qty_in - NEW.qty_out < -0.0000001
BEGIN
  SELECT RAISE(ABORT, 'Insufficient stock');
END;

CREATE TRIGGER trg_stock_after_insert
AFTER INSERT ON stock_movements
BEGIN
  UPDATE products
     SET stock = ROUND(stock + NEW.qty_in - NEW.qty_out, 4),
         updated_at = datetime('now')
   WHERE id = NEW.product_id;
END;

CREATE TABLE invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_no TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax_rate REAL NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
  tax REAL NOT NULL DEFAULT 0 CHECK (tax >= 0),
  grand_total REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL DEFAULT 0 CHECK (paid >= 0),
  balance REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'Cash',
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','void')),
  notes TEXT NOT NULL DEFAULT '',
  void_reason TEXT NOT NULL DEFAULT '',
  voided_at TEXT,
  voided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_invoices_date ON invoices(date, id);
CREATE INDEX idx_invoices_customer ON invoices(customer_id, date);

CREATE TABLE invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  qty REAL NOT NULL CHECK (qty > 0),
  price REAL NOT NULL CHECK (price >= 0),
  discount REAL NOT NULL DEFAULT 0 CHECK (discount >= 0),
  cost REAL NOT NULL DEFAULT 0 CHECK (cost >= 0),
  line_total REAL NOT NULL DEFAULT 0
);
CREATE INDEX idx_invoice_items_invoice ON invoice_items(invoice_id);
CREATE INDEX idx_invoice_items_product ON invoice_items(product_id);

CREATE TABLE sale_returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_no TEXT NOT NULL UNIQUE,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  date TEXT NOT NULL,
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  tax REAL NOT NULL DEFAULT 0,
  grand_total REAL NOT NULL DEFAULT 0,
  refunded REAL NOT NULL DEFAULT 0,
  restock INTEGER NOT NULL DEFAULT 1 CHECK (restock IN (0,1)),
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  reason TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_sale_returns_invoice ON sale_returns(invoice_id);
CREATE INDEX idx_sale_returns_date ON sale_returns(date, id);

CREATE TABLE sale_return_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_id INTEGER NOT NULL REFERENCES sale_returns(id) ON DELETE CASCADE,
  invoice_item_id INTEGER NOT NULL REFERENCES invoice_items(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  qty REAL NOT NULL CHECK (qty > 0),
  price REAL NOT NULL CHECK (price >= 0),
  discount REAL NOT NULL DEFAULT 0,
  cost REAL NOT NULL DEFAULT 0,
  line_total REAL NOT NULL DEFAULT 0
);
CREATE INDEX idx_sale_return_items_return ON sale_return_items(return_id);

CREATE TABLE purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_no TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax_rate REAL NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
  tax REAL NOT NULL DEFAULT 0 CHECK (tax >= 0),
  grand_total REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL DEFAULT 0 CHECK (paid >= 0),
  balance REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'Cash',
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_purchases_date ON purchases(date, id);

CREATE TABLE purchase_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  qty REAL NOT NULL CHECK (qty > 0),
  cost REAL NOT NULL CHECK (cost >= 0),
  line_total REAL NOT NULL DEFAULT 0
);
CREATE INDEX idx_purchase_items_purchase ON purchase_items(purchase_id);

CREATE TABLE purchase_returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_no TEXT NOT NULL UNIQUE,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE RESTRICT,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  date TEXT NOT NULL,
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  tax REAL NOT NULL DEFAULT 0,
  grand_total REAL NOT NULL DEFAULT 0,
  refunded REAL NOT NULL DEFAULT 0,
  restock INTEGER NOT NULL DEFAULT 1 CHECK (restock IN (0,1)),
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  reason TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_purchase_returns_purchase ON purchase_returns(purchase_id);

CREATE TABLE purchase_return_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_id INTEGER NOT NULL REFERENCES purchase_returns(id) ON DELETE CASCADE,
  purchase_item_id INTEGER NOT NULL REFERENCES purchase_items(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  qty REAL NOT NULL CHECK (qty > 0),
  cost REAL NOT NULL CHECK (cost >= 0),
  discount REAL NOT NULL DEFAULT 0,
  line_total REAL NOT NULL DEFAULT 0
);
CREATE INDEX idx_purchase_return_items_return ON purchase_return_items(return_id);

CREATE TABLE accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  type TEXT NOT NULL CHECK (type IN ('cash','bank')),
  account_no TEXT NOT NULL DEFAULT '',
  opening_balance REAL NOT NULL DEFAULT 0,
  balance REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE account_txns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('in','out')),
  amount REAL NOT NULL CHECK (amount > 0),
  source_type TEXT NOT NULL DEFAULT '',
  source_id INTEGER,
  description TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_account_txns_account ON account_txns(account_id, date, id);

CREATE TABLE cash_txns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  voucher_no TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('in','out')),
  purpose TEXT NOT NULL CHECK (purpose IN ('customer_receipt','supplier_payment','other_income','other_payment')),
  party_type TEXT NOT NULL DEFAULT '',
  party_id INTEGER,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  amount REAL NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL DEFAULT 'Cash',
  reference TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_cash_txns_date ON cash_txns(date, id);

CREATE TABLE expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  voucher_no TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL CHECK (amount > 0),
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  paid_to TEXT NOT NULL DEFAULT '',
  reference TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_expenses_date ON expenses(date, id);
`
  },
  {
    version: 2,
    name: 'medicine_business_extension',
    sql: `
ALTER TABLE customers ADD COLUMN town TEXT NOT NULL DEFAULT '';
ALTER TABLE suppliers ADD COLUMN town TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN generic_name TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN manufacturer TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN batch_number TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN manufacturing_date TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN expiry_date TEXT NOT NULL DEFAULT '';
CREATE INDEX idx_customers_town ON customers(town);
CREATE INDEX idx_products_expiry ON products(expiry_date);

CREATE TABLE bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_no TEXT NOT NULL UNIQUE,
  booking_date TEXT NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  customer_town TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Confirmed','Processing','Packed','Dispatched','Delivered','Cancelled')),
  total REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  received_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE booking_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  batch_number TEXT NOT NULL DEFAULT '',
  expiry_date TEXT NOT NULL DEFAULT '',
  qty REAL NOT NULL CHECK(qty > 0),
  rate REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  amount REAL NOT NULL DEFAULT 0
);
CREATE INDEX idx_bookings_date ON bookings(booking_date, id);
CREATE INDEX idx_bookings_customer ON bookings(customer_id, booking_date);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  order_date TEXT NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  customer_town TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','Processing','Dispatched','Delivered','Cancelled')),
  total REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  received_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
  approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  delivered_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  batch_number TEXT NOT NULL DEFAULT '',
  expiry_date TEXT NOT NULL DEFAULT '',
  qty REAL NOT NULL CHECK(qty > 0),
  rate REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  amount REAL NOT NULL DEFAULT 0
);
CREATE INDEX idx_orders_date ON orders(order_date, id);
CREATE INDEX idx_orders_customer ON orders(customer_id, order_date);

CREATE TABLE activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  record_id INTEGER,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_activity_log_created ON activity_log(created_at, id);
`
  }
];
