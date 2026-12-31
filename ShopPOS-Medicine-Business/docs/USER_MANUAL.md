# ShopPOS 1.0.0 — User Manual

This manual covers the daily use of ShopPOS. Button and screen names match the application.

![Home screen](../screenshots/02-home.png)

## 1. Sign in and move around

1. Start `ShopPOS.exe`.
2. Enter your **User name** and **Password**, then click **Sign In ▸**. First sign in: `admin` / `admin123`.
3. The **Main Menu** opens with a Bismillah panel, shop name and menu keys:
   - `1` ENTRY — daily counter work: sales, purchases, cash
   - `2` EDIT — invoice changes, stock correction and records
   - `3` UTILITIES — dashboard, settings, users, backup
   - `4` REPORTS — sales, profit, purchase, stock reports
   - `M` MASTERS — products, categories, parties, accounts
   - `X` EXIT — close the software
4. The top bar is always available: **HOME**, **ENTRY**, **EDIT**, **MASTERS**, **REPORTS**, **UTILITIES**, **DAY SUMMARY** and **＋ NEW SALE**. The **◀ Back** button returns to the previous screen.
5. The bottom bar shows the local storage status and signed-in user.

On the desktop app, saving any form shows a green message at the bottom right. A red message explains what must be fixed. Data is saved immediately when a form says “saved”.

## 2. Day Summary (Dashboard)

Open with **UTILITIES → Dashboard / Day Summary**, or **DAY SUMMARY** in the top bar.

- **Today at the counter:** net sales today, cash/bank received, credit given today, expenses today, purchases today.
- **Cards:** net sales this month, customer receivables, supplier payables, stock value at cost (and retail value), cash and bank balance, low-stock products count.
- **Sales — last 7 days:** simple daily chart.
- **Cash & bank accounts:** live balances, with quick buttons **＋ New Sale**, **＋ Purchase**, **＋ Cash In**, **＋ Expense**.
- **Recent invoices** and **Low-stock watch** lists.
- **Refresh** reloads the numbers.

![Dashboard](../screenshots/16-dashboard.png)

## 3. POS / Sale Billing

Open **ENTRY → POS / Sale Invoice**, **EDIT → POS / Sale Invoice**, or click **＋ NEW SALE**.

### Make a bill

1. **Find the product** on the left: type a name, code or barcode in the search box, scan with a barcode scanner, or choose a category. Press **Enter** to add when there is one exact match (barcode, code or single result). You can also click a product row or its **＋ Add** button.
   - Products with no stock show **Out** and cannot be added.
   - `F2` jumps to the search box.
2. **Choose the customer** at the top of Current Bill. The customer’s current balance is shown next to the name. Click **＋ New** to add a customer without leaving the bill (name, phone, address).
3. **Edit the cart:**
   - Change **Qty** with the − / + buttons or type a number. Out-of-stock quantities are refused.
   - Change **Price** per line (needs the **Edit Price** permission).
   - Enter a **Disc.** per line (needs the **Discount** permission).
   - Click **×** to remove a line.
   - Stock, price and discount are checked again when you save.
4. **Charges and discounts:**
   - **Subtotal** is the sum of lines after line discounts.
   - **Invoice discount** reduces the whole bill.
   - **Tax rate %** is applied on the amount after discounts. Tax is added to the grand total. Prices are treated as tax-exclusive.
5. **Payment:**
   - Choose **Cash**, **Card**, **Bank Transfer** or **Credit**.
   - Enter **Amount paid**, or click **Exact amount**. **Full credit** sets Credit and paid amount 0.
   - For Cash, Card or Bank Transfer with a paid amount, choose **Received in account** (for example Cash in Hand or Bank Account).
   - **Balance / credit** shows what remains unpaid. A credit balance is added to the customer’s ledger.
   - The selected payment account is increased by the paid amount. Credit sales do not change an account.
   - **Estimated gross profit** is visible only with the **View Cost** permission.
6. Add an optional **Note on invoice**, then save:
   - **Save Only** — saves and leaves the amount unpaid as credit.
   - **Save + A4** — saves, then opens the A4 invoice in a print window.
   - **Save + Print Receipt** — saves, then opens the thermal receipt in a print window (`F9` does the same).
