# Voltflow

A swipeable feed of maker gadgets with prices landed in Italy. It is an installable web app: no account, no tracking, no AI service unless you add your own Gemini key, no running cost.

## How it works

1. `scripts/update-catalog.mjs` runs on GitHub when the app or you start it, and on a timer (GitHub may delay or skip timed runs). It reads the public product feeds of 40 shops and the European Central Bank's exchange rates, then writes `public/catalog.json`.
2. GitHub Pages serves the `public` folder.
3. The app downloads that catalog and does everything else on the phone: ranking, budget, search, "Find similar", and matching a video or link to gadgets. It keeps working offline with the last catalog.

If one shop's feed fails, its last good items stay, marked with the date they were checked.

## Find a gadget from a video or link

Tap **From link** and paste a YouTube video or Short, another link, or a video's description. It reads the title and description, lists the products cited there (`src/cite.js`), and adds the catalog's price when the model matches (`src/match.js`, `src/find.js`). Brand, model, version and accessory must all agree, so a K2 Pro is never shown as a K2 Max and a case is never shown as the device; anything less certain is listed as similar. Without a Gemini key it can't recognise something that is only shown or spoken.

With your own Google Gemini key (**From link → Find products said or shown in videos**), Gemini also watches public YouTube videos and lists what is said or shown, with the moment it appears (`src/watch.js`). It then looks again, up close, at the moments where the model isn't settled, and compares them with similar products in the catalog. The same exact matching then looks for each one in the catalog. Whether that is free depends on your Google plan: check its limits, prices and terms, which are stricter in Europe.

## My ideas

Share a link to Voltflow from any app on Android and it is saved in **My ideas** at once, also offline (`src/ideas.js`). On an iPhone, where web apps can't receive shares, copy the link and tap **Paste a copied link**. Each idea has a name, a note and a status; **Find its products** opens it in From link. At most once a day the app brings back an unfinished idea that is at least three days old. Ideas are stored only on the phone and are part of the backup.

The title comes from YouTube or the page itself (`src/links.js` tries several readers, one after the other), and the first useful sentences say what it is about. With a Gemini key that text becomes a clearer title, a summary and the parts used, for at most ten ideas a day. **Watch for details** lets Gemini watch a YouTube video, only when tapped.

## A product that isn't in the catalog

**Find a shop for it** (under a search or in **From link**) needs the GitHub key. The job searches the trusted shops themselves, including products the catalog leaves out. With a Gemini key it also tries the maker's own store, and the wider web if Google's search is part of your Gemini plan: Gemini searches the web for shops (`src/shops.js`); only makers' own stores and shops it finds rated 3.5 of 5 or better by at least 25 buyers go on. The GitHub job then opens each one (`scripts/add-shops.mjs`) and adds it only if public records show it is at least two years old and it sells that exact model, in stock, with a readable price. Added shops are kept in `public/found.json`, read at every later search and removed in Settings. This repository is public, so added shops and products can be seen by others; searches that add nothing are not written down. Shops that block automated reading can't be added; the app links to them instead.

## Search now

**Categories → Search the shops for new gadgets now** starts the same search by hand, for one category or for everything. Either press **Run workflow** on GitHub, or give the app a fine-grained GitHub key limited to this repository with only *Actions: Read and write*. The key is stored on the phone, is never exported, and goes only to `api.github.com`. Shops read in the last ten minutes are skipped.

With a key saved, the app also starts a full search by itself when it is opened or brought back and the last full search is over two hours old, at most once every half hour. **Settings → Search when I open the app** turns this off.

## Explore

The compass button opens the gift finder, comparison, lists, orders by shop, taste and From link. They are plain rules in `src/explore.js` and run on the phone. Shipping costs aren't in the shops' feeds, so you type them once per shop.

## Filters, history and backup

- **Categories** also filters by no import fees, on sale, new in shop and type of earphones.
- **Explore → Recently seen** lists the last hundred cards and everything skipped.
- **Settings → Save a backup** writes one file with all data except the GitHub key; restoring adds to what is there. Delete all my data is there too.
- Saved gadgets report price drops when a new catalog arrives, and say so when they leave the shop's list.
- When a new build is published the app offers to reload itself (`src/main.jsx`), and a crash shows a recovery screen instead of a blank page.

## Shops

A shop is listed if its own store has a customer rating of about 3.5 out of 5 or better, or if it is the genuine store of an established maker. When a maker's store is rated lower, its cards say so.

## Put it online

1. Push this folder to a GitHub repository with `main` as the default branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Open **Actions → Update catalog and publish → Run workflow**. The finished run shows the app's address.

## Install it on your phone

- **Android (Chrome):** open the address, then tap **Install app** at the top or in the browser menu.
- **iPhone (Safari):** open the address, tap **Share**, then **Add to Home Screen**.

Your wishlist, notes and settings are stored only on the phone. Uninstalling deletes them, so use **Wishlist → Export JSON** for a backup.

## What the app can reach

The page's security policy allows only its own files, product photos from `cdn.shopify.com`, and five services:

- `api.github.com`, only with your own key, for **Search now** and the search on opening.
- `www.youtube.com`, asked by **From link** for a video's title when you look up a YouTube link, and when you save one in My ideas.
- `generativelanguage.googleapis.com` (Google Gemini), only with your own key, for YouTube links. It receives the link, title and description, and the names of similar catalog products for the second look. The key stays on the phone and is never exported.
- `api.microlink.io` (Microlink, free for a small number of links a day), asked for the title of links saved in My ideas that Jina Reader can't open, such as TikTok and Instagram. It receives the link. Links that look private (documents, mail, addresses with a login code) are never sent.
- `r.jina.ai` (Jina Reader), asked for the text of a video page or web page, when you use **From link** for a link. It receives the link. Links saved in My ideas are read this way too.

Photos can be turned off in Settings. The update job runs with no secrets and installs no packages.

## Change it

- Shops, categories and filters: top of `scripts/update-catalog.mjs`.
- App: edit `src/`, then `npm ci && npm test && npm run build`, and commit `public/` as well.
