# Reference Video Analysis and Unclear Features

The user asked for the complete working software shown in the reference video, including the features explained verbally by the speaker — not only a similar-looking interface. This note records what was actually observed, what was built from it, and what remains unclear. Unclear items are listed here instead of being guessed or silently invented.

## 1. Source material studied

- `reference/reference.mp4`: 385 seconds, portrait phone recording (478 × 850), with sound.
- Frames were extracted and reviewed in contact sheets (`frames/sheets/`); close-ups were rectified for UI details (`frames/rect_*.jpg`).
- Audio was transcribed with a small Whisper model (`reference/transcribe_small_ur.log`, `reference/transcript_small_ur.json`). The medium model could not run on this machine (out of memory), so the transcript is weak and many Urdu/English sentences are incomplete.

Because of the low resolution and weak transcript, the reconstruction is based on what is clearly visible in frames plus the small number of verbal points that could be understood with confidence. Exact pixel parity is not claimed.

## 2. What was clearly visible and recreated

- Shop identity: **AL-SAEED TRADERS**, **MIANWALI**, “General Store & Wholesale”, “Developed by SoftTech Services”.
- Title bar reading “MIANWALI | AL-SAEED TRADERS” over a classic menu screen.
- Home hub with a Bismillah panel, shop-name pill, SP logo mark, developer credit, menu box with numbered keys, and the top tabs **HOME | ENTRY | EDIT | MASTERS | REPORTS | UTILITIES** (MASTERS is an addition, see below).
- Parchment/beige dotted background, deep teal and magenta accents, gold/teal beveled classic buttons, double-line borders, serif headings and compact table grids — not a modern flat dashboard.
- Sale Invoice screen with product search on the left (name/code/barcode, stock shown per product) and current bill on the right, customer selection and payment area.
- Reports screen with a left list of report categories and date filters.
- An EDIT area and a UTILITIES area reached from the main menu.
- A status bar showing local/offline state and the signed-in user.
- Speaker points that could be understood: save/print the bill, check stock availability before selling, item rate/price entry, offline local data/work without internet, and keep backups.

## 3. Functional coverage built for the 26 requested modules

All requested modules are present and tested at the business-logic level; see [TESTING_REPORT.md](TESTING_REPORT.md).

- Dashboard, POS / Sale Billing, Products, Categories & Units, Barcodes, Stock, Purchases, Purchase Returns, Sale Returns
- Customers, Suppliers, Customer and Supplier Ledgers, Cash In/Out, Expenses, Accounts
- Daily / Weekly / Monthly Sales, Purchase, Expenses, Profit & Loss, Stock and Outstanding reports
- Invoice Management with reprint, return and void
- Thermal receipt and A4 invoice printing (HTML templates; not physically printed in this build)
- Login and permissions, Backup & Restore, Shop Settings

## 4. Deliberate adaptations

| Reference | ShopPOS 1.0.0 | Reason |
| --- | --- | --- |
| Main menu keys 1 ENTRY, 2 EDIT, 3 UTILITIES, 4 REPORTS, X EXIT | Same keys, plus **M MASTERS** | Keeps the reference order and adds one key for the extra product/party/account masters required by the 26-module brief. Top tabs also include MASTERS. |
| SP monogram logo in the video | New SP icon drawn for ShopPOS | The original logo artwork was not available at usable quality; the icon follows the same beige/teal/gold palette. |
| Single shop, offline | Single shop, offline | No online service was integrated. |
| Reference runs as a desktop counter program | Electron desktop app for Windows 10/11 x64 | Same offline local-counter model. |

## 5. Unclear or missing features (not guessed)

These items appeared or may have appeared in the video/audio, but could not be established with confidence. They are **not implemented** unless stated. If you can point to the timestamp or describe the exact behaviour, each can be added as a separate, clearly specified change.

1. **Online client / support connection.** The transcript hints at something online (client/support connection or online service). The words and screen are not clear. ShopPOS is fully offline and has no remote support, remote login or cloud connection.
2. **“Heads” / advanced accounting heads.** An accounting-heads or chart-of-accounts screen may have been mentioned. ShopPOS uses two default accounts (Cash in Hand, Bank Account) that can be added to and transferred between, plus fixed expense categories with a free-text option. There is no custom “Heads” ledger tree or journal-entry screen.
3. **Batch-wise / free invoice variants.** Batch or lot tracking could not be confirmed, and no separate “free invoice” or non-stock invoice document type is present. POS supports standard invoices with editable price, line discount, invoice discount, tax, partial payment, credit sales and returns. There is no batch/expiry-lot inventory; expiry is available only as a stock-adjustment type.
4. **Exact EDIT-menu actions.** The EDIT menu was visible, but every action the speaker described could not be recovered. Implemented edit operations: view/reprint/return/void an invoice, correct stock with a movement, edit products/categories/units/parties/accounts, barcodes, purchases and purchase returns, and reopen POS. Direct item-by-item editing of a saved invoice is not provided; use Sale Return or Void + new bill so stock and ledgers stay correct.
5. **“Share / send invoice” on WhatsApp or SMS.** The transcript hints at sending or sharing an invoice. No WhatsApp/SMS/email sending is implemented. The app prints receipts/A4 invoices and saves PDFs; you can share the PDF manually.
6. **Additional payment wallets.** Cash, Card, Bank Transfer and Credit are supported. Wallet services (for example Easypaisa/JazzCash) were not confirmed and are not integrated as separate payment channels; you can record them as Bank Transfer or Other cash method where appropriate.
7. **Urdu/RTL interface.** The reference shows Bismillah in Arabic and the speakers talk in Urdu, but it is not clear that the whole UI was Urdu. ShopPOS uses English labels with Arabic Bismillah text and does not include a full Urdu translation or RTL layout.
8. **Exact report layouts and formulas.** Report categories were visible, but not every column or calculation could be read from the recording. ShopPOS uses standard retail formulas documented in the User Manual; exact agreement with the reference program's internal numbers is not claimed.
9. **Backup format and cloud backup.** Offline backup is implemented as a single `.sqlite` file plus automated startup copies. Online/cloud backup was not implemented.
10. **Multi-user / multi-computer sync.** The app supports multiple local user accounts with permissions on one computer. Several computers sharing one live database over a network are not supported.

## 6. Fidelity limits

- The reference is a portrait phone recording of a desktop screen; text below roughly 12 px in the source is unreadable.
- Fonts, icon shapes, spacing and exact button wording are recreated to match the style and flow, not copied pixel for pixel.
- The reference likely contains additional small shortcuts and labels that were not readable. Those are not represented as working features.

If a missing item matters for your shop, describe its exact screen, inputs and expected result (or give the video timestamp). It can then be implemented and tested as a clearly scoped addition.
