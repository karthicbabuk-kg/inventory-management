# Deployment Guide — StockPilot

StockPilot is a **100% frontend-only** browser application built with React, TypeScript, Vite, Tailwind CSS, Zustand, and IndexedDB (Dexie.js). There is **no backend API server, no database server, no authentication server, and no server-side environment variables**.

Once built, `npm run build` produces a static `dist/` directory that can be hosted on any static web host.

---

## 1. Prerequisites

- **Node.js** `20.x` or `22.x` LTS (only required locally or in CI to build the static bundle)
- **npm** `10.x` or newer
- **Git** and a **GitHub** account (for automated static hosting via GitHub integration)

---

## 2. Local Development

Install dependencies and start the Vite development server:

```bash
npm install
npm run dev
```

Open the URL printed by Vite (typically `http://localhost:5173`).

Run type-checking and unit tests locally:

```bash
npx tsc -b
npm test
```

---

## 3. Production Build

Generate the static production bundle:

```bash
npm run build
```

Verify the build output:

- Output directory: `dist/`
- SPA route fallback file copied into `dist/_redirects`:

  ```text
  /* /index.html 200
  ```

You can preview the production `dist/` build locally before deploying:

```bash
npm run preview
```

---

## 4. Primary Hosting: Cloudflare Pages (Recommended)

Cloudflare Pages serves the static `dist/` directory globally with automatic SPA fallback using `public/_redirects`.

### Option A: Deploy via GitHub Integration (Automatic CI/CD)

1. Push this repository to GitHub.
2. Log in to the Cloudflare Dashboard and go to **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Select your GitHub repository (`inventory-management`).
4. Configure the build settings:
   - **Production branch:** `main` (or `master`)
   - **Framework preset:** `Vite` (or `None`)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variables:** None required (`NODE_VERSION=22` is optional if the default Node image is older than v20).
5. Click **Save and Deploy**.

Every push to your production branch will automatically rebuild and publish `dist/`, and pull requests will receive preview URLs.

### Option B: Direct CLI Upload (Wrangler)

```bash
npm run build
npx wrangler pages deploy dist --project-name stockpilot
```

### SPA Routing on Cloudflare Pages

Because `public/_redirects` contains `/* /index.html 200`, refreshing or directly visiting nested routes such as `/sales/orders` or `/purchases/orders/po_01` serves `index.html` with HTTP `200`, allowing React Router to render the route cleanly.

---

## 5. Alternative Hosting: GitHub Pages

You can also deploy the static bundle to GitHub Pages using GitHub Actions.

1. If deploying under a repository subpath (`https://<username>.github.io/<repo>/`), set `base: '/<repo>/'` in `vite.config.ts` and configure `BrowserRouter` `basename="/<repo>"` in `src/routes/AppRouter.tsx` (or use a custom domain at root `/`).
2. Add a workflow file at `.github/workflows/deploy-pages.yml`:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main, master]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: cp dist/index.html dist/404.html
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - uses: actions/deploy-pages@v4
```

3. In GitHub → **Settings** → **Pages**, set **Source** to **GitHub Actions**.

Note: Copying `dist/index.html` to `dist/404.html` provides SPA route fallback for direct deep links on GitHub Pages.

---

## 6. Browser Data Persistence Limitations

Because StockPilot runs entirely inside the user's web browser with zero backend infrastructure:

- **Device & Browser Scoped:** All operational records (items, warehouses, purchase orders, sales orders, invoices, payments, stock movements, and settings) are stored in **IndexedDB** (`StockPilotDB`), and UI preferences (theme, collapsed sidebar) are stored in **`localStorage`** inside the current browser profile on the current device.
- **No Cross-Device or Multi-User Sync:** Opening the deployed URL on another browser, incognito/private window, or different device starts with a fresh local sample dataset and does not share changes made elsewhere.
- **Clearing Site Data:** Clearing browser site storage/IndexedDB erases locally created records. Always export a JSON backup before clearing browser storage.
- **No Cloud Guarantees:** Hosting availability depends on the static host you choose; no third-party free tier is guaranteed indefinitely, and moving hosts only requires re-uploading the static `dist/` folder.

---

## 7. Backup & Restore Instructions

StockPilot includes built-in local backup tools under **Settings → Demo Data Management, Backup & Restore**:

1. **Export Complete JSON Backup:** Downloads a timestamped `stockpilot-backup-YYYY-MM-DD.json` snapshot of all 25 IndexedDB tables (items, balances, movements, orders, invoices, payments, returns, serials, batches, and settings).
2. **Import JSON Backup:** Restores a previously exported `.json` backup inside a single atomic IndexedDB transaction, allowing you to transfer your workspace between browsers or devices.
3. **Export Individual CSV Files:** Export `items.csv`, `customers.csv`, `vendors.csv`, `invoices.csv`, or `stock-movements.csv` directly for spreadsheet analysis.
4. **Reset & Restore Demo Data:** Clears current browser modifications and re-seeds the initial 45+ items, 4 warehouses, vendors, customers, orders, and invoices.

---

## 8. Troubleshooting

| Issue | Cause | Resolution |
| --- | --- | --- |
| Deep link returns `404` after deploy | Host missing SPA fallback rule | Ensure `public/_redirects` (`/* /index.html 200`) is in `dist/` for Cloudflare Pages, or `404.html` exists for GitHub Pages. |
| Data disappeared after reopening | Incognito mode or browser site data cleared | Use a regular browser profile and restore from your exported `.json` backup in **Settings**. |
| `npm run build` fails on older Node | Vite / React 19 requires Node >= 20 | Set Node `22` locally and in Cloudflare Pages (`NODE_VERSION=22`). |
| Blank chart or stale UI state | Corrupted partial storage | Go to **Settings → Reset & Restore Demo Data** or clear site IndexedDB and reload. |
