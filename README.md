# Voltflow

A swipeable feed of maker gadgets with prices landed in Italy. It is an installable web app: no account, no AI service, no API key, no tracking, no running cost.

## How it works

1. Once a day, `scripts/update-catalog.mjs` runs on GitHub. It reads the public product feeds of twenty-three shops and the European Central Bank's exchange rates, then writes `public/catalog.json`.
2. GitHub Pages serves the `public` folder.
3. The app downloads that catalog and does everything else on the phone: ranking, budget, search, "Find similar". It keeps working offline with the last catalog.

If one shop's feed fails, its last good items stay, marked with the date they were checked.

## Put it online

1. Push this folder to a GitHub repository with `main` as the default branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Open **Actions → Update catalog and publish → Run workflow**. The finished run shows the app's address.

## Install it on your phone

- **Android (Chrome):** open the address, then tap **Install app** at the top or in the browser menu.
- **iPhone (Safari):** open the address, tap **Share**, then **Add to Home Screen**.

Your wishlist, notes and settings are stored only on the phone. Uninstalling deletes them, so use **Wishlist → Export JSON** for a backup.

## What the app can reach

The page's security policy allows only its own files and product photos from `cdn.shopify.com`. Photos can be turned off in Settings. The daily job runs with no secrets and installs no packages.

## Change it

- Shops, categories and filters: top of `scripts/update-catalog.mjs`.
- App: edit `src/`, then `npm ci && npm run build`, and commit `public/` as well.