7. After saving, a **Last saved** bar shows the invoice number and total, with **Receipt**, **A4** and **PDF** buttons for reprinting or saving as PDF.

**Clear** empties the cart without saving. Invoice numbers are generated automatically (`INV-000001`, `INV-000002`, …) and are never reused.

![POS with a cart](../screenshots/06-pos-cart.png)

## 4. Products

Open **MASTERS → Product Management** (or **EDIT → Product Management**).

- Search by name, code or barcode; filter by category or **Low stock only**; toggle **Show inactive**. Summary shows product count, low-stock count and stock value.
- **＋ New Product** opens the product form:
  - **Product name**, **Product code** (both required), **Barcode** (leave blank to generate a unique EAN-13 barcode; **Generate** makes one on demand).
  - **Category** and **Unit** (required). Units with decimals allow fractional quantities; whole units allow integers only.
  - **Purchase price**, **Sale price** (required), **Wholesale price**, **Tax %** (saved as the product default; POS uses the invoice tax rate).
  - **Opening stock** — only on a new product. It becomes the first stock movement and cannot be edited later.
  - **Low-stock alert level**, **State** (Active for sale and purchase).
- Row actions:
  - **Edit** — change details. Stock is not edited here.
  - **Stock ±** — add or remove stock with a reason (adjustment in, adjustment out, damage, expiry).
  - **Delete** — only for a product with no stock movements, purchases, sales or returns. Otherwise mark it inactive.
- **⇩ Export CSV** saves the current product list. **Barcode Labels** opens the label studio.

## 5. Categories & Units

Open **MASTERS → Categories & Units**.

- **Categories (N)** tab / **Units (N)** tab switch the list.
- **＋ New Category** / **New Unit** adds a record. Existing rows have **Edit** and **Delete**.
- A category or unit that is used by products cannot be deleted; mark it inactive instead.
- Inactive categories and units are hidden from new product and filter lists.
- Units define whether quantities can have decimals (kg, g, L, ml, m) or must be whole numbers (pcs, pack, dozen, bag).

## 6. Barcode Management

Open **MASTERS → Barcode Management**.

1. Choose a product in the left table (or click **Select**).
2. In **Label Studio**, choose **Label size** (Small 44 × 26 mm or Large 62 × 34 mm) and **Number of copies** (1–120).
3. Click **🖨 Print N Labels** for the Windows print dialog, or **⇩ Save A4 Sheet as PDF**.
4. Labels print on A4 sheets with light cutting guides and contain the product name, code, Code 128 barcode and retail price.

A product with no barcode cannot be labelled; generate a barcode in Product Management first.

## 7. Stock Management

Open **ENTRY → Availability / Stock Lookup** or **EDIT → Stock Management**.

- Summary cards: stock value at cost, retail value, low-stock products, opening stock value.
- **Stock Overview** tab: one row per product with opening, stock in, stock out, in stock, alert level, value at cost, retail value and state. Search, filter by category or **Low stock only**.
- **Stock History** tab: every stock movement (opening, purchase, sale, sale return, purchase return, adjustment, damage, expiry, void).
- **Stock Adjustments** tab: list of adjustment documents.
- **± Adjust Stock** opens the adjustment form: product, type (**Adjustment In**, **Adjustment Out**, **Damage**, **Expiry**), date, quantity, and a required reason. Stock cannot be reduced below zero.

Stock changes automatically from purchases, sales, returns, voids and adjustments. Every movement is recorded; there is no manual stock overwrite.

## 8. Purchases

Open **ENTRY → Purchase Invoice** (or **EDIT → Purchase Management**, **UTILITIES** has a quick button on the dashboard).

### Record a purchase

1. Click **＋ New Purchase**.
2. Choose a **Supplier**, or click **＋ New** to add one quickly.
3. Set **Purchase date** and **Payment method** (Cash, Card, Bank Transfer, Credit).
4. Select a product, quantity and cost per unit, then click **Add Item**. Repeat for more products. A product can appear only once per purchase.
5. Optionally enter **Discount** and **Tax rate %**. Totals show Subtotal, Discount, Tax, Grand Total, Amount paid and Balance payable.
6. For a paid purchase, choose the account that paid and enter **Amount paid**. **Credit** forces paid amount to 0.
7. Click **Save Purchase**. The stock increases immediately, the supplier ledger is credited with the grand total and debited with any payment made, and the payment account is reduced by the paid amount. The product’s purchase price is updated to the last cost entered.
8. Printing: the purchase detail has **⇩ Save PDF** and **🖨 Print Purchase Voucher** buttons. The list also has a **Print** shortcut on each row.

