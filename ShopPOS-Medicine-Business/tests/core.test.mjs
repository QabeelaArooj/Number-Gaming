import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadSqlJs } from '../core/node-runtime.mjs';
import { createShop, ALL_PERMISSIONS } from '../core/shop.mjs';

let SQL;
before(async () => { SQL = await loadSqlJs(); });

function fresh() {
  return createShop(SQL);
}

function refs(shop) {
  const categories = shop.listCategories();
  const units = shop.listUnits();
  return {
    grocery: categories.find((c) => c.name === 'Grocery').id,
    pcs: units.find((u) => u.abbreviation === 'pcs').id,
    kg: units.find((u) => u.abbreviation === 'kg').id
  };
}

function addProduct(shop, { code, name = code, purchase = 100, sale = 150, opening = 0, unit, saleUnit = false } = {}) {
  const r = refs(shop);
  return shop.saveProduct({
    code, name, category_id: r.grocery, unit_id: unit || (saleUnit ? r.kg : r.pcs),
    purchase_price: purchase, sale_price: sale, wholesale_price: sale, opening_stock: opening, reorder_level: 5, active: true
  });
}

function account(shop, name = 'Cash in Hand') {
  return shop.listAccounts().find((a) => a.name === name);
}

test('first run: seed data, login, permissions and user management', () => {
  const shop = fresh();
  const info = shop.getPublicInfo();
  assert.equal(info.shop_name, 'AL-SAEED TRADERS');
  assert.equal(info.shop_city, 'MIANWALI');
  assert.equal(shop.q('PRAGMA foreign_keys')[0].foreign_keys, 1);
  assert.deepEqual(shop.q('SELECT version FROM schema_migrations').map((r) => r.version), [1]);

  const admin = shop.login('admin', 'admin123');
  assert.equal(admin.role, 'admin');
  assert.equal(admin.username, 'admin');
  assert.deepEqual(admin.permissions.sort(), [...ALL_PERMISSIONS].sort());
  assert.throws(() => shop.login('admin', 'wrong'), /Invalid username or password/);
  assert.throws(() => shop.login('nobody', 'admin123'), /Invalid username or password/);

  assert.equal(shop.listCategories().length, 8);
  assert.equal(shop.listUnits().length, 9);
  assert.equal(shop.listProducts().length, 14);
  assert.equal(shop.listAccounts().length, 2);
  assert.ok(shop.listProducts().every((p) => Number(p.stock) === 0));
  const walkIn = shop.listParties('customer').find((c) => c.code === 'WALK-IN');
  assert.ok(walkIn, 'Walk-in Customer must be seeded');
  assert.equal(shop.listParties('supplier').length, 0);

  const cashier = shop.saveUser({ username: 'Bilal', full_name: 'Bilal Khan', role: 'cashier', password: 'pass1234', permissions: ['pos', 'products', 'not-real'] });
  assert.equal(cashier.username, 'bilal');
  assert.deepEqual(cashier.permissions, ['pos', 'products']);
  assert.equal(shop.login('bilal', 'pass1234').full_name, 'Bilal Khan');
  assert.throws(() => shop.saveUser({ username: 'BILAL', full_name: 'Duplicate', role: 'cashier', password: 'pass1234' }), /already in use/);
  assert.throws(() => shop.saveUser({ username: 'short', full_name: 'Short', role: 'cashier', password: '123' }), /at least 4/);

  shop.saveUser({ ...cashier, active: false });
  assert.throws(() => shop.login('bilal', 'pass1234'), /disabled/);

  assert.throws(() => shop.saveUser({ ...admin, active: false }), /At least one active administrator/);
  shop.saveUser({ ...admin, password: 'newadmin456' });
  assert.throws(() => shop.login('admin', 'admin123'), /Invalid username or password/);
  assert.equal(shop.login('admin', 'newadmin456').role, 'admin');
  shop.close();
});

