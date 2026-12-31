# ShopPOS 1.0.0 — Offline Shop Management & POS

ShopPOS is a complete offline shop-counter accounting and point-of-sale application for Windows 10/11 (64-bit). It is built as a classic shop counter screen in the style of the “Al-Saeed Traders, Mianwali” reference video: parchment and beige panels, teal and magenta accents, beveled buttons, Bismillah panel and an SP logo hub.

All data stays on the computer in a local SQLite database. No internet connection, account or subscription is needed.

![Home screen](screenshots/02-home.png)

## Deliverables

| Item | Path |
| --- | --- |
| Ready-to-run Windows app (portable ZIP) | [release/ShopPOS-1.0.0-Windows-x64-Portable.zip](release/ShopPOS-1.0.0-Windows-x64-Portable.zip) |
| Unpacked Windows app | [release/ShopPOS-win32-x64/ShopPOS.exe](release/ShopPOS-win32-x64/ShopPOS.exe) |
| Source ZIP (code, tests, docs, screenshots) | [release/ShopPOS-1.0.0-Source.zip](release/ShopPOS-1.0.0-Source.zip) |
| Installation guide | [docs/INSTALL_WINDOWS.md](docs/INSTALL_WINDOWS.md) |
| User manual | [docs/USER_MANUAL.md](docs/USER_MANUAL.md) |
| Testing report | [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md) |
| Reference study and unclear features | [docs/REFERENCE_ANALYSIS.md](docs/REFERENCE_ANALYSIS.md) |

## Run on Windows

1. Extract `ShopPOS-1.0.0-Windows-x64-Portable.zip` to a normal folder, for example `C:\ShopPOS`. Do not run it from inside the ZIP.
2. Double-click `ShopPOS.exe` inside the extracted `ShopPOS-win32-x64` folder.
3. Sign in with user name `admin` and password `admin123`.
4. Open **UTILITIES → Users & Permissions**, edit `admin` and set a new password.

The first run creates the database, the default accounts, categories, units, starter products and the Walk-in Customer automatically. There is no separate database setup step.

Read [docs/INSTALL_WINDOWS.md](docs/INSTALL_WINDOWS.md) for SmartScreen notes, data locations, printing and backup instructions.

## Included Modules

- Home hub (keys 1–4, M, X), top tabs, Day Summary and quick New Sale
- POS / Sale Billing with product search, stock check, discounts, tax, partial payment, credit and receipt/A4/PDF output
- Products, Categories & Units, Barcode labels (Code 128, A4)
- Stock overview, stock history and stock adjustments (in, out, damage, expiry)
- Purchases, Purchase Returns, Sale Returns
- Customers, Suppliers and their ledgers and outstanding balances
- Invoices: view, reprint, return and void
- Cash In / Cash Out, Expenses, Accounts and transfers
- Accounts ledger and account balances
- Reports: Daily / Weekly / Monthly Sales, Profit & Loss, Purchases, Expenses, Customer Outstanding, Supplier Outstanding, Stock Valuation and Low Stock
- Shop Settings, Users & Permissions, Backup & Restore
- SQLite storage with schema migrations, foreign keys, stock triggers, atomic file writes and automatic startup backups

## Verification Status

Checked on this machine:

- 10 of 10 Node tests pass (`npm test`): business logic for login, users, products, stock, purchases, sales, returns, voids, cash book, expenses, accounts, reports, settings, persistence bytes and invalid input, plus receipt/A4 template and amount-in-words tests.
- UI was exercised in a real browser (Chromium through the Freebuff preview browser) at 1024×640 and 1500×950: login, home hub keys, product creation, POS sale, purchase, sale return, purchase return, invoice view, reports, expenses, cash in, cash out, accounts transfer, ledgers, backups and a full backup → restore → sign-in round trip.
- The production bundle builds (`npm run build`), Electron files pass syntax checks, and the Windows x64 package was created with a custom icon and version metadata.

**Not checked:** This build machine is Linux. The Windows `ShopPOS.exe` was created and inspected, but it was **not started on Windows**. Printing to a real thermal or A4 printer, PDF output, Windows file dialogs and the installed Windows font rendering were **not run**. Treat those as items to confirm on the target Windows PC. See [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md) for details and a short Windows acceptance checklist.

## Development

Requirements: Node.js 22 or newer (tested on Node 24), npm.

```bash
npm install
npm run dev        # browser preview at http://localhost:3001 (browser IndexedDB storage)
npm test           # business-logic tests (Node + sql.js)
npm run build      # production renderer bundle in dist/
npm run package:win  # build + Windows x64 folder in release/ShopPOS-win32-x64
```

The browser preview runs the same SQLite schema and business logic as the desktop app and stores the database bytes in IndexedDB. The desktop app uses Electron, writes `<userData>/data/shoppos.sqlite`, and runs all database work in the main process behind a preload bridge.

### Project layout

```
core/          Shared SQLite schema and business logic (schema.mjs, shop.mjs, helpers.mjs)
electron/      Desktop main process and preload bridge
src/           React renderer (pages, UI components, print templates, browser preview API)
tests/         Node test suite
scripts/       Windows packaging script
build/         Application icon
docs/          Installation guide, user manual, testing report, reference notes
screenshots/   Screens from browser verification
release/       Packaged Windows app and ZIP archives
```

## Default Login

- User name: `admin`
- Password: `admin123`

Change the password right after the first sign-in. ShopPOS is delivered without a code-signing certificate, so Windows may show a SmartScreen warning; see the installation guide.
