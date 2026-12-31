export const HUBS = {
  entry: {
    label: 'ENTRY',
    sub: 'Daily counter work: sales, purchases, receipts and payments',
    groups: [
      { title: 'Medicine Booking & Orders', tone: 'gold', items: [
        { label: 'Medicine Bookings & Orders', route: 'bookings', perm: 'bookings', note: 'Track who took and received orders' }
      ] },
      { title: 'Sale Invoice', tone: 'gold', items: [
        { label: 'POS / Sale Invoice', route: 'pos', perm: 'pos', note: 'Bill a customer' },
        { label: 'Duplicate Invoice', route: 'invoices', perm: 'invoices', note: 'Reprint a bill' },
        { label: 'Availability / Stock Lookup', route: 'stock', params: { tab: 'overview' }, perm: 'stock', note: 'Check stock' },
        { label: 'Sale Return / Change', route: 'sale-returns', perm: 'sale_returns', note: 'Take goods back' }
      ] },
      { title: 'Purchase Invoice', tone: 'gold', items: [
        { label: 'Purchase Invoice', route: 'purchases', perm: 'purchases', note: 'Receive stock' },
        { label: 'Purchase Return', route: 'purchase-returns', perm: 'purchase_returns', note: 'Send goods back' }
      ] },
      { title: 'Cash Received', tone: 'gold', items: [
        { label: 'From Customer', route: 'cash-in', params: { purpose: 'customer_receipt' }, perm: 'cash', note: 'Customer receipt' },
        { label: 'Other Income', route: 'cash-in', params: { purpose: 'other_income' }, perm: 'cash', note: 'Misc. received' },
        { label: 'Customer Ledger', route: 'customer-ledger', perm: 'ledgers', note: 'See who owes' }
      ] },
      { title: 'Cash Paid', tone: 'gold', items: [
        { label: 'To Supplier', route: 'cash-out', params: { purpose: 'supplier_payment' }, perm: 'cash', note: 'Supplier payment' },
        { label: 'Expenditure / Expense', route: 'expenses', perm: 'expenses', note: 'Shop expenses' },
        { label: 'Supplier Ledger', route: 'supplier-ledger', perm: 'ledgers', note: 'See what we owe' }
      ] }
    ]
  },
  edit: {
    label: 'EDIT',
    sub: 'Invoice changes, master records and stock correction',
    groups: [
      { title: 'Sale Invoice', tone: 'gold', items: [
        { label: 'Invoice Management', route: 'invoices', perm: 'invoices', note: 'Find, print, void' },
        { label: 'Sale Return / Change', route: 'sale-returns', perm: 'sale_returns', note: 'Return items' },
        { label: 'POS / Sale Invoice', route: 'pos', perm: 'pos', note: 'New bill' }
      ] },
      { title: 'Purchase & Stock', tone: 'gold', items: [
        { label: 'Purchase Management', route: 'purchases', perm: 'purchases', note: 'Purchases and returns' },
        { label: 'Stock Management', route: 'stock', perm: 'stock', note: 'Stock, adjustments, history' },
        { label: 'Barcode Management', route: 'barcodes', perm: 'barcodes', note: 'Print barcode labels' }
      ] },
      { title: 'Products & Parties', tone: 'gold', items: [
        { label: 'Product Management', route: 'products', perm: 'products', note: 'Items and prices' },
        { label: 'Categories & Units', route: 'categories', perm: 'categories', note: 'Groups and measures' },
        { label: 'Customers', route: 'customers', perm: 'customers', note: 'Customer accounts' },
        { label: 'Suppliers', route: 'suppliers', perm: 'suppliers', note: 'Supplier accounts' }
      ] }
    ]
  },
  masters: {
    label: 'MASTERS',
    sub: 'Records, prices, parties, accounts and expense heads',
    groups: [
      { title: 'Catalogue', tone: 'gold', items: [
        { label: 'Product Management', route: 'products', perm: 'products' },
        { label: 'Categories & Units', route: 'categories', perm: 'categories' },
        { label: 'Barcode Management', route: 'barcodes', perm: 'barcodes' }
      ] },
      { title: 'Parties', tone: 'gold', items: [
        { label: 'Customer Management', route: 'customers', perm: 'customers' },
        { label: 'Supplier Management', route: 'suppliers', perm: 'suppliers' },
        { label: 'Customer Ledger', route: 'customer-ledger', perm: 'ledgers' },
        { label: 'Supplier Ledger', route: 'supplier-ledger', perm: 'ledgers' }
      ] },
      { title: 'Cash & Accounts', tone: 'gold', items: [
        { label: 'Cash In / Cash Out', route: 'cash-in', perm: 'cash' },
        { label: 'Expenses Management', route: 'expenses', perm: 'expenses' },
        { label: 'Accounts Management', route: 'accounts', perm: 'accounts' }
      ] }
    ]
  },
  reports: {
    label: 'REPORTS',
    sub: 'Sales, purchases, expenses, profit, stock and outstanding balances',
    groups: [
      { title: 'Sales Reports', tone: 'gold', items: [
        { label: 'Daily Sales Report', route: 'reports', params: { report: 'sales', group: 'day' }, perm: 'reports' },
        { label: 'Weekly Sales Report', route: 'reports', params: { report: 'sales', group: 'week' }, perm: 'reports' },
        { label: 'Monthly Sales Report', route: 'reports', params: { report: 'sales', group: 'month' }, perm: 'reports' }
      ] },
      { title: 'Profit & Purchase', tone: 'gold', items: [
        { label: 'Profit & Loss Report', route: 'reports', params: { report: 'profit_loss' }, perm: 'reports' },
        { label: 'Purchase Report', route: 'reports', params: { report: 'purchases' }, perm: 'reports' },
        { label: 'Expenses Report', route: 'reports', params: { report: 'expenses' }, perm: 'reports' }
      ] },
      { title: 'Outstanding', tone: 'gold', items: [
        { label: 'Customer Outstanding', route: 'reports', params: { report: 'customer_outstanding' }, perm: 'reports' },
        { label: 'Supplier Outstanding', route: 'reports', params: { report: 'supplier_outstanding' }, perm: 'reports' }
      ] },
      { title: 'Stock Reports', tone: 'gold', items: [
        { label: 'Stock Report & Valuation', route: 'reports', params: { report: 'stock' }, perm: 'reports' },
        { label: 'Low Stock Alert', route: 'reports', params: { report: 'stock', lowOnly: true }, perm: 'reports' }
      ] }
    ]
  },
  utilities: {
    label: 'UTILITIES',
    sub: 'Shop setup, users, backup and system tools',
    groups: [
      { title: 'Shop Setup', tone: 'gold', items: [
        { label: 'Dashboard / Day Summary', route: 'dashboard', perm: 'dashboard' },
        { label: 'Shop Settings', route: 'settings', perm: 'settings' },
        { label: 'Users & Permissions', route: 'users', perm: 'users' },
        { label: 'Employee Activity Log', route: 'activity-log', perm: 'activity_log' }
      ] },
      { title: 'Data Safety', tone: 'gold', items: [
        { label: 'Backup & Restore', route: 'backup', perm: 'backup' },
        { label: 'Invoice Management', route: 'invoices', perm: 'invoices' }
      ] },
      { title: 'Session', tone: 'gold', items: [
        { label: 'Change User / Logout', action: 'logout' },
        { label: 'Close ShopPOS', action: 'exit' }
      ] }
    ]
  }
};