test('products, barcodes, opening stock and stock adjustments', () => {
  const shop = fresh();
  const r = refs(shop);

  assert.throws(() => addProduct(shop, { code: 'T-1', opening: 1.5 }), /whole number/);
  assert.throws(() => shop.saveProduct({ code: 'T-1', name: 'Bad category', category_id: 9999, unit_id: r.pcs, purchase_price: 1, sale_price: 2 }), /category/);
  assert.throws(() => shop.saveProduct({ code: 'T-1', name: 'Negative', category_id: r.grocery, unit_id: r.pcs, purchase_price: -5, sale_price: 10 }), /at least 0/);
  assert.throws(() => shop.saveProduct({ code: 'T-1', name: '', category_id: r.grocery, unit_id: r.pcs, purchase_price: 1, sale_price: 2 }), /name is required/);

  const product = addProduct(shop, { code: 'T-1', name: 'Test Sugar', opening: 10, purchase: 100, sale: 150 });
  assert.equal(Number(product.stock), 10);
  assert.match(product.barcode, /^\d{13}$/);
  assert.equal(Number(product.stock), 10);
  const moves = shop.listStockMovements({ product_id: product.id });
  assert.equal(moves.length, 1);
  assert.equal(moves[0].type, 'opening');
  assert.equal(Number(moves[0].qty_in), 10);

  assert.throws(() => addProduct(shop, { code: 'T-1' }), /code .* already used/);
  assert.throws(() => shop.saveProduct({ code: 'T-3', name: 'Same barcode', barcode: product.barcode, category_id: r.grocery, unit_id: r.pcs, purchase_price: 1, sale_price: 2 }), /Barcode .* already used/);

  const decimalProduct = addProduct(shop, { code: 'T-KG', saleUnit: true, opening: 2.5 });
  assert.equal(Number(decimalProduct.stock), 2.5);

  const adjIn = shop.adjustStock({ product_id: product.id, type: 'adjustment_in', qty: 5, reason: 'Found extra stock' });
  assert.equal(adjIn.type, 'adjustment_in');
  assert.equal(Number(shop.getProduct(product.id).stock), 15);
  shop.adjustStock({ product_id: product.id, type: 'damage', qty: 3, reason: 'Damaged bags' });
  assert.equal(Number(shop.getProduct(product.id).stock), 12);
  assert.throws(() => shop.adjustStock({ product_id: product.id, type: 'expiry', qty: 100, reason: 'Too many' }), /Insufficient stock/);
  assert.equal(Number(shop.getProduct(product.id).stock), 12);
  assert.throws(() => shop.adjustStock({ product_id: product.id, type: 'damage', qty: 1, reason: '' }), /Reason is required/);

  assert.throws(() => shop.deleteProduct(product.id), /has stock movements/);
  const unused = addProduct(shop, { code: 'T-DEL' });
  shop.deleteProduct(unused.id);
  assert.throws(() => shop.getProduct(unused.id), /not found/);
  shop.close();
});

