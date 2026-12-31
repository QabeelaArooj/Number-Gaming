# ShopPOS 1.0.0 — Testing Report

Date: 25 December 2026
Build machine: Linux cloud VM (no Windows, no display server, no printer)

## 1. Summary

| Area | Result |
| --- | --- |
| Node business-logic and print-template tests (`npm test`) | **Pass — 10 of 10 tests**, exit code 0 |
| Production build (`npm run build`) | **Pass**, exit code 0 (only Vite’s >500 kB chunk advisory) |
| Browser UI verification (Chromium via Freebuff preview browser) | **Pass** for the screens and workflows listed in section 3 |
| Backup → restore round trip in the browser UI | **Pass** (file exported, checked, restored, signed in, data verified) |
| Electron source syntax (`node --check`) | **Pass** for `electron/main.mjs`, `electron/preload.cjs`, `core/shop.mjs` |
| Electron desktop runtime on Windows | **Not run — unavailable OS** |
| Windows EXE packaging | **Built** — `ShopPOS.exe` (PE32+ x86-64), asar bundle, icon and version metadata; portable ZIP verified with `unzip -tq` |
| Real printer / PDF / Windows file dialogs | **Not run — requires the Windows desktop runtime and hardware** |

## 2. Automated tests (`npm test`)

Command: `node --test tests/*.test.mjs` — Node v24.22.1, sql.js 1.17.0. Output is in `test-output.log` after the last run.

```
✔ first run: seed data, login, permissions and user management
✔ products, barcodes, opening stock and stock adjustments
✔ purchase cycle: stock, supplier ledger, returns, payments and reports
✔ sales cycle: totals, stock, ledgers, returns, void and reports
✔ cash book, expenses, transfers, profit & loss and dashboard
✔ settings, prefixes and validation
✔ database bytes persist all data, restore cleanly, and next numbers continue
✔ receipt HTML uses the configured thermal paper width
✔ A4 invoice HTML contains shop, items, totals and terms
✔ amount in words handles rupees and paisa
tests 10, pass 10, fail 0
```

What these tests check with real assertions:

- **First run:** database created in memory, `PRAGMA foreign_keys = 1`, migration version 1, `admin/admin123` login, wrong password rejected, 23 permissions, 8 categories, 9 units, 14 starter products, 2 accounts, seeded Walk-in Customer, empty supplier list, user creation with permission filtering, duplicate user rejection, short password rejection, disabled user cannot log in, last admin cannot be disabled, password change invalidates the old password.
- **Products:** whole-number enforcement for non-decimal units, invalid category, negative price, missing name, unique product code, unique barcode, 13-digit generated barcode, opening stock movement, decimal opening for a kg product, stock adjustment in/out/damage, insufficient-stock adjustment rollback, required adjustment reason, deletion blocked when movements exist, clean deletion when unused.
- **Purchases:** credit purchase with line cost, discount, 5% tax and payable; stock increase; purchase price update; cash purchase with partial payment; purchase return allocation of discount and tax (498.75 on a 500 return), restock effect on stock; over-return rejection; supplier payment; refunded purchase return capped at amount paid; purchase report totals; supplier ledger closing equals stored balance; deletion blocked with transactions; inactive product blocked from purchase.
- **Sales:** line and invoice discounts; 10% tax; cash sale totals, stock, account and customer ledger; credit sale; partial payment; insufficient stock, empty cart, bad customer, excess discount, credit-with-payment, overpayment and decimal-in-whole-unit rejections **without consuming an invoice number or changing stock/cash**; two partial sale returns with refund cap (first refunds only 100 of 150, second refunds 0 and becomes credit); over-return rejection; void of a paid invoice returns stock and reverses cash; double void rejected; void with returns rejected; invoices numbered uniquely and sequentially; sales report totals net of returns and excluding voided invoices; monthly grouping; ledger closing balances.
- **Cash, expenses, accounts, P&L:** other-income receipt; invalid cash entry types; zero amount rejected; expense creation and deletion (account reversal); **cash book filtered by in/out** (regression test for the bug in section 4); account transfer; same-account and zero-amount transfer rejected; P&L (gross sales 400, COGS 200, other income 120, expenses 20, net profit 300); expense report; stock valuation; dashboard values and 7-day chart.
- **Settings:** shop identity change, invoice prefix `BILL-` used for the next sale, default low-stock setting, invalid shop name/tax/prefix rejected, purchase prefix still applies.
- **Persistence:** export DB bytes, close the shop, reopen from those bytes, login, counts and stock preserved, migrations not re-applied, next invoice number continues (`INV-000002`), export again and reopen again; invalid SQLite bytes throw.
- **Print templates:** receipt uses 80 mm by default, 58 mm when set, clamps 10 → 50 mm and 999 → 120 mm; void marking; HTML escaping of product names; totals and footer present; A4 invoice contains shop, items, copy type, totals and address; amount-in-words for zero, rupees + paisa, lakh, crore.