export const PAGE_TITLES = {
  dashboard: 'Dashboard',
  pos: 'POS / Sale Invoice',
  invoices: 'Invoice Management',
  'sale-returns': 'Sale Returns',
  purchases: 'Purchase Management',
  'purchase-returns': 'Purchase Returns',
  products: 'Product Management',
  categories: 'Categories & Units',
  barcodes: 'Barcode Management',
  stock: 'Stock Management',
  customers: 'Customer Management',
  suppliers: 'Supplier Management',
  'customer-ledger': 'Customer Ledger',
  'supplier-ledger': 'Supplier Ledger',
  'cash-in': 'Cash In',
  'cash-out': 'Cash Out',
  expenses: 'Expenses Management',
  accounts: 'Accounts Management',
  reports: 'Reports',
  settings: 'Shop Settings',
  backup: 'Backup & Restore',
  users: 'Users & Permissions',
  bookings: 'Medicine Bookings & Orders',
  'activity-log': 'Employee Activity Log'
};

export const ROUTE_PERMISSIONS = {
  dashboard: 'dashboard', pos: 'pos', invoices: 'invoices', 'sale-returns': 'sale_returns',
  purchases: 'purchases', 'purchase-returns': 'purchase_returns', products: 'products', categories: 'categories',
  barcodes: 'barcodes', stock: 'stock', customers: 'customers', suppliers: 'suppliers',
  'customer-ledger': 'ledgers', 'supplier-ledger': 'ledgers', 'cash-in': 'cash', 'cash-out': 'cash',
  expenses: 'expenses', accounts: 'accounts', reports: 'reports', settings: 'settings', backup: 'backup', users: 'users', bookings: 'bookings', 'activity-log': 'activity_log'
};
