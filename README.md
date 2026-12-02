# DocuNest — Personal Document Vault (Next.js PWA + MongoDB + Cloudinary)

A private, mobile-first web app (installable PWA) for storing, organizing, and safely sharing important personal documents — including **Aadhaar Card, PAN Card, Driving License, Passport, 10th / 12th / B.Tech & Degree Marksheets**, and any custom document type.

## Features

- **Single Family Login + Member Profiles**:
  - One family login opens everyone's documents organized by **Family Member** (Self, Partner, Mom, Dad, Kids, etc.) plus a **Shared Family** space for household docs (Family Health Insurance, Ration Card, Property Papers, Vehicle RC).
  - Instant top **Family Profile Switcher** (`All Family`, individual members, `Shared`) with member badges on cards so you never mix up two Aadhaar/PAN cards.
  - **Optional Per-Member Profile PIN Lock** (Netflix-style): Any member can protect their private documents behind a personal 4–6 digit PIN enforced server-side on both document queries and file downloads.
- **Flexible Document Storage**:
  - Editable title, preset categories (**Govt IDs, Education, Financial, Medical, Other**), and **custom document types** (saved automatically for reuse).
  - **Front & Back / Multi-Page Grouping**: Keep both sides of an ID card or multi-page marksheet PDFs/photos inside a single document entry, with editable side labels and ordering.
  - Direct **Phone Camera Capture** or **Photo / PDF Upload**.
- **Private Cloudinary Storage**:
  - Uploads directly to Cloudinary as **`type: "authenticated"`** (never exposed as public URLs) into per-user folders (`docunest/<userId>`).
  - Files are streamed only to the signed-in owner via short-lived server-signed Cloudinary URLs (`/api/files/[docId]/[fileId]`).
  - Permanent deletion removes assets from Cloudinary automatically.
- **Privacy & Everyday Tools**:
  - **Privacy Blur Mode**: Blurs document previews and masks ID numbers (`•••• •••• 9012`) until tapped.
  - **One-Tap Copy**: Copy PAN, Aadhaar, DL, or Roll Number directly from cards or the Pinned Quick Access bar.
  - **KYC-Safe Watermarked Sharing**: Stamp a custom purpose + date watermark (e.g. *"For Bank KYC verification only • 01 Dec 2026"*) across images or PDFs right on the device before downloading or sharing via WhatsApp/email.
  - **Printable Front + Back A4 PDF**: Combines Front & Back ID card photos onto one clean printable A4 page.
  - **Share Packs / Bundles**: Group documents (e.g., *Job Joining Pack* = 10th + 12th + B.Tech + PAN + Aadhaar) and export a single merged PDF (optionally watermarked).
  - **Expiry Reminders**: Highlights expired or soon-to-expire Driving Licenses, Passports, or Insurance policies.
  - **30-Day Recycle Bin**: Soft-delete with instant Undo, Restore, and automatic 30-day purge.
  - **Quick Unlock PIN & Auto-Lock**: Optional 4–6 digit PIN keypad lock screen.

---

## Try Locally Right Away (Zero DB / Cloudinary Setup)

You can run the full app immediately without creating MongoDB or Cloudinary accounts! When `.env.local` is not configured, DocuNest automatically enables **Local Demo Mode** (stored locally in `.local-demo-vault/`):

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Open Family Demo Vault**, or sign in with:
- **Family Email**: `demo@docunest.app`
- **Password**: `demo1234`
- **Vault Quick Lock PIN**: `1234`
- **Dad's Profile Lock PIN** (demo of optional per-member lock): `4321`

Preloaded with **Ananya, Sourabh, Mom, Dad (PIN-locked)** & **Shared Family** documents (Aadhaar Front+Back, PAN, Driving License expiring soon, 10th/12th/B.Tech Marksheets, Dad's Passport, Family Health Insurance) and cross-member Share Packs.

---

## Production Setup (MongoDB + Private Cloudinary)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required variables in `.env.local`:

```env
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/docunest?retryWrites=true&w=majority
JWT_SECRET=<run: openssl rand -base64 32>
CLOUDINARY_CLOUD_NAME=<from Cloudinary dashboard>
CLOUDINARY_API_KEY=<from Cloudinary dashboard>
CLOUDINARY_API_SECRET=<from Cloudinary dashboard>
```

> **Free tiers work great:**
> - **MongoDB Atlas** free M0 cluster ([mongodb.com/atlas](https://www.mongodb.com/atlas))
> - **Cloudinary** free account ([cloudinary.com](https://cloudinary.com)) — copy Cloud Name, API Key, and API Secret from the Programmable Media dashboard.

### 3. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) (or open `http://<your-computer-lan-ip>:3000` from her phone on the same Wi-Fi to test touch interactions on real hardware!).

### 4. Install on Phone Home Screen (PWA)

Once deployed (e.g., on Vercel with the same env vars):
- **iPhone (Safari)**: Tap **Share** → **Add to Home Screen**
- **Android (Chrome)**: Tap **⋮ Menu** → **Install app**

## Scripts

```bash
npm run dev        # Start local dev server
npm run build      # Production build
npm run start      # Start production server
npm run typecheck  # TypeScript type-checking
npm test           # Run unit tests
```
