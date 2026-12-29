# TuitionDesk

A free, open-source, **offline-first** web app for coaching centers and independent tutors to manage monthly fees, attendance, homework, test marks, progress reports, syllabus progress, and parent WhatsApp updates—right from a phone or laptop browser.

No account required. No tracking. No ads. Your data stays locally in your browser unless you optionally connect your own Google Sheet.

## Key Features

- **Fee Management & Receipts**
  - Monthly fee tracker with Paid / Pending / Overdue / Partial / Advance / New student filters
  - Late fee and discount support with accurate collection-rate calculations
  - Branded printable/image/PDF receipts with unique receipt numbers and itemized fee breakdown
  - Payment mode split (UPI, Cash, Bank) and Income vs. Expense profit chart (dark-mode aware)
- **Attendance & Homework**
  - One-tap Daily Attendance (Present, Late, Absent, Off) with low-attendance flags and WhatsApp absence alerts
  - Daily Homework tracker with completion streaks and pending reminders
- **Tests, Marks, Syllabus & Study Sources**
  - Chapter tests with score validation, averages, top/lowest scores, weak-student alerts, and report cards
  - Built-in Class 6–8 NCERT chapter tracker and PDF links (`ncert.nic.in`) plus custom class/subject support
  - Local file previewer for PDF, Word (`.docx`, HTML-sanitized), Excel/CSV, PowerPoint, images, video, and audio
- **Parent Updates (WhatsApp)**
  - Ready-to-use English and Hinglish templates with dynamic variables (`{student}`, `{fee}`, `{attendance}`, `{result}`, `{testdate}`, `{upi}`, etc.)
  - Audience quick-picks (Fee Due, Overdue, Absent Today, Low Attendance, Weak in Tests, Birthday Today)
  - Custom saved templates, send queue, and message history
- **White-Label & Installable PWA**
  - First-run Setup Wizard to configure institute name, currency symbol, country code, UPI ID, and language
  - Custom logo upload (auto-trimmed transparency) and Light / Dark mode
  - Installable as a mobile/desktop app via Web App Manifest + Service Worker
- **Backup & Optional Cloud Sync**
  - Export/import JSON backups and export monthly/full CSV spreadsheets (with formula-injection protection)
  - Student CSV import with column mapping and preview
  - Storage usage meter for `localStorage` and `IndexedDB`
  - Optional **Google Sheets Auto-Sync** using your own token-protected Google Apps Script Web App
  - Optional **Gemini BYOK Screenshot Scan** to auto-read UPI payment screenshots using your own API key

## Quick Start (Hosting Publicly)

TuitionDesk is a zero-build static site. Deploy the repository root directly to any static host:

- **GitHub Pages:** Repository **Settings → Pages → Deploy from a branch (`main` / `/ (root)`)**.
- **Netlify / Cloudflare Pages / Vercel:** Connect this repo with no build command and publish directory `.`.
- **Local preview:**
  ```bash
  python3 -m http.server 8080
  ```
  Then open `http://localhost:8080`. (Service Worker & PWA install work on `https://` and `http://localhost`.)

## Optional Google Sheets Sync Setup

1. Create a new Google Sheet and open **Extensions → Apps Script**.
2. In TuitionDesk, open **Settings → Google Sheets Auto-Sync → Copy Protected Apps Script**.
3. Paste the script into Apps Script and replace `CHANGE_ME_TO_A_LONG_SECRET` with a strong secret token.
4. Click **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone** (protected by your secret `SYNC_TOKEN`)
5. Copy the `/exec` Web App URL and paste both the URL and your `SYNC_TOKEN` into TuitionDesk **Settings → Google Sheets Auto-Sync**.

> **Note:** For security, `settings.pin`, `settings.geminiApiKey`, and `settings.syncToken` are excluded from Google Sheets sync payloads and JSON backups. Uploaded file attachments (payment proofs, question papers, source PDFs) live in local `IndexedDB` and are not included in JSON backups or Sheets sync.

## Privacy & Security Model

- All core records stay locally inside your browser (`localStorage` + `IndexedDB`).
- Optional 4-digit startup PIN is stored as a salted SHA-256 hash with retry cooldown (intended as a casual screen lock, not encryption).
- `.docx` previews are sanitized via an element/attribute allowlist before rendering.
- Dynamic CDN viewer libraries (`pdf.js`, `mammoth`, `SheetJS 0.20.3`, `JSZip`) are loaded with verified SHA-384 Subresource Integrity (`integrity`) hashes.
- See [privacy.html](./privacy.html) for the full Privacy Policy & Terms of Use.

- **Material 3 Redesign & 4 Selectable Themes**
  - Switch anytime between **Royal Fintech** (indigo), **Minimal Slate** (Notion/Linear monochrome + cobalt), **Warm Editorial** (cream + terracotta), and **Obsidian Dark** (deep dark + emerald/sky) via the top-bar palette button, onboarding wizard, or Settings
  - Hero collection overview card, quick-action tiles, Material 3 pill bottom navigation, bottom sheets with drag handle, and contextual Floating Action Button
- **Native Android APK (`android/`)**
  - Zero-dependency Android WebView wrapper (`com.tuitiondesk.app`, minSdk 24 / targetSdk 35)
  - Bundles the full app 100% offline under a secure virtual HTTPS origin (`https://appassets.tuitiondesk.app/`) so `localStorage`, `IndexedDB`, and SHA-256 PIN hashing all work seamlessly
  - Native bridges for **Downloads saving** (`MediaStore`), **WhatsApp PNG receipt sharing** (`SharedFileProvider`), **dynamic status/nav bar theming**, **file uploads**, and **hardware back button** handling

## Android APK

Download the signed APK (`tuitiondesk-v2.1.0.apk`, ~819 KB) directly from [`releases/tuitiondesk-v2.1.0.apk`](./releases/tuitiondesk-v2.1.0.apk), or rebuild locally with Android SDK 35:

```bash
chmod +x android/build.sh
./android/build.sh
# Output: android/dist/tuitiondesk-v2.1.0.apk
```

- Works **100% offline**; edits queue locally with a live count (`Offline (N)`) and **automatically sync + merge** with the server as soon as internet reconnects (using Android's native `ConnectivityManager.NetworkCallback`, `online`/`focus`/`visibilitychange`, SW Background Sync, and exponential backoff retries).
- Supports both the built-in protected Google Apps Script (`LockService` + `SYNC_TOKEN`) and any custom HTTPS server implementing `GET ?token=...` and `POST { token, state }`.

> Note: Release builds should be signed with your own private release keystore (`KEYSTORE_PATH=... KEYSTORE_PASS=... KEYSTORE_ALIAS=... ./android/build.sh`) before Play Store distribution.

## Project Structure

```text
.
├── tuition-for-all.html  # Main Material 3 application (HTML, CSS, JS)
├── index.html            # Redirects root URL (e.g. GitHub Pages) to tuition-for-all.html
├── manifest.json         # PWA Web App Manifest
├── sw.js                 # Offline Service Worker (app shell)
├── privacy.html          # Privacy Policy & Terms of Use
├── icons/                # SVG mark, PWA PNG icons, Apple touch icon, OG image
├── android/              # Zero-dependency native Android APK wrapper & build.sh
├── README.md
└── LICENSE
```

## Contributing & License

Issues and pull requests are welcome. Licensed under the [MIT License](./LICENSE).