test('purchase cycle: stock, supplier ledger, returns, payments and reports', () => {
  const shop = fresh();
  const supplier = shop.saveParty('supplier', { name: 'Metro Wholesale', phone: '0300-1234567', address: 'Lahore' });
  assert.equal(supplier.code, 'SUP-000001');
  assert.equal(supplier.balance, 0);
  const product = addProduct(shop, { code: 'P-1', name: 'Flour Bag', purchase: 100, sale: 150 });
  const cash = account(shop);

  // Credit purchase: 20 x 100 = 2000, discount 100, tax 5% on 1900 = 95, grand 1995.
  const p1 = shop.createPurchase({
    supplier_id: supplier.id, items: [{ product_id: product.id, qty: 20, cost: 100 }],
    discount: 100, tax_rate: 5, paid: 0, payment_method: 'Credit'
  });
  assert.equal(p1.purchase_no, 'PUR-000001');
  assert.equal(p1.subtotal, 2000);
  assert.equal(p1.tax, 95);
  assert.equal(p1.grand_total, 1995);
  assert.equal(p1.balance, 1995);
  assert.equal(p1.paid, 0);
  assert.equal(Number(shop.getProduct(product.id).stock), 20);
  assert.equal(Number(shop.getProduct(product.id).purchase_price), 100);
  assert.equal(Number(shop.listParties('supplier').find((s) => s.id === supplier.id).balance), 1995);
  assert.equal(Number(account(shop).balance), 0);

  // Second purchase: 10 x 90 = 900, paid 500 cash, 400 remains payable.
  const p2 = shop.createPurchase({
    supplier_id: supplier.id, items: [{ product_id: product.id, qty: 10, cost: 90 }],
    paid: 500, payment_method: 'Cash', account_id: cash.id
  });
  assert.equal(p2.purchase_no, 'PUR-000002');
  assert.equal(p2.balance, 400);
  assert.equal(Number(shop.getProduct(product.id).stock), 30);
  assert.equal(Number(shop.getProduct(product.id).purchase_price), 90);
  assert.equal(Number(account(shop).balance), -500);
  const supplierBalance = Number(shop.listParties('supplier')[0].balance);
  assert.equal(supplierBalance, 2395);

  // Return 5 of the first purchase, unpaid: value 500 - discount 25 + tax 23.75 = 498.75.
  const pr = shop.createPurchaseReturn({
    purchase_id: p1.id, items: [{ purchase_item_id: p1.items[0].id, qty: 5 }],
    restock: true, cash_refund: false, reason: 'Damaged cartons'
  });
  assert.equal(pr.return_no, 'PR-000001');
  assert.equal(pr.subtotal, 500);
  assert.equal(pr.discount, 25);
  assert.equal(pr.tax, 23.75);
  assert.equal(pr.grand_total, 498.75);
  assert.equal(pr.refunded, 0);
  assert.equal(Number(shop.getProduct(product.id).stock), 25);
  const afterReturn = Number(shop.listParties('supplier')[0].balance);
  assert.equal(afterReturn, 1896.25);
  assert.equal(Number(account(shop).balance), -500);

  assert.throws(() => shop.createPurchaseReturn({
    purchase_id: p1.id, items: [{ purchase_item_id: p1.items[0].id, qty: 16 }], reason: 'Too many'
  }), /at most 15/);

  // Supplier payment.
  const pay = shop.createCashEntry({
    type: 'out', purpose: 'supplier_payment', party_id: supplier.id, account_id: cash.id,
    amount: 1000, method: 'Cash', reference: 'PAY-1', description: 'Part payment'
  });
  assert.equal(pay.voucher_no, 'CP-000001');
  assert.equal(Number(shop.listParties('supplier')[0].balance), 896.25);
  assert.equal(Number(account(shop).balance), -1500);

  // Cash refund on a paid purchase return can never exceed the amount paid.
  const refundReturn = shop.createPurchaseReturn({
    purchase_id: p2.id, items: [{ purchase_item_id: p2.items[0].id, qty: 2 }],
    restock: true, cash_refund: true, account_id: cash.id, reason: 'Returned for refund'
  });
  assert.equal(refundReturn.grand_total, 180);
  assert.equal(refundReturn.refunded, 180);
  assert.equal(Number(account(shop).balance), -1320);
  assert.equal(Number(shop.getProduct(product.id).stock), 23);

  const prReport = shop.purchaseReport({});
  assert.equal(prReport.totals.purchases, 2895);
  assert.equal(prReport.totals.purchase_returns, 678.75);
  assert.equal(prReport.totals.net_purchases, 2216.25);

  const ledger = shop.getLedger('supplier', supplier.id, {});
  assert.equal(ledger.totals.closing, Number(shop.listParties('supplier')[0].balance));
  assert.ok(ledger.rows.length >= 5);

  assert.throws(() => shop.deleteParty('supplier', supplier.id), /has transactions/);
  assert.throws(() => shop.deleteProduct(product.id), /because it has/);

  const inactive = shop.saveProduct({ ...shop.getProduct(product.id), active: false });
  assert.equal(inactive.active, false);
  assert.throws(() => shop.createPurchase({ supplier_id: supplier.id, items: [{ product_id: product.id, qty: 1 }] }), /inactive/);
  shop.close();
});

