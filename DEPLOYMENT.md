# Deployment Guide — approvethemove.com

The website is a static site with **a single source of truth: the
[`docs/`](docs/) folder**. GitHub Pages serves the site from `docs/` on
the default branch with the custom domain `approvethemove.com`. There is
no build step — the files in `docs/` are exactly what is served.

> The repository used to contain a second, hand-maintained copy of the
> site at the repo root. It drifted out of sync with `docs/` and has been
> removed. **Only edit `docs/`.**

## Structure

```
docs/
├── index.html                # Landing page
├── 404.html                  # Custom 404 (noindex)
├── favicon.svg               # Vector icon
├── og-image.png              # 1200×630 social share card (PNG)
├── manifest.webmanifest      # PWA manifest
├── sitemap.xml               # Search engine sitemap (with lastmod)
├── robots.txt                # Crawler rules
├── CNAME                     # Custom domain (approvethemove.com)
├── .nojekyll                 # Disable Jekyll processing
├── css/style.css             # All styles (no @import)
├── fonts/                    # Self-hosted webfonts + their OFL licences
├── js/main.js                # Progressive enhancement only
├── icons/                    # apple-touch-icon + maskable PWA icons
├── images/                   # App icons, screenshots, hero/ rotator webp
├── flow/  split/  chat/  converter/  units/  QatariCards/  GlucoRelay/
├── now/                      # "What I'm building now" page
└── privacy/                  # Privacy policy hub
```

Outside `docs/`, and never served: `tools/` and `tests/` (checks),
`assets-license-manifest.json` (who owns each font and image) and
`package.json` (test packages only).

Every page is self-contained static HTML. Shared chrome (head, header,
nav, footer, scripts) is intentionally duplicated per file because there
is no build step; keep it in sync when editing.

## Deploy to GitHub Pages

1. Commit and push changes to the default branch.
2. In **Settings → Pages**: Source = **Deploy from a branch**, Branch =
   default branch, Folder = **`/docs`**.
3. GitHub Pages rebuilds and deploys within ~1 minute.

The `CNAME` file lives in `docs/` (the publishing source), so GitHub
detects the custom domain automatically. Enable **Enforce HTTPS** once
DNS has propagated.

### DNS

**Apex domain (approvethemove.com):** four `A` records →
`185.199.108.153`, `185.199.109.153`, `185.199.110.153`,
`185.199.111.153`.

**www subdomain:** `CNAME` → `YOUR_USERNAME.github.io`.

## Local testing

```bash
cd docs
python3 -m http.server 8000
# open http://localhost:8000
```

## Checks

CI runs these on every pull request and on `main`:

```bash
npm ci          # once
npm run check   # CSP hashes + asset licence manifest
npm test        # accessibility, contrast, privacy and motion tests
```

- **Edited an inline `<script>` or `<style>`, or added a page?** Run
  `npm run csp`. Each page's Content-Security-Policy lists a hash of its
  inline code, and the browser blocks anything that doesn't match. Inline
  `style="…"` and `onclick="…"` attributes are blocked too.
- **Added or removed a font or image?** Update
  `assets-license-manifest.json`. An unlisted file, or one with
  `commercial_web_use_confirmed: false`, fails the build.
- **Never add a third-party script, font, embed or pixel.** The site loads
  nothing from other hosts, which is why it needs no consent banner. The
  tests fail on any outside request, cookie or new storage key.

## Regenerating assets

`og-image.png` and the PWA/Apple icons under `docs/icons/` are generated
from SVG. The generation scripts live in the git-ignored `.tools/`
directory (Node + `@resvg/resvg-js`, Inter font). Re-run them only if the
brand mark or social card changes.

## Cache busting (important)

`style.css` and `main.js` are referenced with a version query, e.g.
`/css/style.css?v=20261222b`. GitHub Pages serves these files with a
~10‑minute CDN/browser cache and the filename never changes, so a
returning visitor can otherwise load **new HTML against an old cached
stylesheet** (broken layout) during a deploy.

**Whenever you edit `css/style.css` or `js/main.js`, bump the `?v=`
value in all `docs/**/*.html` files** (use the date, e.g. `?v=20260520`).
One command:

```bash
cd docs && grep -rl '?v=' --include='*.html' . | \
  xargs sed -i 's/?v=20261222b/?v=NEWDATE/g'
```

## Notes

- `.nojekyll` tells GitHub Pages to skip Jekyll (pure static HTML).
- All shared assets are referenced with absolute paths (`/css/...`,
  `/js/...`, `/favicon.svg`), so links work identically on the custom
  domain and on `*.github.io`.
- Social/share image is a real PNG (`og-image.png`) for maximum
  crawler/social-platform compatibility.
