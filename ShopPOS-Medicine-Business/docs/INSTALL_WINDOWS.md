# ShopPOS 1.0.0 — Windows Installation Guide

ShopPOS is delivered as a portable Windows application. There is no installer wizard and no internet download during setup.

## 1. What you need

- Windows 10 or Windows 11, 64-bit
- About 1 GB of free disk space for the application and your data
- A printer (optional): 80 mm / 58 mm thermal receipt printer for receipts and A4 for invoices, reports and barcode labels

## 2. Install

1. Copy `ShopPOS-1.0.0-Windows-x64-Portable.zip` to the shop computer.
2. Right-click the ZIP and choose **Extract All…**. Extract to a normal folder such as `C:\ShopPOS`.
   - Do not run `ShopPOS.exe` from inside the ZIP preview; Windows will fail or run in a temporary folder.
3. Open the extracted folder `ShopPOS-win32-x64`.
4. Double-click **ShopPOS.exe**. Optionally right-click it → **Send to → Desktop (create shortcut)**.
5. Sign in with:
   - User name: `admin`
   - Password: `admin123`
6. Immediately open **UTILITIES → Users & Permissions → Edit / Password**, enter a new password and save it.

The first run automatically creates the SQLite database, default accounts (`Cash in Hand`, `Bank Account`), 8 categories, 9 units, 14 starter products, the Walk-in Customer and the admin user. Nothing else needs to be configured before billing.

## 3. Windows security notes (read this)

ShopPOS is **not code-signed**. A code-signing certificate is a paid certificate from a trusted authority, and this build has none.

- **SmartScreen:** On first launch Windows may show “Windows protected your PC”. Click **More info → Run anyway**.
- **Smart App Control (Windows 11):** If Smart App Control is switched on, it may block unsigned applications with a message that the app cannot be trusted. In that case, Smart App Control must be turned off in Windows Security (App & browser control → Smart App Control) before ShopPOS can run. Only do this if you trust the source of this build.
- **Antivirus:** Some antivirus tools flag new, unsigned executables. Restore/allow the file if your security policy permits it.

## 4. Where your data lives

| Item | Location on Windows |
| --- | --- |
| Live database | `%APPDATA%\ShopPOS\data\shoppos.sqlite` |
| Previous database copy (fallback) | `%APPDATA%\ShopPOS\data\shoppos.sqlite.bak` |
| Automatic startup backups | `%APPDATA%\ShopPOS\backups\auto-YYYYMMDDHHMMSS.sqlite` |
| Safety copy before a restore | `%APPDATA%\ShopPOS\backups\before-restore-YYYYMMDDHHMMSS.sqlite` |
| Application files | The folder where you extracted the ZIP |

`%APPDATA%` is usually `C:\Users\<your user>\AppData\Roaming`. In **UTILITIES → Backup & Restore**, the desktop app shows the exact paths and has buttons to open both folders.

- Every saved change is written to a temporary file and then renamed over the database (atomic save). The previous file is kept as `.bak`.
- Each time the app starts, it makes an automatic backup and keeps the latest 12.
- The database is a normal SQLite file. You can copy it for safekeeping, but use **Backup & Restore** for supported backups and restores.

## 5. Backups

### Make a backup

1. Open **UTILITIES → Backup & Restore**.
2. Click **Choose Folder & Save Backup…**.
3. Choose a safe location such as a USB drive or a second folder, and save the `.sqlite` file.
4. Keep a copy outside the shop computer. A weekly backup is a good habit.

### Restore a backup

1. Open **UTILITIES → Backup & Restore**.
2. Click **Choose Backup File & Restore…**, confirm, then select a ShopPOS `.sqlite` backup.
3. ShopPOS checks the file before using it and saves a `before-restore` copy of the current data first.
4. After a successful restore you are signed out. Sign in with an account from the restored database (for example `admin`).

Do not restore an unrelated SQLite file. ShopPOS rejects it and leaves the current data unchanged.

### Move to a new computer

1. On the old computer, make a backup and copy the `.sqlite` file to the new computer.
2. Extract ShopPOS on the new computer and start it once.
3. Restore the backup file as described above.

## 6. Printers and paper

- **Thermal receipt:** Install the printer with its Windows driver and set it as the default printer if you want receipts to go there directly. In ShopPOS, use **Save + Print Receipt** or the **Receipt** button. The receipt template is designed for 80 mm width; 58 mm printers work too but lines wrap more. Set the roll width (58 or 80 mm; 50–120 mm accepted) in **Shop Settings → Defaults & Printing** if needed.
- **A4 invoices, reports, barcode labels and purchase vouchers:** Use **Save + A4**, **A4**, **Print Report**, **Print**, or **Save A4 Sheet as PDF**. Choose the normal A4 printer in the Windows print dialog.
- **PDF:** ShopPOS asks where to save the PDF, then creates it directly without showing the print dialog.
- Receipt/A4 templates contain print CSS. Make sure the printer driver paper size matches the paper you use.

## 7. Reset, forgot password, uninstall

- **Forgot admin password:** If another administrator exists, sign in with it and reset the password. If no administrator can sign in, restore a backup made before the password was lost. Keep at least one backup and change the default password at setup.
- **Start with fresh data:** Close ShopPOS. Make a backup first. Rename `%APPDATA%\ShopPOS\data\shoppos.sqlite` to something else (for example `shoppos-old.sqlite`), then start ShopPOS again. A new seeded database is created. Delete the old file only when you are sure you do not need it.
- **Uninstall:** Close ShopPOS and delete the extracted application folder. To remove data too, delete `%APPDATA%\ShopPOS`. Removing the app folder alone keeps your data for a future reinstall.

## 8. Not verified on Windows in this build

The package was built on Linux. The following must be checked once on the target Windows computer:

1. First launch with SmartScreen / Smart App Control.
2. Login, product creation, one sale and one purchase.
3. Receipt printing on the actual thermal printer, A4 printing and PDF save.
4. Backup save dialog, restore dialog and the data folder buttons.
5. Barcode label printing and CSV export save dialog.

The [Testing Report](TESTING_REPORT.md) lists what was checked here and the exact Windows acceptance checklist.