test('sales cycle: totals, stock, ledgers, returns, void and reports', () => {
  const shop = fresh();
  const walkIn = shop.listParties('customer').find((c) => c.code === 'WALK-IN');
  const ali = shop.saveParty('customer', { name: 'Ali Traders', phone: '0301-1111111' });
  assert.equal(ali.code, 'CUS-000001');
  const product = addProduct(shop, { code: 'S-1', name: 'Sugar Pack', purchase: 100, sale: 150, opening: 10 });
  const cash = account(shop);

  // Sale 1: cash. 2 x 150 = 300, line discount 10, invoice discount 20 -> 270, tax 10% = 27, grand 297.
  const s1 = shop.createSale({
    customer_id: walkIn.id, items: [{ product_id: product.id, qty: 2, price: 150, discount: 10 }],
    discount: 20, tax_rate: 10, paid: 297, payment_method: 'Cash', account_id: cash.id, notes: 'First bill'
  });
  assert.equal(s1.invoice_no, 'INV-000001');
  assert.equal(s1.subtotal, 290);
  assert.equal(s1.tax, 27);
  assert.equal(s1.grand_total, 297);
  assert.equal(s1.balance, 0);
  assert.equal(s1.status, 'completed');
  assert.equal(s1.items[0].returned_qty, 0);
  assert.equal(Number(shop.getProduct(product.id).stock), 8);
  assert.equal(Number(account(shop).balance), 297);
  assert.equal(Number(shop.listParties('customer').find((c) => c.id === walkIn.id).balance), 0);

  // Sale 2: credit sale to Ali, one unit.
  const s2 = shop.createSale({
    customer_id: ali.id, items: [{ product_id: product.id, qty: 1, price: 150 }],
    paid: 0, payment_method: 'Credit', notes: 'Credit bill'
  });
  assert.equal(s2.invoice_no, 'INV-000002');
  assert.equal(s2.grand_total, 150);
  assert.equal(s2.balance, 150);
  assert.equal(Number(shop.getProduct(product.id).stock), 7);
  assert.equal(Number(account(shop).balance), 297);
  const aliAfterCredit = Number(shop.listParties('customer').find((c) => c.id === ali.id).balance);
  assert.equal(aliAfterCredit, 150);

  // Sale 3: 2 units, partial payment 100 cash.
  const s3 = shop.createSale({
    customer_id: ali.id, items: [{ product_id: product.id, qty: 2, price: 150 }],
    paid: 100, payment_method: 'Cash', account_id: cash.id
  });
  assert.equal(s3.invoice_no, 'INV-000003');
  assert.equal(s3.grand_total, 300);
  assert.equal(s3.balance, 200);
  assert.equal(Number(shop.getProduct(product.id).stock), 5);
  assert.equal(Number(account(shop).balance), 397);
  assert.equal(Number(shop.listParties('customer').find((c) => c.id === ali.id).balance), 350);

  // Invalid sales must fail cleanly and must not consume invoice numbers.
  const before = { invoices: shop.listInvoices({}).length, stock: Number(shop.getProduct(product.id).stock), cash: Number(account(shop).balance) };
  assert.throws(() => shop.createSale({ customer_id: ali.id, items: [{ product_id: product.id, qty: 100 }], paid: 0, payment_method: 'Credit' }), /Insufficient stock/);
  assert.throws(() => shop.createSale({ customer_id: ali.id, items: [] }), /at least one product/);
  assert.throws(() => shop.createSale({ customer_id: 9999, items: [{ product_id: product.id, qty: 1 }] }), /Select a customer/);
  assert.throws(() => shop.createSale({ customer_id: ali.id, items: [{ product_id: product.id, qty: 1 }], discount: 9999 }), /Discount cannot be more/);
  assert.throws(() => shop.createSale({ customer_id: ali.id, items: [{ product_id: product.id, qty: 1 }], paid: 1000, payment_method: 'Credit' }), /credit sale cannot have a paid amount/);
  assert.throws(() => shop.createSale({ customer_id: ali.id, items: [{ product_id: product.id, qty: 1 }], paid: 1000, payment_method: 'Cash', account_id: cash.id }), /cannot be more than the grand total/);
  assert.throws(() => shop.createSale({ customer_id: ali.id, items: [{ product_id: product.id, qty: 1.5 }] }), /whole number/);
  assert.equal(shop.listInvoices({}).length, before.invoices);
  assert.equal(Number(shop.getProduct(product.id).stock), before.stock);
  assert.equal(Number(account(shop).balance), before.cash);

  // Sale return 1: one unit from sale 3, put back in stock, cash refund capped at amount paid (100 of 150).
  const sr1 = shop.createSaleReturn({
    invoice_id: s3.id, items: [{ invoice_item_id: s3.items[0].id, qty: 1 }],
    restock: true, cash_refund: true, account_id: cash.id, reason: 'Customer changed mind'
  });
  assert.equal(sr1.return_no, 'SR-000001');
  assert.equal(sr1.grand_total, 150);
  assert.equal(sr1.refunded, 100);
  assert.equal(Number(shop.getProduct(product.id).stock), 6);
  assert.equal(Number(account(shop).balance), 297);
  assert.equal(Number(shop.listParties('customer').find((c) => c.id === ali.id).balance), 300);

  // Sale return 2: one more unit, no cash left to refund, so it becomes customer credit.
  const sr2 = shop.createSaleReturn({
    invoice_id: s3.id, items: [{ invoice_item_id: s3.items[0].id, qty: 1 }],
    restock: true, cash_refund: true, account_id: cash.id, reason: 'Second return'
  });
  assert.equal(sr2.return_no, 'SR-000002');
  assert.equal(sr2.grand_total, 150);
  assert.equal(sr2.refunded, 0);
  assert.equal(Number(shop.getProduct(product.id).stock), 7);
  assert.equal(Number(account(shop).balance), 297);
  assert.equal(Number(shop.listParties('customer').find((c) => c.id === ali.id).balance), 150);

  assert.throws(() => shop.createSaleReturn({
    invoice_id: s3.id, items: [{ invoice_item_id: s3.items[0].id, qty: 1 }], reason: 'Too many'
  }), /at most 0/);
  assert.throws(() => shop.createSaleReturn({
    invoice_id: s3.id, items: [{ invoice_item_id: s3.items[0].id, qty: 0.5 }], reason: 'Bad qty'
  }), /whole number|at most/);

  // Void sale 1: stock comes back and the cash receipt is reversed.
  assert.throws(() => shop.voidInvoice(s1.id, { reason: '' }), /reason is required/);
  const voided = shop.voidInvoice(s1.id, { reason: 'Wrong customer' });
  assert.equal(voided.status, 'void');
  assert.equal(voided.void_reason, 'Wrong customer');
  assert.equal(Number(shop.getProduct(product.id).stock), 9);
  assert.equal(Number(account(shop).balance), 0);
  assert.throws(() => shop.voidInvoice(s1.id, { reason: 'Again' }), /already void/);
  assert.throws(() => shop.createSaleReturn({
    invoice_id: s1.id, items: [{ invoice_item_id: s1.items[0].id, qty: 1 }], reason: 'Return void bill'
  }), /Only completed invoices/);
  assert.throws(() => shop.voidInvoice(s3.id, { reason: 'Has returns' }), /has sale returns/);

  // Invoice numbers are still unique and sequential.
  const numbers = shop.listInvoices({}).map((i) => i.invoice_no);
  assert.deepEqual(numbers.sort(), ['INV-000001', 'INV-000002', 'INV-000003']);
  assert.equal(new Set(numbers).size, 3);
  const s4 = shop.createSale({ customer_id: walkIn.id, items: [{ product_id: product.id, qty: 1, price: 150 }], paid: 150, payment_method: 'Cash', account_id: cash.id });
  assert.equal(s4.invoice_no, 'INV-000004');
  assert.equal(Number(shop.getProduct(product.id).stock), 8);

  // Reports: completed sales only, net of returns and discounts.
  const sales = shop.salesReport({});
  assert.equal(sales.totals.invoices, 3); // s2, s3, s4
  assert.equal(sales.totals.gross_sales, 600); // 150 + 300 + 150
  assert.equal(sales.totals.returns, 300);
  assert.equal(sales.totals.net_sales, 300);
  assert.equal(sales.totals.received, 250); // s3 paid 100 + s4 paid 150
  assert.equal(sales.totals.credit, 350); // s2 150 + s3 200
  assert.equal(shop.report('sales', { group: 'month' }).totals.net_sales, 300);
  assert.throws(() => shop.report('nope'), /Unknown report/);

  const ledger = shop.getLedger('customer', ali.id, {});
  assert.equal(ledger.totals.closing, 150);
  assert.equal(shop.getLedger('customer', walkIn.id, {}).totals.closing, 0);
  shop.close();
});

