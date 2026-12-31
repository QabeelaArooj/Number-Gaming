# ShopPOS Medicine Business Update

## Windows CMD setup

1. Extract this ZIP to a folder such as `F:\Downloads\ShopPOS-Medicine-Business-Updated`.
2. Open CMD and run:

```cmd
cd /d F:\Downloads\ShopPOS-Medicine-Business-Updated
npm ci
npm test
npm run build
npm start
```

`npm start` builds the Vite application and opens the Electron desktop app.

## What changed

- Customer Town field is saved in SQLite, shown in the customer list and POS customer summary, and printed on sale invoices.
- Medicine product fields: generic name, manufacturer/company, batch number, manufacturing date and expiry date.
- Medicine Booking and Order entry with customer/town, products, quantity, rate, discount, status, booking/order receiver and assignment.
- Employee Activity Log for booking/order creation and updates.
- New role permissions for Bookings, Orders and Activity Log.
- Existing ShopPOS menu and component design are retained.

## Database safety

The new schema migration is additive (version 2). It adds columns and new tables; it does not drop existing tables or delete customer, product, sale, purchase or ledger records. Before first launch, make a backup using the existing Backup & Restore screen or copy the existing SQLite database file while ShopPOS is closed.

## Important limitations before live use

- Batch number and expiry are currently stored as product-level metadata, not as a full multi-batch inventory ledger. Booking/order lines snapshot batch and expiry, but sales stock is not yet deducted by batch.
- The booking/order workflow is a first functional layer. Approval/delivery actor columns exist, but dedicated multi-step approval and dispatch screens are not yet complete.
- A complete npm test/build could not be verified in the build environment because `npm ci` timed out and the local `sql.js` package was unavailable. Run the commands above on Windows and do not use for live medicine transactions until the build and workflow tests pass.