Not covered by automated tests: the Electron main-process permission gate, print IPC, native dialogs, real printers and the Windows executable.

## 3. Browser UI verification

The renderer was tested in a real Chromium browser through the Freebuff preview browser, connected to the live Vite dev server and the browser IndexedDB storage backed by the same `core/shop.mjs` code. Viewport sizes used: 1500 × 950 and 1024 × 640.

| Screen / workflow | What was done | Result |
| --- | --- | --- |
| Login | Loaded app, signed in as `admin` / `admin123` | Pass — Main Menu opened; screenshot `screenshots/01-login.png` |
| Home hub | Checked menu buttons and key shortcuts (`4` → REPORTS, `M` → MASTERS) | Pass — keys matched their menus; `screenshots/02-home.png` |
| ENTRY menu / hubs | Opened hub pages through the top tabs and hub buttons | Pass |
| Products | Created `Premium Sugar 1 kg` (`P-TEST`, 160 cost, 185 sale, opening 30) | Pass — row appeared with generated barcode, stock 30, alert level 5; `screenshots/05-products.png` |
| POS | Searched `P-TEST`, pressed Enter, clicked Exact amount, saved | Pass — `INV-000001` Rs. 185.00 in Last saved; stock reduced; `screenshots/06-pos-cart.png`, `07-pos-saved.png` |
| Purchases | Opened New Purchase, quick-added supplier `Metro Wholesale`, added 20 units at 160, chose Credit, saved | Pass — `PUR-000001` saved, stock increased; `screenshots/08-purchase-form.png`, `09-purchase-detail.png` |
| Sale Return | Selected `INV-000001`, returned 1 unit, put stock back, refund now, entered reason, saved | Pass — `SR-000001`, Rs. 185.00 refunded, stock back; `screenshots/14-sale-return-form.png` |
| Purchase Return | Selected `PUR-000001`, returned 5 units, restock, no cash refund, entered reason, saved | Pass — `PR-000001`, Rs. 800.00 debited to supplier payable |
| Invoices | Opened Invoice Management, viewed `INV-000001` | Pass — detail modal opened; `screenshots/10-invoices.png`, `11-invoice-detail.png` |
| Reports | Daily Sales Report; Profit & Loss; Stock Report; Supplier Outstanding | Pass — daily net sales Rs. 185 before return; P&L gross profit Rs. 25 on the sale; stock value Rs. 7,840 before purchase return; supplier payable Rs. 3,200; `screenshots/12-daily-sales-report.png`, `13-profit-loss.png` |
| Expenses | Saved rent expense of Rs. 500 from Cash in Hand | Pass — `EXP-000001`, cash reduced; list showed correctly |
| Cash In | Saved Other income Rs. 1,000 (Empty bottle return); then reloaded and checked | Pass after fix — `CR-000001` shown in the list with +Rs. 1,000.00 |
| Cash Out | Saved Supplier payment Rs. 1,000 to Metro Wholesale; checked list | Pass — `CP-000001` and expense shown in Cash Out list; supplier balance reduced |
| Accounts | Opened Accounts; checked cards; transferred Rs. 200 Cash in Hand → Bank Account | Pass — `TR-000001`; Cash in Hand −700, Bank Account 200, total −500; `screenshots/15-accounts.png` |
| Dashboard | Opened Day Summary after the operations | Pass — supplier payable Rs. 1,400, stock value Rs. 7,200, receivables Rs. 0; `screenshots/16-dashboard.png` |
| Customer / Supplier ledgers | Opened both ledgers and read rows and cards | Pass — Walk-in ledger closed at 0; supplier ledger rows for purchase, return and payment closed at Rs. 1,400; `screenshots/24-customer-ledger.png`, `25-supplier-ledger.png` |
| Customers | Opened Customer Management; Walk-in seeded row present with actions | Pass |
| Categories & Units | Opened page, category rows with product counts | Pass — `screenshots/21-categories.png` |
| Barcodes | Opened Barcode Management, 15 products listed with barcodes and Select buttons | Pass (page only; printing not run) — `screenshots/22-barcodes.png` |
| Stock Management | Opened overview; checked tabs, 15 products, values and stock for `P-TEST` | Pass — 45 in stock before later returns, value Rs. 7,200; `screenshots/23-stock.png` |
| Settings / Users / Backup | Opened each page and checked forms/tables/buttons | Pass (page load only); `screenshots/17-settings.png`, `18-users.png`, `19-backup.png` |
| Backup export | Clicked Choose Folder & Save Backup in browser preview | Pass — `ShopPOS-backup-20261225133805.sqlite` (253,952 bytes) downloaded; opened with `createShop` in Node: 15 products, 1 invoice, accounts −700/200, supplier payable 1,400 all present |
| Backup restore | Confirmed restore and selected that same backup file | Pass — app signed out, sign-in with `admin/admin123` worked, dashboard showed restored data (supplier payable 1,400, stock value 7,200) |
| Persistence after reload | Browser reloaded several times; session and data preserved | Pass |