test('cash book, expenses, transfers, profit & loss and dashboard', () => {
  const shop = fresh();
  const walkIn = shop.listParties('customer').find((c) => c.code === 'WALK-IN');
  const product = addProduct(shop, { code: 'C-1', name: 'Cash Item', purchase: 100, sale: 200, opening: 5 });
  const cash = account(shop);
  const bank = account(shop, 'Bank Account');

  shop.createSale({ customer_id: walkIn.id, items: [{ product_id: product.id, qty: 2, price: 200 }], paid: 400, payment_method: 'Cash', account_id: cash.id });

  const receipt = shop.createCashEntry({
    type: 'in', purpose: 'other_income', account_id: cash.id, amount: 120, method: 'Cash', description: 'Commission received'
  });
  assert.equal(receipt.voucher_no, 'CR-000001');
  assert.throws(() => shop.createCashEntry({ type: 'in', purpose: 'supplier_payment', account_id: cash.id, amount: 10 }), /valid cash entry type/);
  assert.throws(() => shop.createCashEntry({ type: 'out', purpose: 'supplier_payment', account_id: cash.id, amount: 10 }), /valid cash entry type|Select a supplier/);
  assert.throws(() => shop.createCashEntry({ type: 'in', purpose: 'other_income', account_id: cash.id, amount: 0 }), /must not be zero/);

  const expense = shop.createExpense({ category: 'Rent', description: 'Shop rent', amount: 50, account_id: cash.id, paid_to: 'Landlord', reference: 'R-1' });
  assert.equal(expense.voucher_no, 'EXP-000001');
  const secondExpense = shop.createExpense({ category: 'Utilities', description: 'Electric bill', amount: 20, account_id: cash.id });
  assert.equal(secondExpense.voucher_no, 'EXP-000002');

  // Cash book filters must work for cash receipts and payments (regression for ambiguous "type" column).
  const inList = shop.listCashBook({ type: 'in' });
  assert.equal(inList.length, 1);
  assert.equal(inList[0].voucher_no, 'CR-000001');
  assert.equal(Number(inList[0].amount), 120);
  const outList = shop.listCashBook({ type: 'out' });
  assert.equal(outList.length, 2);
  assert.ok(outList.every((r) => r.purpose === 'expense'));
  assert.equal(shop.listCashBook({}).length, 3);
  assert.equal(shop.getCashEntry(receipt.id).voucher_no, 'CR-000001');

  // Delete one expense: account and reports must reverse it.
  shop.deleteExpense(expense.id);
  assert.equal(shop.listExpenses({}).length, 1);
  assert.equal(Number(account(shop).balance), 400 + 120 - 20);

  const tr = shop.transfer({ from_account_id: cash.id, to_account_id: bank.id, amount: 30, notes: 'Deposit' });
  assert.equal(tr.ref_no, 'TR-000001');
  assert.equal(Number(account(shop).balance), 470);
  assert.equal(Number(account(shop, 'Bank Account').balance), 30);
  assert.throws(() => shop.transfer({ from_account_id: cash.id, to_account_id: cash.id, amount: 10 }), /two different accounts/);
  assert.throws(() => shop.transfer({ from_account_id: cash.id, to_account_id: bank.id, amount: 0 }), /must not be zero/);

  const pl = shop.profitLoss({});
  assert.equal(pl.gross_sales, 400);
  assert.equal(pl.net_sales, 400);
  assert.equal(pl.cogs, 200);
  assert.equal(pl.gross_profit, 200);
  assert.equal(pl.other_income, 120);
  assert.equal(pl.expenses, 20);
  assert.equal(pl.net_profit, 300);
  assert.equal(pl.lines.find((l) => l.label === 'Net profit').amount, 300);

  const expReport = shop.expenseReport({});
  assert.equal(expReport.totals.amount, 20);
  assert.equal(expReport.totals.count, 1);
  assert.equal(expReport.by_category[0].category, 'Utilities');

  const stock = shop.stockReport({});
  assert.equal(stock.totals.closing_value, 300); // 3 left x 100
  assert.equal(stock.totals.retail_value, 600);
  assert.equal(stock.rows.find((r) => r.code === 'C-1').closing, 3);

  const dash = shop.dashboard();
  assert.equal(dash.today.net_sales, 400);
  assert.equal(dash.today.received, 400);
  assert.equal(dash.cash_total, 500);
  assert.equal(dash.receivable, 0);
  assert.equal(dash.payable, 0);
  assert.equal(dash.stock_value, 300);
  assert.equal(dash.chart.length, 7);
  assert.equal(dash.recent_invoices.length, 1);
  shop.close();
});

