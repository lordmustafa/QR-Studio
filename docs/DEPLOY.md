# Deployment Guide (Cloudflare & GitHub Pages)

QR Studio's landing page (`docs/`) and 100% client-side web app (`docs/app/`) require **no build step**, **no backend server**, and **no database**. Everything runs locally in the user's browser (`connect-src 'none'`).

---

## Option 1: Cloudflare Pages (Recommended — Free, Global CDN, Full Security Headers)

1. Go to **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select the `QR-Studio` repository.
3. Configure build settings:
   - **Framework preset:** `None`
   - **Build command:** *(leave empty)*
   - **Build output directory:** `docs`
4. Click **Save and Deploy**.
5. Cloudflare automatically applies all strict security headers from `docs/_headers` (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy) and serves `docs/404.html` on missing routes.

> **CLI alternative (Cloudflare Workers Static Assets):**
> ```bash
> npx wrangler deploy
> ```
> Uses `wrangler.jsonc` (`assets.directory = "./docs"`).

---

## Option 2: GitHub Pages (Free, Automatic via GitHub Actions)

1. Go to your repository on GitHub → **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main` (or run the **Deploy Web & Docs to GitHub Pages** workflow manually from the **Actions** tab).
4. Your site will be live at:
   - Landing page: `https://lordmustafa.github.io/QR-Studio/`
   - Web app: `https://lordmustafa.github.io/QR-Studio/app/`

---

## Security & Privacy Architecture

- **Zero server calls:** `Content-Security-Policy` enforces `connect-src 'none'` — the browser physically blocks any outbound `fetch`, `XHR`, or `WebSocket` request.
- **Zero storage:** No cookies, no analytics, and no `localStorage`/`sessionStorage` for QR payloads, Wi-Fi passwords, or logos.
- **Zero external CDNs:** All JavaScript (`qr-core.js`, `payloads.js`, `renderer.js`, `i18n.js`, `app.js`) is self-hosted under `docs/app/`.
- **Strict CSP:** `script-src 'self'` and `style-src 'self'` on `/app/*` (no `'unsafe-inline'`).
