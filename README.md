# My Tendie List (web)

A MyAnimeList-style chicken tender rating app that installs on your phone's home screen. Rate tenders from fast-food spots, sit-down restaurants and frozen brands on **Flavor, Texture, Visual Appeal and Value** (1–5 stars). The **Overall Score** is the average of whichever categories you've filled in. Your Tried list is ranked #1, #2, #3...

**Open it:** https://realpretz.github.io/my-tendie-list/

This is the web (PWA) version of the My Tendie List Android app, so friends on iPhone can use it too.

## Features

- **Tried / Plan to Try / All** tabs with counts, a stats bar (tried, plan to try, average score), search, category chips and 7 sort options
- Spot page: status toggle, star ratings, price, category, pros and cons, custom logo upload, tendie photos (take one with the camera or pick from your library), delete
- Add your own spots
- Settings: export and import a **.zip backup** (the same format as the Android app, so one file works in both) and a **CSV export** for Excel
- 49 starter spots and logos from TendieDex, all unrated
- Works fully offline after the first visit. Light and dark mode.

## Install it

**iPhone / iPad (Safari):** open the link above in **Safari**, tap the **Share** button, then **Add to Home Screen**. Launch it from the new icon. It opens full-screen like an app.

**Android (Chrome):** open the link, then tap **Install app** when Chrome offers it, or use the **⋮** menu > **Install app** (or **Add to Home screen**).

**Computer (Chrome / Edge):** click the install icon in the address bar.

## Your data stays on your device

There are no accounts and no server. Spots, ratings, logos and photos are stored only in the browser on your device (IndexedDB). Nobody else can see your list, and it doesn't sync between devices. Use **Settings > Export backup** to save a copy, or to move your list to another phone. Backups from the Android app can be imported here and vice versa.

> **iPhone tip:** Safari can delete website data that hasn't been used for a while. Opening the app from the Home Screen icon keeps its storage separate and safer, but export a backup now and then anyway.

## Credit

Inspired by [TendieDex](https://github.com/PhoenixSheppy/TendieDex) by PhoenixSheppy. The rating categories, starter spots and restaurant logos come from TendieDex. Logos are trademarks of their respective owners.

## Develop locally

Requires Node.js 20+.

```bash
npm install
npm run dev        # http://localhost:5173/my-tendie-list/
npm test           # Vitest unit tests (scoring, list logic, backup round-trip)
npm run check      # type-check Svelte + TypeScript
npm run build      # production build in dist/
npm run preview    # serve the build at http://localhost:4173/my-tendie-list/
```

Optional checks:

- `node scripts/smoke.mjs http://localhost:4173/my-tendie-list/`: headless browser smoke test (needs Chrome; `npm run preview` first)
- `ANDROID_PROJECT=../my-tendie-list scripts/android-compat.sh`: two-way backup compatibility test against the Android app's real `BackupCodec`

Stack: Svelte 5, TypeScript, Vite, vite-plugin-pwa (Workbox), idb (IndexedDB), fflate (zip). Pushing to `main` builds, tests and deploys to GitHub Pages via `.github/workflows/deploy.yml`. To host somewhere else at the root path, build with `BASE_PATH=/ npm run build`.

### Backup format

`my-tendie-list-backup-YYYY-MM-DD.zip` contains:

- `backup.json`: `{ "format": "my-tendie-list-backup", "version": 1, "exportedAt", "spots": [...] }`. Each spot has its id, name, category, status, four ratings, price, pros, cons, logoAsset (bundled logo), logo (`logos/<file>`), seeded, createdAt, ratedAt and photos (`[{ "path": "photos/<file>", "createdAt" }]`)
- `logos/`: custom logos (PNG)
- `photos/`: tendie photos (JPEG)

Importing replaces everything on the device.
