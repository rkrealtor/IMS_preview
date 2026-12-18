# Property Inventory Manager 2.0

A searchable, cross-linked view of your flats, tenancies, registered agreements and clients.
Your Excel workbooks stay the database. The app only reads them — it never changes or uploads them.

* **One file, no installation.** `index.html` runs in any modern browser, offline.
* **Password-protected workbooks.** Opens Excel files saved with *Encrypt with Password* (AES-256), checks their integrity, and never stores the password.
* **Publish on GitHub Pages safely.** Upload the encrypted workbooks with the app; visitors get a password screen, and the data is decrypted only inside their browser.
* **Runs everywhere.** Windows, macOS, Linux (Edge, Chrome, Firefox, Safari) and, from the hosted site, Android and iPhone/iPad. It can be installed to the home screen and works offline after the first visit.

---

## What is in this folder

| Item | What it is |
|---|---|
| `index.html` | **The app.** Double-click to open. Everything (code, styles, Excel reader, encryption) is inside this one file. |
| `templates/Property_Inventory_Template.xlsx` | Blank workbook with the right headings: *Inventory* (flats), *Agreements* (register), *Building Codes*, plus *Column Guide*, *Agreements Guide* and *SOP*. |
| `demo-data/` | Fictional sample workbooks (not encrypted) to try the app offline. |
| `Documents/` | Fictional sample agreement files, opened from the *File Name* column when you use the app offline. |
| `data/` | **For the website.** Encrypted workbooks plus `manifest.json`, which lists them. The demo password is `demo password 2026`. Replace these with your own encrypted files. |
| `docs/` | **For the website.** Encrypted agreement documents (`*.enc`). |
| `manifest.webmanifest`, `sw.js`, `icons/` | Let phones install the website and open it offline. |
| `source/` | Readable source code, tests and build script, for maintenance. Not needed to use the app. |
| `.nojekyll` | Tells GitHub Pages to serve the files exactly as they are. |

---

## Using it on your computer (offline)