Notes:

- The UI test data used the browser preview database only. The packaged app starts with a clean seeded database.
- Screenshot numbers missing from the list (04, 20) are not referenced by any document.

## 4. Bugs found during testing and fixed

| Bug | Effect | Fix | Re-check |
| --- | --- | --- | --- |
| `listCashBook` used `AND type = ?` after joining `accounts` (which also has `type`) | Cash In / Cash Out lists failed with “ambiguous column name: type” even though receipts were saved | Qualified the filter as `AND t.type = ?` | Node regression test plus Cash In / Cash Out UI lists verified |
| Purchase of an inactive product was accepted by the core | Inactive products could still receive stock through the API | `createPurchase` now rejects inactive products | Node test added; passes |
| Browser preview did not add the signed-in user id to writes (desktop main already did) | Cashier showed “—”; cash/purchase rows had no user | Added the same user-id override list to `src/lib/browser-api.js` | Build passes; desktop behavior unchanged |
| New product defaulted to the first alphabetical category/unit (`Bakery`, `bag`) | Confusing defaults on the product form | Defaults to `Grocery` and `Piece` when present | Build passes; code inspection |
| `thermal_width` setting was stored but not used by the receipt template or PDF page size | “Thermal paper width” was effectively a non-working setting | Receipt CSS and `print:pdf` page width now use the setting (clamped 50–120 mm) | Automated print-template tests pass |
| Main menu keys differed from the reference order | Reference uses 1 ENTRY, 2 EDIT, 3 UTILITIES, 4 REPORTS, X EXIT | Menu changed to that order with MASTERS on key `M` | Browser keyboard test passed (`4` → REPORTS, `M` → MASTERS) |

## 5. Packaging verification

