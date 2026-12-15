# My Tendie List (web)

A MyAnimeList-style chicken tender rating app that installs on your phone's home screen. Rate tenders from fast-food spots, sit-down restaurants and frozen brands on **Flavor, Texture, Visual Appeal and Value** (1–5 stars). The **Overall Score** is the average of whichever categories you've filled in. Your Tried list is ranked #1, #2, #3...

**Open it:** https://realpretz.github.io/my-tendie-list/

This is the web (PWA) version of the My Tendie List Android app, so friends on iPhone can use it too.

## Features

- **Tried / Plan to Try / All** tabs with counts, a stats bar (tried, plan to try, average score), search, category chips and 7 sort options
- Spot page: status toggle, star ratings, price, category, pros and cons, custom logo upload, tendie photos (take one with the camera or pick from your library), delete
- Add your own spots
- Settings: export and import a **.zip backup** (the same format as the Android app, so one file works in both) and a **CSV export** for Excel
- First visit: a welcome screen asks whether to **Load 49 starter spots** (with their logos, all unrated) or **Start with an empty list**. It is only asked once.
- Settings: **Load starter spots** adds any starter spots that aren't on your list yet, without duplicates and without changing existing ratings or photos
- A friendly empty state with an **Add your first spot** button
- Works fully offline after the first visit. Light and dark mode.

## Install it

**iPhone / iPad (Safari):** open the link above in **Safari**, tap the **Share** button, then **Add to Home Screen**. Launch it from the new icon. It opens full-screen like an app.

**Android (Chrome):** open the link, then tap **Install app** when Chrome offers it, or use the **⋮** menu > **Install app** (or **Add to Home screen**).

**Computer (Chrome / Edge):** click the install icon in the address bar.

## First visit and starter spots

The first time the site opens on a device, a welcome screen offers two choices:

- **Load 49 starter spots**: adds the 49 starter spots and their logos, unrated, in Plan to Try.
- **Start with an empty list**: starts with nothing. No starter-spot logos are downloaded.

The choice is saved, so the question is never asked again. People who used an earlier version of the site keep their list and are not asked. Restoring a backup also counts as having answered.

Later, **Settings > Load starter spots** adds whichever starter spots are missing. A spot counts as already present if it has the same starter seed ID, or the same name ignoring capitalization. Existing spots, ratings and photos are never changed, and the message says how many spots were added.

Each starter spot has a stable seed ID (`starter:<name-slug>`) stored only in this browser. The starter list has no IDs of its own, and neither does the backup format, so after a restore the ID is recovered by matching the spot's name. The backup .zip is unchanged and still works with the Android app. Older installs stored these IDs with a different prefix; the app rewrites them on startup and still recognizes the old ones, so nobody gets duplicates.

Starter-spot logos are not precached by the service worker. When a spot with a starter logo is on your list, its logo is copied into the browser's storage (and cached on first use), so loaded spots keep their logos offline.

## Your data stays on your device

There are no accounts and no server. Spots, ratings, logos and photos are stored only in the browser on your device (IndexedDB). Nobody else can see your list, and it doesn't sync between devices. Use **Settings > Export backup** to save a copy, or to move your list to another phone. Backups from the Android app can be imported here and vice versa.

> **iPhone tip:** Safari can delete website data that hasn't been used for a while. Opening the app from the Home Screen icon keeps its storage separate and safer, but export a backup now and then anyway.

## Credits

Inspired by [TendieDex](https://github.com/PhoenixSheppy/TendieDex) by PhoenixSheppy, which is where the rating categories, starter spots and restaurant logos come from. Logos are trademarks of their respective owners.

## Develop locally

Requires Node.js 20+.

```bash
npm install
npm run dev        # http://localhost:5173/my-tendie-list/
npm test           # Vitest unit tests (scoring, list logic, backup round-trip, first-visit choices, Load starter spots)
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
