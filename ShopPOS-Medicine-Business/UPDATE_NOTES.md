# Medicine Business Update 1.1.0

This update adds a medicine-business extension while retaining the existing Electron + React + Vite + SQL.js architecture and the reference-style desktop menu.

## Added
- Customer town field with a safe additive SQLite migration.
- Medicine product metadata: generic name, manufacturer/company, batch number, manufacturing date and expiry date.
- Medicine Booking and Order screens.
- Booking/order employee attribution: created/received by and assignment; order approval/delivery actor columns are available in the database.
- Read-only Employee Activity Log for booking/order creation and updates.
- New permissions for bookings, orders and activity log.

## Data safety
- Migration version 2 only adds columns and new tables; it does not delete or reset existing business records.
- Back up the existing SQLite database before first launch of this version. The app applies the migration automatically.

## Important scope note
- Batch and expiry metadata currently lives on the product record, while booking/order line items snapshot batch and expiry text. This is not yet a full multi-batch inventory ledger or batch-specific stock deduction system. Do not use it as a substitute for regulated pharmaceutical batch reconciliation until that workflow is implemented and tested.
- A full build/test run could not be completed in the preparation environment because dependency installation timed out and the local `sql.js` package was unavailable. Run `npm ci`, `npm test`, and `npm run build` on the target Windows machine before using it for live business transactions.
