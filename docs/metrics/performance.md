# Performance: before vs after the 360 tour and media work

Change deployed 2026-12-08 (commit `fe1e016`). "Before" is the previous production build (commit `53fd163`, still reachable at `https://cbdf31a8.etnagroup-ks-com.pages.dev`). "After" is production, `https://etnagroup-ks.com`.

## Page weight (local production build)

Measured earlier in a local production build with cross-origin media (media served from `media.etnagroup-ks.com`). These are download sizes, not Lighthouse numbers.

| Page | Before | After |
| --- | --- | --- |
| Home | ~71 MB (21.5 MB images + 49.5 MB AV1 hero video; most iPhones could not play AV1) | ~0.8 MB + 22 MB H.264 video on desktop, 11 MB on phones. Poster image only with data-saver or reduced-motion. |
| Elsa project page | ~35 MB | ~1 MB |
| Tour page | n/a (did not exist) | ~0.55 MB to open, +0.16-0.19 MB per extra room |
| All 54 tour rooms | 36.2 MB (JPG) | 10.3 MB (WebP) |

## Fixed bug: HTTP 404 on every page except Home

On Cloudflare Pages, every URL except the home page returned HTTP status 404. The site still rendered (a leftover GitHub-Pages `404.html` redirected to the SPA), but Google saw 404s and could ignore those pages. Now they return 200.

Checked 2026-12-09: `https://etnagroup-ks.com/projektet/elsa` returns 200; the same path on the old deployment returns 404.

## Lighthouse (mobile), 2026-12-09

Median of 3 runs per page (median by performance score). Lighthouse 13.7.0, Microsoft Edge 158 headless, mobile emulation with default simulated throttling (slow 4G, mid-range phone). Transfer = Lighthouse "total byte weight" in MB (1 MB = 1,000,000 bytes).

| Page | Score before | Score after | LCP before | LCP after | Transfer before | Transfer after |
| --- | --- | --- | --- | --- | --- | --- |
| Home `/` | 96 | 89 | 2.6 s | 3.5 s | 34.64 MB | 4.31 MB |
| Elsa `/projektet/elsa` | 74 | 84 | 44.0 s | 4.1 s | 30.51 MB | 2.63 MB |
| Elsa Blloku A `/elsaresidence-bllokua` | 95 | 83 | 2.7 s | 4.4 s | 2.08 MB | 2.15 MB |
| Tour `/360/elsa-a-108-4/kitchen_dining` | n/a | 69 | n/a | 4.8 s | n/a | 0.75 MB |

Layout shift (CLS) and blocking time (TBT) for the same median runs:

| Page | CLS before | CLS after | TBT before | TBT after |
| --- | --- | --- | --- | --- |
| Home | 0 | 0 | 14 ms | 89 ms |
| Elsa | 0 | 0 | 17 ms | 26 ms |
| Elsa Blloku A | 0 | 0 | 6 ms | 17 ms |
| Tour | n/a | 0.016 | n/a | 459 ms |

All three runs per page (score / LCP / transfer):

- Home before: 96 / 2.6 s / 34.64 MB; 96 / 2.6 s / 34.64 MB; 74 / 11.8 s / 34.65 MB
- Home after: 89 / 3.5 s / 6.20 MB; 89 / 3.5 s / 4.31 MB; 90 / 3.4 s / 4.32 MB
- Elsa before: 74 / 44.8 s / 30.52 MB; 74 / 44.0 s / 30.51 MB; 74 / 44.1 s / 30.52 MB
- Elsa after: 74 / 8.2 s / 2.63 MB; 85 / 4.0 s / 2.63 MB; 84 / 4.1 s / 2.63 MB
- Blloku A before: 95 / 2.7 s / 2.08 MB; 95 / 2.7 s / 2.08 MB; 93 / 3.2 s / 2.08 MB
- Blloku A after: 82 / 4.6 s / 2.19 MB; 94 / 2.9 s / 2.15 MB; 83 / 4.4 s / 2.15 MB
- Tour after: 70 / 4.8 s / 0.75 MB; 68 / 4.8 s / 0.75 MB; 69 / 4.8 s / 0.75 MB

### How to read this

- The big win is weight and the Elsa page: 30.5 MB down to 2.6 MB, and a 44 s LCP down to about 4 s on slow 4G.
- Home and Blloku A scores are not better after. Lab LCP on Home is a little higher (3.5 s vs 2.6 s) and scores dropped by several points. The run-to-run spread on these pages is wide (see the per-run list), so small differences are within noise, but this is what was measured. The Home gain is in bytes, not in score.
- Tour page: TBT is 459 ms, which is the 3D viewer starting up. The headless browser has no GPU, so WebGL runs in software; real phones with a GPU will usually do better. Not re-tested on a device.
- Home weight is not comparable like for like: the hero video streams, so Lighthouse counts only the part of the video it buffers during the test. The 34.6 MB "before" and 4.3 MB "after" are that partial video plus the page. The full-file sizes are in the first table.
- The before deep links (`/projektet/elsa`, `/elsaresidence-bllokua`) answered HTTP 404 and then rendered through the redirect script (Lighthouse warned it was redirected to `//?/path`). The numbers above are for the page after that redirect, so they include the extra round trip. This is the bug described above.
- On the first attempt, the "before" Home, Elsa and Blloku A runs on the `pages.dev` address often failed with Chrome's "interstitial" error. They passed on retry; only successful runs are counted.
- Lab scores are simulated and vary by about 5-10 points between runs. Lab runs are not real-user numbers.