Purchase numbers run `PUR-000001`, `PUR-000002`, …

### Purchase Return

Open **ENTRY → Purchase Return** (also reachable from Purchase Management).

1. Find the purchase in the left list and click **Select**.
2. Enter return quantity for one or more lines (never more than the remaining returnable quantity).
3. Keep **Put stock back** ticked if the goods go back into stock. Stock must be available to send back.
4. Tick **Refund received now** and choose an account if the supplier pays money back immediately; otherwise the return reduces the supplier payable.
5. Enter a **Reason** and click **Save Purchase Return**.

The return value includes its share of purchase discount and tax. It reduces the supplier balance (and adds to the account if a refund was received). Return numbers run `PR-000001`, …

## 9. Sale Returns (Return / Change)

Open **ENTRY → Sale Return / Change** (or **EDIT → Sale Return / Change**).

1. Select a completed invoice in the left list. (Invoices with no items left to return cannot be selected.)
2. Enter return quantity for each item you are taking back.
3. Choose **Put stock back** (default on). If the item is damaged and should not be resold, switch it off.
4. Choose **Refund now** if cash/bank money is paid back. Select the refund account. If the refund is not immediate, the amount becomes credit on the customer’s account.
5. Enter a **Reason** and click **Save Sale Return**.

Rules:

- You can return only quantities still left on the invoice. Multiple partial returns are allowed.
- **Refund now** is limited to the amount the customer actually paid on the invoice, minus earlier refunds. The rest stays as customer credit.
- The customer ledger is credited with the return value (and debited with any refund paid). The account is reduced by the refund paid.
- If stock is put back, stock increases and the cost of goods sold is reduced in Profit & Loss.
- Return numbers run `SR-000001`, …

## 10. Customers and Suppliers

Open **MASTERS → Customer Management** or **Supplier Management**.

- Add **＋ New Customer** / **＋ New Supplier** with code (leave empty to auto-generate), name, phone, address, opening balance and state.
- **Balance** shows what the party owes (customers) or what the shop owes (suppliers). A negative customer balance means advance/credit held for the customer; a negative supplier balance means advance paid to the supplier.
- **Ledger** opens that party’s ledger page.
- **Edit** changes details and opening balance. Changing the opening balance adjusts the current balance by the difference.
- **Delete** is allowed only when there are no transactions. Otherwise disable or ignore the record instead.
- Customer codes default to `CUS-000001`, …; supplier codes to `SUP-000001`, …. Seeded default customer is `WALK-IN` — Walk-in Customer.
- Customer and supplier lists support search by name, code or phone.

## 11. Customer Ledger and Supplier Ledger

Open **ENTRY / MASTERS → Customer Ledger** or **Supplier Ledger**.

1. Choose the party from **Select party**.
2. Optionally set **From** and **To** dates, then the page recalculates. (Sales and purchase lists are already loaded in the browser; the date fields update the ledger when changed.)
3. Read the cards: **Opening balance**, **Total debits**, **Total credits**, **Closing receivable/payable**. For a customer, debit increases what they owe and credit reduces it. For a supplier, credit increases what the shop owes and debit reduces it.
4. The table shows date, reference, description, debit, credit and running balance.
5. **CSV**, **PDF** and **Print Ledger** export or print the current ledger. **＋ Pay Supplier** on the supplier ledger opens Cash Out for that supplier.

![Supplier ledger](../screenshots/25-supplier-ledger.png)

## 12. Cash In / Cash Out

Open from **ENTRY → From Customer / Other Income / To Supplier**, or **MASTERS → Cash In / Cash Out**.

### Cash In

1. **Receipt type:** **Customer receipt** reduces the customer receivable and increases the selected account; **Other income** increases the account and is included in “other income” in Profit & Loss.
2. Choose date, amount, method (Cash, Bank Transfer, Cheque, Card, Other), the deposit account and optional reference and description. A customer is required only for **Customer receipt**.
3. Click **Save Cash Receipt**.

### Cash Out