test('settings, prefixes and validation', () => {
  const shop = fresh();
  const walkIn = shop.listParties('customer').find((c) => c.code === 'WALK-IN');
  const product = addProduct(shop, { code: 'X-1', opening: 5, sale: 100 });
  shop.saveSettings({ shop_name: 'My General Store', shop_city: 'Lahore', invoice_prefix: 'BILL-', low_stock_default: 3 });
  const s = shop.getSettings();
  assert.equal(s.shop_name, 'My General Store');
  assert.equal(s.invoice_prefix, 'BILL-');
  assert.equal(shop.getPublicInfo().shop_name, 'My General Store');
  const sale = shop.createSale({ customer_id: walkIn.id, items: [{ product_id: product.id, qty: 1, price: 100 }], paid: 100, payment_method: 'Cash', account_id: account(shop).id });
  assert.equal(sale.invoice_no, 'BILL-000001');
  const purchase = shop.createPurchase({ supplier_id: shop.saveParty('supplier', { name: 'Whole Seller' }).id, items: [{ product_id: product.id, qty: 1, cost: 90 }], paid: 0, payment_method: 'Credit' });
  assert.equal(purchase.purchase_no, 'PUR-000001');
  assert.throws(() => shop.saveSettings({ shop_name: '' }), /Shop name is required/);
  assert.throws(() => shop.saveSettings({ default_tax_rate: 150 }), /more than 100/);
  assert.throws(() => shop.saveSettings({ invoice_prefix: '12345678901' }), /10 characters or less/);
  assert.equal(shop.getSettings().shop_name, 'My General Store');
  shop.close();
});