- Raw JSON for every run is kept outside the repo (scratch folder, not committed).

### Causes found in these reports

- Home: the slowest-to-appear element (LCP) became the hero video's poster image (`hero-poster.webp`, 172 KB), which only started downloading after the JavaScript had run. The old page had no poster, so its LCP was measured differently.
- Blloku A: the LCP element became the first apartment card's tour photo, which had `loading="lazy"`.
- Elsa page (and every page with the footer): about 1.75 MB was the footer's Google Maps embed (Google's JavaScript), not the site itself. That is why Lighthouse showed more than the ~1 MB measured for the page's own files.

## Fixes (2026-12-09, commits `752aa61` and `6058068`)

- `index.html` preloads the hero poster on Home; phones (under 768 px) get a 1280-wide 78 KB poster (`hero-poster-720.webp`) instead of the 172 KB one.
- The first row of apartment photos on listing pages loads eagerly, the first one with high priority.
- The footer map loads from Google only after a click on "Shfaq hartën" (Show map); the privacy policy says so in sq/en/de.

Production after the fixes (Lighthouse 13.7.0, same setup as above, median of 3 runs, 2026-12-09):

| Page | Old site (score / LCP / transfer) | First deploy | After fixes |
| --- | --- | --- | --- |
| Home | 96 / 2.6 s / 34.64 MB | 89 / 3.5 s / 4.31 MB | 96 / 2.5 s / 3.96 MB |
| Elsa | 74 / 44.0 s / 30.51 MB | 84 / 4.1 s / 2.63 MB | 86 / 4.0 s / 0.75 MB |
| Elsa Blloku A | 95 / 2.7 s / 2.08 MB | 83 / 4.4 s / 2.15 MB | 92 / 2.9 s / 0.31 MB |
| Tour | n/a | 69 / 4.8 s / 0.75 MB | 70 / 4.8 s / 0.75 MB |

Per run (score / LCP / transfer): Home 96 / 2.5 s / 4.15 MB, 96 / 2.5 s / 3.96 MB, 96 / 2.5 s / 3.97 MB; Elsa 85 / 4.0 s / 0.75 MB, 86 / 4.0 s / 0.75 MB, 89 / 3.8 s / 0.75 MB; Blloku A 92 / 2.9 s / 0.31 MB, 97 / 2.6 s / 0.31 MB, 92 / 2.9 s / 0.31 MB; Tour 70 / 4.8 s / 0.75 MB, 70 / 4.8 s / 0.75 MB, 71 / 4.7 s / 0.75 MB. Google bytes: 0 on every page.

The same fixes measured side by side on one machine (both builds served locally with `vite preview`, so absolute times are lower than production): Home 95 → 99 (LCP 2.8 → 2.1 s), Blloku A 96 → 99 (LCP 2.5 → 2.2 s, 2.06 → 0.22 MB), Elsa 89 → 93 (LCP 3.7 → 3.3 s, 2.50 → 0.66 MB).

What this means: Home is back to the old site's score with about a ninth of the data. Blloku A is close to the old score with 85% less data; its LCP is a photo now (the old page's LCP was a text heading), so it stays a little slower than the old 2.7 s. The tour page is unchanged by these fixes; its 0.4 s blocking time is the 3D viewer starting up in a GPU-less headless browser.

## How to re-run

Needs Node.js and Chrome or Edge. Run in PowerShell from any folder. If Chrome is not installed, point `CHROME_PATH` at Edge. Each command writes an HTML report you can open in a browser.

```powershell
$env:CHROME_PATH = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"   # skip this line if Chrome is installed
New-Item -ItemType Directory -Force "$HOME\lighthouse-reports" | Out-Null
$flags = "--headless=new"
```

```powershell
npx lighthouse@latest https://etnagroup-ks.com/ --form-factor=mobile --output=html --output-path="$HOME\lighthouse-reports\home.html" --quiet --chrome-flags="$flags"
```

```powershell
npx lighthouse@latest https://etnagroup-ks.com/projektet/elsa --form-factor=mobile --output=html --output-path="$HOME\lighthouse-reports\elsa.html" --quiet --chrome-flags="$flags"
```

```powershell
npx lighthouse@latest https://etnagroup-ks.com/elsaresidence-bllokua --form-factor=mobile --output=html --output-path="$HOME\lighthouse-reports\blloku-a.html" --quiet --chrome-flags="$flags"
```

```powershell
npx lighthouse@latest https://etnagroup-ks.com/360/elsa-a-108-4/kitchen_dining --form-factor=mobile --output=html --output-path="$HOME\lighthouse-reports\tour.html" --quiet --chrome-flags="$flags"
```

Run each one 3 times (change the file name, for example `home-2.html`) and use the middle score. If the tour page fails in headless mode because of WebGL, use `$flags = "--headless=new --use-angle=swiftshader --enable-unsafe-swiftshader"`. It did not fail in the 2026-12-09 runs.

To compare against the old deployment, replace `https://etnagroup-ks.com` with `https://cbdf31a8.etnagroup-ks-com.pages.dev` (the tour page does not exist there).