1. Unzip the folder anywhere (for example `C:\RealEstate\`). Don’t run it from inside the zip.
2. Double-click `index.html`. Edge or Chrome is recommended; Firefox and Safari also work.
3. Click **Choose Excel files** and select your workbooks. You can choose several at once, or drag them onto the window. Password-protected files ask for the password.
   * **Edge/Chrome tip:** click **Link a data folder** instead. Every `.xlsx` in that folder opens, the app reopens them next time, and it notices when you save a change in Excel.
4. To open agreement documents, keep them in the `Documents` folder next to `index.html`, or link any folder under **Settings › Link documents folder** (Edge/Chrome). Linking also lets the app check that every file named in the sheet actually exists.

**Daily routine:** edit in Excel → save → click **Refresh**. Check **Renewals** weekly and **Data Check** after edits.

## What the app reads

The app recognises each sheet by its **column headings** (in any of the first 20 rows, any column order), not by sheet or file name:

* **Flats sheet** – one row per flat: *Building Name, Building Code, Wing Name, Flat Number, BHK Type, Area (sq ft), Owner Name, Owner Contact Number, Current Status, Tenant Name, Tenant Contact Number, Tenancy Start Date, Tenancy End Date, Monthly Rent (INR), File Name, Remarks*. A *Property Description* column is also understood: when Building, Wing or Flat are empty, they are read from the description and flagged so you can confirm them.
* **Agreement registers** – one row per registered agreement, like your *Corporate Rentals*, *Entities & Institutions* and *Individual Tenants* sheets (client/tenant, building, code, wing, flat, owner, rent, deposit, escalation, tenure, start/end dates, document no., registration details…).
* **Building Codes** master list – used to group different spellings of the same building.
* **Summary sheets** built with formulas are skipped. Every total is recalculated from the detail rows, so totals can’t go stale.

Old `.xls` files must be saved as `.xlsx` first. `.csv` files also work.

## The screens

| Tab | Use it to |
|---|---|
| **Overview** | Key numbers, “what the data suggests”, expiries for the next 12 months, agreements by year, top buildings and clients. Every number is clickable. |
| **Flats** | Search and filter flats; table or *stack map* (every flat as a tile by building and wing). Availability panel: vacant now, free by a date, ending in a month, lapsed. |
| **Agreements** | The full register with status worked out from the dates, current rent including escalations, and links to the flat, building and client. |
| **Clients** | One row per client: number of agreements and flats, current tenancies, current rent, buildings, next expiry. |
| **Buildings** | Per-building summary and a flat map that combines the flats sheet with the registry. |
| **Renewals** | What ends in the next 30/60/90/180/365 days, with phone numbers. |
| **Data Check** | Every problem found, with the Excel file, sheet and row, and how to fix it. |
| **Files** | What was loaded, how each sheet was understood, encryption and integrity status, file fingerprints. |

The **As of** date at the top sets the day used for status, days left and availability. Change it to see the portfolio on any past or future date.

**Exports:** the *Excel* and *CSV* buttons save exactly the rows on screen with the visible columns. Excel exports also include a sheet describing the search and filters used.

### How results are worked out (so you can trust them)

* **Active / Expired / Upcoming / Not stated** come from the start and end dates on the *As of* date. (On your registry files this matches the workbook’s own *AGREEMENT STATUS* column for all 3,262 rows.)
* **Superseded:** an agreement still within its dates, but a later agreement on the same flat has already started. The later one is the **current** tenancy; only current tenancies count towards occupancy and rent totals.
* **Rent now (est.):** for a schedule like `57,000 → 61,560 → 66,485`, each step applies for 12 months from the start date.
* **Joint licensees** appear once per company in the register. Each registered document is counted only once in portfolio totals.
* **Flats ↔ agreements** are matched on building code (or name) + wing + flat number. `B-1602` in wing B matches `1602`.
* **Very large rents (₹20 lakh+/month)** are flagged, because some registry rows hold whole-building leases or values taken from the registry consideration amount. Search `is:large` to review them.

### Search box

Type plain words, or combine fields. Click the examples on the **Help** tab to try them.

```
sunrise 2bhk                          words anywhere in the row
building:sunrise bhk:2 status:rental  fields
bhk:2,3                               comma = OR inside a field
building:sunrise OR building:palm     OR between groups;  -building:lotus = NOT
rent:40k-60k   rent>=1.5L   area>900  numbers (k, L/lakh, cr)
end<=+60d   end:2027-03   end:mar-2027   end:thismonth   free<=2027-04-01
is:current is:corporate end<=+90d     agreements
client:infosys   is:superseded   is:large
has:file   missing:phone   is:lapsed   is:mismatch
```

The grey chips under the box show how the search was understood. An unknown field or unreadable value shows a warning instead of a silently wrong result.

---

## Protecting your workbooks with a password

Use **either** method. Both produce the same standard AES-256 encryption that Excel, LibreOffice and this app open.

* **In Excel (Windows/Mac):** *File › Info › Protect Workbook › Encrypt with Password*, then save.
* **In the app (any computer, no Excel needed):** *Settings › Encrypt a workbook…* – choose the file, type the password twice, and an encrypted copy is downloaded. The app decrypts the copy again to verify it before saving.

> “Protect Sheet” and “Protect Workbook structure” in Excel are **not** encryption: anyone can read the data. Only *Encrypt with Password* protects the contents.

**Choose a strong pass-phrase:** at least 12 characters; four or more random words is best (e.g. `copper lantern monsoon fifty`). Anyone who downloads the file from a public website can try passwords offline, so length is what keeps them out. There is **no recovery** if the password is lost — keep it in a password manager.

---

## Publishing on GitHub Pages (with a password)

1. **Encrypt each workbook** (see above). Use the same password for all of them so one password unlocks the site.
2. **Put the encrypted workbooks in `data/`** (delete the demo files) and update `data/manifest.json`. *Settings › Create manifest.json…* writes it for you:
   ```json
   {
     "title": "My Property Inventory",
     "files": ["Inventory.xlsx", "CorporateClients.xlsx", "NonCorporateClients.xlsx"],
     "documents": { "folder": "docs/", "encrypted": true },
     "autoLockMinutes": 15
   }
   ```
3. **Documents (optional):** *Settings › Encrypt documents…* encrypts agreement PDFs/scans with the same password into a `.zip`. Unzip it into `docs/` (delete the demo `.enc` files). Each file is stored as `name.pdf.enc`.
4. **Delete the plain sample folders before uploading:** `Documents/` and `demo-data/` hold fictional samples. **Never put real, unencrypted documents or workbooks in the repository.**
5. **Create the site:** on github.com create a repository → *Add file › Upload files* → drag in everything from this folder (including `.nojekyll`) → *Commit*. Then *Settings › Pages › Build and deployment › Deploy from a branch › `main` / `(root)` › Save*. After a minute the site is at `https://<your-name>.github.io/<repository>/`.
6. **Updating data later:** encrypt the new version, upload it to `data/` with the same name (replace), commit. Visitors click **Refresh**.

**What visitors see:** a password screen. The browser downloads the encrypted files, checks the password and the file’s integrity code, decrypts in memory, and locks itself after the idle time in `manifest.json`. Nothing is sent back to any server.

**Built-in safeguards on the hosted site:**
* The app **refuses to display any data file that isn’t encrypted** (it shows an error in *Files*), so an accidental plain upload is not shown on the site. Note that the plain file would still be downloadable from GitHub and kept in the repository history — delete it and, if it held real data, treat that data as exposed.
* A strict content-security policy blocks the page from contacting any other website.
* Several wrong passwords in a row add a growing wait before the next attempt.

**Be aware:**
* On a public repository anyone can download the **encrypted** files. They are useless without the password, which is why a long pass-phrase matters.
* GitHub keeps every version ever committed. Upload only encrypted files, from the very first commit.
* A private repository does not hide a GitHub Pages site on most plans; rely on the encryption, not on the repository being private.

## Phones and tablets (Android, iPhone, iPad)

Open the GitHub Pages address in Chrome (Android) or Safari (iPhone/iPad), unlock, then:
* **Android/Chrome:** menu ⋮ › *Add to Home screen* / *Install app*.
* **iPhone/iPad/Safari:** Share › *Add to Home Screen*.

It then opens like an app and works offline with the last downloaded (still encrypted) data. Opening local files on a phone also works via **Choose Excel files**.

## Settings

Theme (light/dark/system), auto-lock time, rows per page, documents folder, and the tools: *Encrypt a workbook*, *Encrypt documents*, *Create manifest.json*, *Blank template*. Only preferences, saved searches and folder links are stored in the browser; data and passwords never are. *Forget saved settings and folder links* clears them.

## Troubleshooting

| Problem | Fix |
|---|---|
| “This is an old Excel 97-2003 (.xls) file” | Open in Excel › *Save As* › *Excel Workbook (.xlsx)*. |
| “This is a web page, not an Excel file” | The download failed or you saved a GitHub page instead of the raw file. Download it again. |
| “Wrong password” | Check Caps Lock and the keyboard language. Passwords are case-sensitive. |
| “Failed its integrity check” | The encrypted file is damaged or was altered. Replace it with a fresh copy. |
| A sheet is not recognised | *Files* tab › *Sheets* shows how each sheet was understood and which columns were ignored. Make sure the headings match the template. |
| Agreement file won’t open offline | Keep it in `Documents/` next to `index.html` (or link the folder in Settings). File names must match exactly. |
| Website still shows old data | Click **Refresh**; GitHub Pages can take a minute or two to publish a new commit. |

Back up the whole folder regularly (USB drive or cloud folder).

---

## For maintainers

* `source/src/` – the code: `crypto.js` (SHA-1/256/512, HMAC, PBKDF2, AES), `cfb.js` (OLE compound files), `officecrypto.js` (Office encryption, MS-OFFCRYPTO Agile and Standard), `xlsx.js` (Excel reader/writer), `model.js` (sheet detection, linking, status, checks), `query.js` (search language), `docvault.js` (document encryption), `app-*.js` (interface), `styles.css`, `index.template.html`, `sw.js`.
* Build: `cd source && npm install && node build.mjs ..` regenerates `../index.html` (inlines everything and computes the content-security-policy hash). Run `node tools/package.mjs` from a checkout with `demo/` to rebuild the whole package.
* Tests: `node test/t_crypto.js` and `node test/t_query.js` (unit tests); `node test/browser.mjs file:///…/index.html` (headless Chrome walkthrough).
* The only third-party code is **fflate 0.8.4** (zip, MIT licence, see `THIRD_PARTY_LICENSE_fflate.txt`). Everything else, including the Excel reader and the encryption, is plain JavaScript with no external dependencies, so the app keeps working without updates.
* Verified during development: crypto functions against Node’s built-in crypto; decryption and encryption against *msoffcrypto-tool* in both directions, including tamper detection; app-encrypted workbooks open in LibreOffice with the password; the Excel reader matches *openpyxl* on every cell of the supplied workbooks (128,872 cells).

Version 2.0.0