test('database bytes persist all data, restore cleanly, and next numbers continue', () => {
  const shop = fresh();
  const walkIn = shop.listParties('customer').find((c) => c.code === 'WALK-IN');
  const product = addProduct(shop, { code: 'B-1', opening: 5, sale: 100 });
  shop.createSale({ customer_id: walkIn.id, items: [{ product_id: product.id, qty: 1, price: 100 }], paid: 100, payment_method: 'Cash', account_id: account(shop).id });
  const bytes = shop.exportBytes();
  assert.ok(bytes instanceof Uint8Array && bytes.length > 10000);
  shop.close();

  const restored = createShop(SQL, new Uint8Array(bytes));
  assert.equal(restored.login('admin', 'admin123').role, 'admin');
  assert.equal(restored.listProducts().length, 15);
  assert.equal(restored.listInvoices({}).length, 1);
  assert.equal(restored.listInvoices({})[0].invoice_no, 'INV-000001');
  assert.equal(Number(restored.getProduct(restored.listProducts().find((p) => p.code === 'B-1').id).stock), 4);
  assert.equal(restored.q('SELECT COUNT(*) AS c FROM schema_migrations')[0].c, 1);
  assert.equal(restored.listUsers().length, 1);

  const next = restored.createSale({ customer_id: walkIn.id, items: [{ product_id: restored.listProducts().find((p) => p.code === 'B-1').id, qty: 1, price: 100 }], paid: 100, payment_method: 'Cash', account_id: account(restored).id });
  assert.equal(next.invoice_no, 'INV-000002');

  const bytes2 = restored.exportBytes();
  restored.close();
  const third = createShop(SQL, new Uint8Array(bytes2));
  assert.equal(third.listInvoices({}).length, 2);
  third.close();

  assert.throws(() => createShop(SQL, new Uint8Array([1, 2, 3, 4, 5])), /file is not a database|not a database|malformed/i);
});