1. **Payment type:** **Supplier payment** reduces supplier payable; **Other payment** only reduces the account (for owner drawings and similar, not a business expense).
2. Choose supplier (for supplier payment), date, amount, method, the account paid from, reference and description.
3. Click **Save Cash Payment**.

The list below can be filtered by date. **Export CSV** saves the current list. Voucher numbers run `CR-000001` for receipts and `CP-000001` for payments.

## 13. Expenses Management

Open **ENTRY → Expenditure / Expense** (or **MASTERS → Expenses Management**).

1. Fill Date, Category (preset list or type your own), Amount, **Paid from account**, optional Paid to, Reference/bill no. and Description.
2. Click **＋ Save Expense**.
3. Saved expenses reduce the selected account and net profit. Expenses cannot be edited; **Delete** removes the expense and puts the amount back into the account.
4. Cards show total expenses in the current list, today’s expenses, largest category and current cash & bank total. Search and date filters narrow the list; **Export CSV** downloads it.

Expense numbers run `EXP-000001`, …

## 14. Accounts Management

Open **MASTERS → Accounts Management**.

- Cards show **Cash in Hand**, **Bank Balances**, **Total Cash & Bank** and account count.
- **＋ New Account** adds a cash or bank account with optional account number and opening balance. **Edit** changes name, type, account number, opening balance and state.
- **Ledger** shows all transactions for that account: opening balance, debits/credits, running balance, total in and out.
- **⇄ Transfer Between Accounts** moves money between two active accounts (for example cash deposited to bank). Transfers do not change sales, purchases or profit. Transfer numbers run `TR-000001`, …
- Account balances change only through saved receipts, payments, expenses, refunds, payments with sales/purchases and transfers. An account can go negative if expenses exceed its balance; enter the true opening balance or record a transfer/receipt to correct it.

![Accounts](../screenshots/15-accounts.png)

## 15. Invoice Management

Open **ENTRY → Duplicate Invoice**, **EDIT → Invoice Management** or **UTILITIES → Invoice Management**.

- Tabs: **All invoices**, **Completed**, **Void**. Search by invoice number, customer name or phone; filter by date.
- Click an invoice row to open details: customer, cashier, grand total, paid/balance, sale returns, line items with returned quantity, and totals.
- Detail footer: **⇩ PDF** (A4), **🖨 Receipt**, **🖨 Print A4**, and the A4 copy type selector (**Original for Recipient**, **Duplicate for Supplier**, **Office Copy**).
- Row shortcuts: **View**, **Receipt**, **A4**, **Return**, **Void**.
- **Return** opens Sale Return with that invoice selected.

### Void an invoice

Use **Void** only for a bill entered by mistake.

1. Click **Void** or **Void Invoice…** inside the invoice detail.
2. Enter a required **Reason** and confirm.
3. ShopPOS adds the sold stock back, reverses the customer ledger charge and payment, refunds the received amount out of the original account, and keeps the invoice on record with status **VOID**. The invoice number is not reused.
4. Rules: an invoice with sale returns cannot be voided; an already void invoice cannot be voided again; stock must be available to take back.

Voided invoices are excluded from sales reports and Profit & Loss.

## 16. Reports

Open the **REPORTS** tab. Use the left report menu, date presets (**Today**, **This Week**, **This Month**, **Last Month**, **All Dates**), **From/To** and **↻ Run**. **⇩ CSV**, **⇩ PDF** and **🖨 Print Report** use the current report.

| Report | Shows |
| --- | --- |
| **Sales Reports** | Daily / Weekly / Monthly totals and invoice detail: invoices, gross sales, discounts, returns, net sales, tax, total billed, received, credit. |
| **Profit & Loss** | Gross sales − invoice discounts − sale returns = Net sales; Net sales − cost of goods sold = Gross profit; + other income − operating expenses = Net profit. Tax collected is shown separately and is not income. |
| **Purchase Report** | Purchases, purchase returns, net purchases, paid, balance and tax; purchase and return lists. |
| **Expenses Report** | Expenses by category and voucher list. |
| **Customer Outstanding** | Customers with non-zero balances and total receivable/advances. |
| **Supplier Outstanding** | Suppliers with non-zero balances and total payable/advances. |
| **Stock Report** | Per product: opening, in, out, closing, value at cost, retail value, low-stock flag; totals. Supports date range. |
| **Low Stock Alert** | Stock report limited to active products at or below their alert level. |

