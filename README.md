# Etna Group — Real Estate Website

**Live site:** [https://etnagroup-ks.com](https://etnagroup-ks.com) · [https://donardk.github.io/etnagroup-ks.com/](https://donardk.github.io/etnagroup-ks.com/)

A React website for **Etna Group** — the Kosovo-based company that **builds and sells** its own residential complexes. The site showcases those projects, interactive building maps, apartment floor-plan PDFs, a contact form, and **Etna** — a floating AI assistant that answers questions in Albanian or English and links to matching planimetri.

---

## Contents

1. [Overview](#overview)
2. [Tech stack](#tech-stack)
3. [Project structure](#project-structure)
4. [Pages and routes](#pages-and-routes)
5. [Data and content](#data-and-content)
6. [Media (Cloudflare R2)](#media-cloudflare-r2)
7. [AI chat assistant (Etna)](#ai-chat-assistant-etna)
8. [Contact form (EmailJS)](#contact-form-emailjs)
9. [Local development](#local-development)
10. [Building for production](#building-for-production)
11. [Deployment](#deployment)
12. [Updating content](#updating-content)
13. [Troubleshooting](#troubleshooting)

---

## Overview

**Etna Group** is a construction and real-estate developer in Kosovo: it designs, builds, and directly sells apartments in its own residence projects (Elsa, Tiani, Tara, Joni, and the completed Etna Residence in Fushë Kosovë). This repository is the public marketing website for those developments — not a third-party listing portal.

The site is a **React single-page application** (SPA). Project and apartment data is bundled from TypeScript files at build time. Images and video are served from a Cloudflare R2 CDN. The contact form uses EmailJS (with a mailto fallback).

The **Etna** AI assistant runs on a **Cloudflare Pages Function** (`POST /api/chat`) backed by Workers AI. It is available on the production Cloudflare Pages deployment (`etnagroup-ks.com`). The GitHub Pages mirror serves the static frontend only — the chat API is not available there.

---

## Tech stack

| Layer | Technology |
|-------|------------|
| Framework | React 19 + TypeScript |
| Build tool | Vite 7 |
| Styling | Tailwind CSS |
| Animations | Framer Motion |
| Routing | React Router 7 |
| Contact form | EmailJS |
| AI assistant | Cloudflare Workers AI (`@cf/google/gemma-4-26b-a4b-it`) via Pages Functions |
| Media CDN | Cloudflare R2 (`media.etnagroup-ks.com`) |
| Hosting (production) | Cloudflare Pages (`client/wrangler.toml`) |
| Hosting (mirror) | GitHub Pages (CI on push to `main`) |

---

## Project structure

```
etnagroup-ks.com/
├── client/
│   ├── src/
│   │   ├── pages/              # Route pages
│   │   ├── components/
│   │   │   ├── chat/           # ChatWidget (floating Etna assistant)
│   │   │   └── layout/         # Navbar, footer, etc.
│   │   ├── data/
│   │   │   ├── apartmentCatalog.ts  # Single source of truth for apartment PDFs
│   │   │   ├── apartmentSpecs.ts    # Auto-generated room/layout specs per PDF
│   │   │   ├── projects.ts
│   │   │   └── …               # Per-project re-exports from apartmentCatalog
│   │   ├── hooks/
│   │   └── utils/              # assetUrl(), chat helpers
│   ├── functions/
│   │   └── api/chat.ts         # Cloudflare Pages Function — Workers AI backend
│   ├── scripts/
│   │   └── extract-apartment-specs.mjs
│   ├── public/                 # PDFs, CNAME, .htaccess, _headers
│   ├── gh-pages-404.html       # SPA redirect shim, copied to dist/404.html by the GitHub Pages workflows only
│   ├── wrangler.toml           # Cloudflare Pages config (AI binding, build output)
│   └── package.json
├── .github/workflows/          # GitHub Pages deploy workflows
└── README.md
```

---

## Pages and routes

| Path | Page |
|------|------|
| `/` | Home |
| `/projektet/:id` | Project detail (`elsa`, `tiani`, `tara`, `joni`) |
| `/per-ne` | About |
| `/kontakt` | Contact |
| `/elsaresidence-bllokua` … `bllokue` | Elsa Residence blocks A–E |
| `/tianiresidence-blloku-a`, `blloku-b` | Tiani Residence blocks |
| `/tararesidence-apartments` | Tara Residence apartments |
| `/joniresidence-kati-1` … `kati-6` | Joni Residence floors |
| `/qr-code` | QR code page (no navbar/footer) |

Legacy redirects are defined in `client/src/App.tsx` for old URLs.

The floating **Etna** chat widget and the navbar **Bisedo me mua** button are shown on all pages except `/qr-code`.

---

## Data and content

All content is static TypeScript data — no database.

| File | Purpose |
|------|---------|
| `client/src/data/projects.ts` | Project listings, descriptions, availability |
| `client/src/data/apartmentCatalog.ts` | **Single source of truth** for all apartment PDFs (used by pages, chat, and per-project data files) |
| `client/src/data/apartmentSpecs.ts` | Per-apartment room counts and areas (auto-generated from PDFs — see [Updating content](#updating-content)) |
| `client/src/data/residenceVisuals.ts` | Hero images per residence |
| `client/src/data/elsaApartmentPdfs.ts` | Re-exports Elsa block lists from `apartmentCatalog.ts` |
| `client/src/data/joniApartmentPdfs.ts` | Re-exports Joni floor lists from `apartmentCatalog.ts` |

Apartment PDFs live in `client/public/Residences Apartments/` and are copied into the build output.

**Naming convention:** `{Building}-{Block}-{area}m².pdf` (e.g. `Elsa-A-66.39m².pdf`, `Tiani-B-88.0m².pdf`). Tara uses `Tara-{area}m².pdf`; Joni uses `Joni-K1-{area}m².pdf` (floor groups: `K1`, `K1-6`, `K2-6`).

---

## Media (Cloudflare R2)

Large media (images, video, SVGs) is hosted on R2 at `https://media.etnagroup-ks.com`. The `assetUrl()` helper in `client/src/utils/assetUrl.ts` resolves paths to the CDN.

During production builds, Vite strips heavy media folders from `dist/` (they are not duplicated in the deploy artifact). Locally, files may still exist under `client/public/` for development.

**Hero video:** `https://media.etnagroup-ks.com/hero-video.mp4`

Override the CDN base URL with `VITE_MEDIA_BASE_URL` in `client/.env` if needed.

---

## AI chat assistant (Etna)

**Etna** is the site's digital sales consultant. Visitors open it from the floating button (bottom-right) or the navbar **Bisedo me mua** link.

### What it does

- Replies in the user's language (Albanian or English).
- Answers questions about Etna Group projects, construction status, building features, and apartment layouts.
- When a user mentions a size in m², the client finds the closest matching apartments across projects and:
  - Injects verified room/layout specs into the AI prompt.
  - Shows **Shiko Planimetrinë** buttons linking to the real floor-plan PDFs.
- Appends a contact-phone footer to every reply (`+383 46 38 38 38`).

### Architecture

| Piece | Location |
|-------|----------|
| UI widget | `client/src/components/chat/ChatWidget.tsx` |
| Open-chat signal | `client/src/utils/chat.ts` (`openChat()` / `etna:open-chat` event) |
| Apartment matching | `client/src/data/apartmentCatalog.ts` (`findApartmentsByArea`, `parseRequestedArea`) |
| API endpoint | `client/functions/api/chat.ts` → `POST /api/chat` |
| Cloudflare config | `client/wrangler.toml` (Workers AI binding, `pages_build_output_dir = "./dist"`) |

**Model:** `@cf/google/gemma-4-26b-a4b-it` (Gemma 4 26B, 140+ languages). The function caps history length, message size, and output tokens to control cost.

### Rate limiting

Cloudflare Pages does not support the Workers `[[ratelimits]]` binding. Limit abuse via:

1. In-code caps in `functions/api/chat.ts` (already in place).
2. A **WAF Rate Limiting** rule on `/api/chat` in the Cloudflare dashboard (recommended).
3. Optional: a KV-based per-IP counter in the function (the code already checks `env.RATE_LIMITER` if ever bound).

### Local testing

The chat API is a Cloudflare Pages Function — it does not run on the Vite dev server alone. To test locally:

```bash
cd client
npm run build
npx wrangler pages dev dist
```

Open the URL Wrangler prints (usually `http://localhost:8788`). Requires a Cloudflare account with Workers AI enabled.

---

## Contact form (EmailJS)

The contact page sends emails to **info@etnagroup-ks.com** via [EmailJS](https://www.emailjs.com/). If EmailJS is not configured, the form falls back to opening the user's email client with a pre-filled mailto link.

### Setup

1. Create a free EmailJS account.
2. Add an **Email Service** (Gmail, Outlook, etc.) and copy the **Service ID**.
3. Create an **Email Template** with these variables:
   - `{{from_name}}`, `{{from_email}}`, `{{phone}}`, `{{project}}`, `{{message}}`, `{{reply_to}}`
   - Set **To Email** to `info@etnagroup-ks.com`
4. Copy your **Public Key** from Account → General.
5. Create `client/.env`:

```env
VITE_EMAILJS_SERVICE_ID=your_service_id
VITE_EMAILJS_TEMPLATE_ID=your_template_id
VITE_EMAILJS_PUBLIC_KEY=your_public_key
```

6. Restart the dev server. Never commit `.env` to git.

For production, set the same variables in your hosting platform and rebuild.

---

## Local development

### Prerequisites

- Node.js 20+ and npm

### Commands

```bash
cd client
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

| Script | Description |
|--------|-------------|
| `npm run dev` | Start Vite dev server (static site only; chat API unavailable) |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Preview production build locally |
| `npm run lint` | TypeScript check |

To test the AI chat locally, see [AI chat assistant (Etna)](#ai-chat-assistant-etna).

---

## Building for production

```bash
cd client
npm ci
npm run build
```

Output is in `client/dist/`. Upload the **contents** of that folder to your host.

For Apache hosts (e.g. Hostinger), include the SPA rewrite rules from `client/public/.htaccess` so client-side routes work on direct URLs.

---

## Deployment

### Cloudflare Pages (production — required for AI chat)

The primary deployment for `etnagroup-ks.com` is **Cloudflare Pages** with the root directory set to `client/`. Configuration lives in `client/wrangler.toml`:

- `pages_build_output_dir = "./dist"` — Vite build output
- `[ai] binding = "AI"` — Workers AI for `/api/chat`

Connect the repo in the Cloudflare dashboard (or deploy with `npx wrangler pages deploy dist` from `client/` after building). Once `wrangler.toml` is in use, those fields are managed by the file, not the dashboard.

View function logs: `npx wrangler pages deployment tail` (from `client/`).

### GitHub Pages (automatic mirror)

Pushing to `main` triggers `.github/workflows/deploy.yml`, which builds `client/` and publishes to GitHub Pages.

- **Project site:** `https://donardk.github.io/etnagroup-ks.com/`
- **Custom domain:** can also point here via `client/public/CNAME`

The GitHub Pages deployment is **static only** — the Etna chat widget will show an error when calling `/api/chat` because Pages Functions do not run on GitHub Pages.

A second workflow (`.github/workflows/deploy-user-pages.yml`) can deploy to the root of `donardk.github.io`. It requires a `DEPLOY_TO_USER_PAGES_TOKEN` secret (GitHub PAT with write access to `donardk/donardk.github.io`).

### Deploy checklist: 360° tours + media optimization

Run from `client/` in this order. Heavy media goes to R2 **before** the site code that references it is pushed. The Python scripts need **Python 3.10+** with Pillow (`pip install pillow`); the video step also needs `ffmpeg` on PATH.

1. **Build tour assets** (only when tours change). Validates the export first, then writes content-hashed WebPs to `public/tours/`, updates `src/data/tours.generated.json` and the `/360/` entries in `public/sitemap.xml` (commit both; the WebPs are git-ignored):
   ```bash
   python scripts/build_tours.py
   ```
2. **Optimize maps and visuals** (already run; repeat only if the source images change):
   ```bash
   python scripts/optimize_media.py maps
   python scripts/optimize_media.py visuals
   ```
3. **Hero video** — creates `hero-video-1080.mp4`, `hero-video-720.mp4` and `hero-poster.webp` in `public/`:
   ```bash
   python scripts/optimize_media.py video --input "<path to the original hero-video.mp4>"
   ```
4. **Upload to R2** (needs `npx wrangler login`). Preview first, then upload everything or a subset (`maps | visuals | video | tours`):
   ```bash
   node scripts/upload-media.mjs --dry-run
   node scripts/upload-media.mjs --only tours
   node scripts/upload-media.mjs
   ```
   Uploads run in parallel (6 `wrangler` processes by default; change with `--concurrency N`). Each successful upload is recorded in `client/scripts/.r2-uploaded.json` (git-ignored), so an interrupted run resumes where it stopped and later runs skip files that have not changed. Use `--force` to ignore that log and re-upload everything (e.g. after changing the bucket or the Cache-Control values); `--dry-run` only prints the commands and never touches the log. File names containing `"`, `$`, `` ` `` or `%` are refused.

   Tour files are uploaded with `Cache-Control: public, max-age=31536000, immutable` (their names are content-hashed).
5. **CORS for the 360° viewer** (one-time; the panoramas are WebGL textures loaded cross-origin with `crossOrigin='anonymous'`). `cors set` **replaces all existing rules** on the bucket, so first run `npx wrangler r2 bucket cors list etnagroup-ks-com` and merge any rules you want to keep into `r2-cors.json`:
   ```bash
   npx wrangler r2 bucket cors list etnagroup-ks-com
   npx wrangler r2 bucket cors set etnagroup-ks-com --file r2-cors.json
   npx wrangler r2 bucket cors list etnagroup-ks-com
   ```
   If `media.etnagroup-ks.com/tours/*` was already requested before CORS existed, purge that hostname's cache (Cloudflare dashboard → Caching → Purge, custom purge by prefix `media.etnagroup-ks.com/tours/`).
6. **Deploy the site** — push to `main`; Cloudflare Pages builds `client/` and publishes `dist/`:
   ```bash
   git push origin main
   ```
7. **Verify:**
   ```bash
   # deep link serves the SPA with 200 (not 404)
   curl -s -o /dev/null -w "%{http_code}\n" https://etnagroup-ks.com/projektet/elsa
   # a tour pano is CORS-enabled and immutable (pick any file from public/tours/)
   curl -sI -H "Origin: https://etnagroup-ks.com" https://media.etnagroup-ks.com/tours/<tour>/<file>.webp | grep -iE "access-control-allow-origin|cache-control"
   # hashed build assets are immutable
   curl -sI https://etnagroup-ks.com/assets/<index-hash>.js | grep -i cache-control
   ```

**Notes**

- `public/404.html` and `public/_redirects` were removed on purpose: a top-level `404.html` makes Cloudflare Pages answer every unknown path with HTTP 404, and `/* /index.html 200` is ignored by Pages. Without them Pages uses its built-in SPA fallback (`index.html` with 200). The GitHub Pages workflows copy `client/gh-pages-404.html` to `dist/404.html` themselves.
- `public/_headers` sets long-lived caching on `/assets/*` plus a few safe security headers.
- `npm run build` copies `public/` into `dist/` itself (see `client/vite.config.ts`) and skips the R2-hosted folders (`visuals`, `SVG Residences`, `brand`, `buildings`, `home page`, `tours`, `3D_Apartments`, Elsa Blloku D PDFs, hero video/poster files).
- The 3D render working folder (~1.2 GB, also the `360-apartments` Worker project) lives at the repo root in `3D_Apartments/`, outside `client/` so the Vite dev server never watches it. It is git-ignored. `scripts/build_tours.py` reads `3D_Apartments/site` by default; pass `--src <folder>` to read from elsewhere.
- The Cloudflare login has several accounts. Set `CLOUDFLARE_ACCOUNT_ID=e0095b2db6b0bcd731523745e9f176b4` (the account that owns the `etnagroup-ks-com` bucket) before `upload-media.mjs` or any `wrangler r2` command, or wrangler stops and asks which account to use.

### Hostinger (manual, static only)

1. Pull latest code and build (no special env vars needed):
   ```bash
   cd client
   npm ci
   npm run build
   ```
2. Upload all contents of `client/dist/` to Hostinger **public_html**.
3. Ensure `.htaccess` is present for SPA routing.
4. Enable SSL in hPanel.

The AI chat will not work on Hostinger unless you proxy `/api/chat` to Cloudflare separately.

### Updating the live site

```bash
git add .
git commit -m "Your change description"
git push origin main
```

GitHub Actions rebuilds the GitHub Pages mirror automatically. Cloudflare Pages redeploys on push if connected to the repo.

---

## Updating content

### Projects and descriptions

Edit `client/src/data/projects.ts`, then rebuild and deploy.

### Apartment PDFs and catalog

1. Add or replace PDF files under `client/public/Residences Apartments/` using the naming convention above.
2. Add or update entries in `client/src/data/apartmentCatalog.ts` (the single source of truth). Per-project files (`elsaApartmentPdfs.ts`, `joniApartmentPdfs.ts`, etc.) derive from it automatically.
3. Regenerate room specs for the chatbot:
   ```bash
   cd client
   npm i -D pdf-parse
   node scripts/extract-apartment-specs.mjs
   npm remove pdf-parse   # optional cleanup
   ```
4. Rebuild and deploy.

### Images and video

Upload new media to the R2 bucket at `media.etnagroup-ks.com`, keeping the same folder structure as `client/public/`. Reference paths via `assetUrl('/visuals/...')`.

### Chat behaviour

The Cloudflare Workers AI assistant ("Etna") is configured in `client/functions/api/chat.ts`:
- `SYSTEM_PROMPT_BASE` — company facts, construction status, and sales guardrails
- Reply checks in the same file — rewrite if the model invents counts, prices, or sizes
- Catalog matching in `client/src/data/apartmentCatalog.ts` (injected every turn)

Redeploy to Cloudflare Pages for prompt changes to take effect.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| 404 on routes like `/kontakt` | Apache hosts: add/fix `.htaccess` SPA rewrite rules. Cloudflare Pages: make sure no top-level `404.html` or `_redirects` is in `dist/` |
| Images or video not loading | Check R2 CDN is reachable; verify paths in `assetUrl()` |
| Contact form not sending | Confirm EmailJS env vars are set; check browser console |
| White screen after deploy | Ensure `index.html` is at the site root, not inside a subfolder |
| Stale content after deploy | Hard-refresh (Ctrl+Shift+R) or clear CDN cache |
| Chat says "unavailable" on GitHub Pages | Expected — chat requires Cloudflare Pages Functions; use `etnagroup-ks.com` or `wrangler pages dev` |
| Chat 500 / empty replies | Check Cloudflare Workers AI is enabled; tail logs with `wrangler pages deployment tail` |
| Chat works in prod but not locally | Build first, then run `npx wrangler pages dev dist` from `client/` |
| Planimetri buttons missing | Ensure the PDF exists in `public/` and has a matching entry in `apartmentCatalog.ts` |
| Wrong room details in chat | Re-run `scripts/extract-apartment-specs.mjs` after PDF changes |

---

© 2026 Etna Group. All rights reserved.