- Command: `npm run build && node scripts/package-win.mjs` (script: `scripts/package-win.mjs`, runner: `@electron/packager` 20.3.1, Electron 45.8.2, win32 x64, asar enabled, devDependencies pruned).
- Output: `release/ShopPOS-win32-x64/ShopPOS.exe` (PE32+ GUI x86-64), `resources/app.asar` 35 MB, folder 393 MB.
- Icon: `build/icon.ico` (custom SP icon, sizes 16–256) applied by resedit. Version strings found in the EXE: “SoftTech Services”, “ShopPOS - Offline Shop Management & POS”, “ShopPOS”, “2026 SoftTech Services”, “ShopPOS.exe”.
- `app.asar` contains `core/`, `dist/` (new bundle `index-CWuQXsAQ.js`, CSS, SQL WASM), `electron/` and production `node_modules`; it contains **0** files from `src/`, `tests/`, `scripts/`, `reference/`, `release/` or screenshots.
- Static audit: every `api.call('…')` method in the renderer is in the Electron main allowlist (0 missing); every user-overridden write method has a write-permission mapping (0 missing).
- Portable archive: `release/ShopPOS-1.0.0-Windows-x64-Portable.zip` (about 166 MB); `unzip -tq` reported “No errors detected”.

## 6. Not tested here — and why

1. **Windows `.exe` launch, login, sale and purchase on Windows.** The build machine is Linux and has no Windows runtime.
2. **Electron main process and preload at runtime.** The Linux VM has no display and lacks the desktop libraries needed by Chromium/Electron, so the desktop window could not be started. Electron files were syntax-checked and statically audited only.
3. **Receipt printing, A4 printing, print-to-PDF, barcode label printing.** These use the Electron print IPC and Windows print dialogs; they were not executed. The HTML generation and width logic are covered by print-template tests, but physical output is unconfirmed.
4. **Windows save/open dialogs for backup, restore, CSV export and PDF save.** The browser equivalents were tested; the Electron `dialog` handlers were not.
5. **Permission enforcement at runtime with a restricted user.** Implemented and audited in `electron/main.mjs`, but not executed as a signed-in cashier on desktop. The core stores and validates permission lists; login/disable tests pass.
6. **Crash or power-loss durability.** Atomic temp-file + rename writes and `.bak` fallback are implemented and code-reviewed; an actual power cut was not simulated. Database bytes were exported, reopened and restored successfully.
7. **58 mm physical receipt layout.** CSS is adjusted for narrow paper and tested by string assertions, but output was not printed on a 58 mm printer.
8. **SmartScreen / Smart App Control behavior.** Not reproducible here; installation notes explain what to expect for an unsigned app.

## 7. Windows acceptance checklist

Run these steps on the Windows 10/11 computer before hand-over. Each step lists the expected result.

1. Extract the portable ZIP to `C:\ShopPOS` and run `ShopPOS.exe`; approve SmartScreen if shown. → Login screen opens.
2. Sign in as `admin` / `admin123`; open Users & Permissions and change the admin password. → Old password fails, new password works.
3. Create a product with opening stock; open POS; sell it; use **Save Only**. → Invoice saved (`INV-000001`), stock reduced, Last saved bar appears.
4. Repeat with **Save + Print Receipt** and with **Save + A4**, and click **PDF** in Last saved. → Receipt prints on the thermal printer; A4 prints on the A4 printer; PDF file is created. Check that 58/80 mm width in Shop Settings changes receipt layout.
5. Create a purchase (credit) and a purchase return; check supplier ledger and stock. → Payable and stock match the amounts entered; ledger rows are present.
6. Create a sale return with refund now; check Customer Ledger and an invoice view. → Return number appears, refund reduces the account, invoice shows returned quantity; invoice with a return has no Void action.
7. Record an expense, a cash receipt, a supplier payment and an account transfer. → Account balances and cash book lists update.
8. Open each report and run CSV, PDF and Print Report. → Files save to the chosen folder; printed report looks correct.
9. Backup & Restore → make a backup, change some data, restore the backup, sign in again. → Data returns to the backup state; a `before-restore` copy exists in the backups folder.
10. Close and reopen ShopPOS; sign in. → All data is still present; an `auto-*.sqlite` backup exists in `%APPDATA%\ShopPOS\backups`.
11. Create a cashier user without discount/Edit Price permissions, sign in as that user, and try POS. → Discount and price edit controls are blocked; restricted pages are not accessible.

If any step fails, capture the message shown and the contents of `%APPDATA%\ShopPOS\data` before retrying.