![Daily sales report](../screenshots/12-daily-sales-report.png)

## 17. Shop Settings

Open **UTILITIES → Shop Settings**.

- **Shop Identity:** shop name (required), tagline, city, phone, email, NTN/tax number, software credit and address. These appear on receipts, A4 invoices, reports and the main menu.
- **Number Prefixes:** prefixes for invoices, purchases, returns, cash in/out, expenses, transfers, stock adjustments, customer and supplier codes, plus currency code. Existing numbers are unchanged; new documents use the new prefix.
- **Defaults & Printing:** currency symbol, default tax %, default low-stock alert level and thermal paper width in mm (50–120; common 58 or 80).
- **Print Messages:** thermal receipt footer and A4 invoice footer/terms.
- **Live Preview** shows how the receipt header and footer will look.
- **Save All Settings** saves everything; **↻ Reload Saved** discards unsaved edits.
- Changing the shop name does not rewrite old invoices; reprints use current settings.

## 18. Users & Permissions

Open **UTILITIES → Users & Permissions**.

1. Click **＋ New User**, enter user name, full name, password (at least 4 characters), role and permissions.
2. Roles: **admin** (all permissions), **manager**, **cashier**, or **custom**. For non-admin roles, tick permissions such as POS, Products, Purchases, Reports, Settings, Backup and Users.
3. **Edit / Password** lets you change details, permissions, active state, or set a new password. Leave password blank to keep the current one.
4. **Disable** stops a user from signing in. At least one active administrator must always exist.
5. In the desktop app, permission checks are applied when each operation reaches the database, not only on the screen. If a user lacks a permission, the button is hidden or the save is refused.

## 19. Backup & Restore

Open **UTILITIES → Backup & Restore**.

- **Choose Folder & Save Backup…** saves one `.sqlite` file with all data.
- **Choose Backup File & Restore…** asks for confirmation, checks the chosen file, saves a safety copy of the current database and replaces the data. You must sign in again afterwards.
- The page shows the database file path, backup folder and version. In the desktop app, **Open Data Folder** and **Open Automatic Backups Folder** open those folders in File Explorer.
- Each app start makes an automatic backup; the newest 12 are kept. A `.bak` copy of the previous database is kept after each save.
- Make a backup regularly (for example weekly) and keep a copy on a USB drive or another computer.

## 20. Quick counter example

1. Add product **Premium Sugar 1 kg**: code `P-TEST`, Grocery, Piece, purchase 160, sale 185, opening stock 30. Save.
2. **＋ NEW SALE**, search `P-TEST`, press Enter, click **Exact amount**, click **Save Only**. Last saved shows `INV-000001` for Rs. 185.00.
3. **ENTRY → Purchase Invoice → ＋ New Purchase**, add supplier **Metro Wholesale**, add product with quantity 20 at cost 160, choose Credit, **Save Purchase** → `PUR-000001`, stock rises by 20.
4. **ENTRY → Sale Return / Change**, select `INV-000001`, return 1 unit, tick **Refund now**, enter a reason and save → `SR-000001`; stock goes back up and the customer credit is settled.
5. **REPORTS → Stock Report** should show the updated quantity and value; **Profit & Loss** shows the cost of goods sold net of the return.

## 21. Calculations used

- Line amount = quantity × price − line discount.
- Invoice discount cannot exceed the subtotal. Tax = (subtotal − invoice discount) × tax rate ÷ 100.
- Grand total = subtotal − invoice discount + tax. Paid cannot exceed grand total. Balance = grand total − paid.
- Cost of goods sold = quantity × cost captured on the invoice line at sale time. Sale returns that are put back in stock reduce cost of goods sold by the original cost.
- Customer balance increases with invoices and decreases with receipts, sale returns and refunds paid. Supplier balance increases with purchases and decreases with payments, purchase returns and refunds received.
- Cash/bank accounts increase with receipts, paid sales and transfers in; decrease with expenses, payments, purchase payments, refunds paid and transfers out.
- Sale and purchase returns allocate the invoice’s discount and tax to the returned quantity in proportion.
- All amounts are rounded to 2 decimals (quantities to 4 decimals where the unit allows fractions).
