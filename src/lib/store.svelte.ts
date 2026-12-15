import type { Category, Photo, Spot } from './types';
import { blankSpot } from './types';
import type { ListTab, SortOption } from './listLogic';
import * as db from './db';
import { newLogoName, newPhotoName, processLogo, processPhoto } from './images';
import { cacheSeedLogos, seedLogoBlob, SEED_LOGO_PREFIX } from './logos';
import type { InitChoice } from './db';

class AppState {
  spots = $state<Spot[]>([]);
  loaded = $state(false);
  tab = $state<ListTab>('TRIED');
  query = $state('');
  category = $state<Category | null>(null);
  sort = $state<SortOption>('OVERALL');
  toast = $state<string | null>(null);
  persisted = $state<boolean | null>(null);
  /** Bumped whenever images change, so views re-read them. */
  imageVersion = $state(0);
  /** First-visit welcome prompt (only while the database has never been initialized). */
  welcome = $state(false);
  welcomeBusy = $state(false);

  private queue: Promise<unknown> = Promise.resolve();
  private urls = new Map<string, string>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  /** Serializes writes, like the Android view model's write lock. */
  private run<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  async init() {
    try {
      await db.migrateSeedIds();
      this.welcome = await db.needsWelcome();
      await this.reload();
    } catch (e) {
      this.showToast('Could not open storage: ' + (e as Error).message);
    }
    this.loaded = true;
    void this.warmLogos();
    try {
      if (navigator.storage?.persisted) this.persisted = await navigator.storage.persisted();
      if (!this.persisted && navigator.storage?.persist) this.persisted = await navigator.storage.persist();
    } catch { /* not supported */ }
  }

  /** Answers the first-visit prompt. */
  async chooseWelcome(choice: InitChoice) {
    if (this.welcomeBusy) return;
    this.welcomeBusy = true;
    try {
      const n = await this.run(() => db.completeWelcome(choice));
      await this.reload();
      this.welcome = false;
      if (choice === 'starter') {
        this.tab = 'PLAN_TO_TRY';
        this.showToast('Loaded ' + n + ' starter spots');
        void this.warmLogos();
      }
    } catch (e) {
      this.showToast('Could not save your choice: ' + (e as Error).message);
    } finally {
      this.welcomeBusy = false;
    }
  }

  /** Settings: add the starter spots that are missing. */
  async loadSeedSpots(): Promise<number> {
    const n = await this.run(() => db.loadMissingSeedSpots());
    await this.reload();
    void this.warmLogos();
    return n;
  }

  private async warmLogos() {
    try { await cacheSeedLogos(); } catch { /* offline or storage error: logos fall back to the network */ }
  }

  async reload() {
    this.spots = await db.allSpots();
  }

  showToast(msg: string) {
    this.toast = msg;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (this.toast = null), 3200);
  }

  save(s: Spot) {
    const copy: Spot = { ...s, pros: [...s.pros], cons: [...s.cons] };
    const i = this.spots.findIndex((x) => x.id === s.id);
    if (i >= 0) this.spots[i] = copy;
    return this.run(() => db.saveSpot(copy));
  }

  async addSpot(name: string, category: Category): Promise<number> {
    const id = await this.run(() => db.addSpot(blankSpot(name, category)));
    await this.reload();
    return id;
  }

  async deleteSpot(s: Spot) {
    await this.run(() => db.deleteSpot(s));
    if (s.logoFile) this.forgetUrl(s.logoFile);
    await this.reload();
  }

  /** Resizes a picked logo to a PNG (max 256px) and stores it. Returns its name. */
  async importLogo(file: Blob): Promise<string> {
    const blob = await processLogo(file);
    const name = newLogoName();
    await this.run(() => db.putImage({ name, kind: 'logo', blob }));
    return name;
  }

  async deleteLogo(name: string) {
    await this.run(() => db.deleteImage(name));
    this.forgetUrl(name);
  }

  async addPhoto(spotId: number, file: Blob) {
    const blob = await processPhoto(file);
    await this.run(() => db.addPhoto({ spotId, fileName: newPhotoName(), createdAt: Date.now() }, blob));
    this.imageVersion++;
  }

  async deletePhoto(p: Photo) {
    await this.run(() => db.deletePhoto(p));
    this.forgetUrl(p.fileName);
    this.imageVersion++;
  }

  async exportBackup() {
    return this.run(() => db.exportBackupZip());
  }

  async importBackup(bytes: Uint8Array): Promise<number> {
    const n = await this.run(() => db.importBackupZip(bytes));
    for (const u of this.urls.values()) URL.revokeObjectURL(u);
    this.urls.clear();
    this.welcome = false; // restoring a backup initializes the list
    this.imageVersion++;
    await this.reload();
    void this.warmLogos();
    return n;
  }

  /** Object URL for a starter-spot logo: the IndexedDB copy when available, otherwise the bundled file. */
  async seedLogoUrl(asset: string): Promise<string> {
    const key = SEED_LOGO_PREFIX + asset;
    const hit = this.urls.get(key);
    if (hit) return hit;
    try {
      const blob = await seedLogoBlob(asset);
      if (blob) {
        const url = URL.createObjectURL(blob);
        this.urls.set(key, url);
        return url;
      }
    } catch { /* fall through to the network URL */ }
    return import.meta.env.BASE_URL + 'logos/' + asset;
  }

  /** Object URL for an image in IndexedDB (cached). */
  async imageUrl(name: string): Promise<string | null> {
    const hit = this.urls.get(name);
    if (hit) return hit;
    const img = await db.getImage(name);
    if (!img) return null;
    const url = URL.createObjectURL(img.blob);
    this.urls.set(name, url);
    return url;
  }

  private forgetUrl(name: string) {
    const u = this.urls.get(name);
    if (u) URL.revokeObjectURL(u);
    this.urls.delete(name);
  }
}

export const app = new AppState();

let pushed = false;
export function navigate(hash: string) {
  pushed = true;
  location.hash = hash;
}
export function goBack() {
  if (pushed) {
    pushed = false;
    history.back();
  } else {
    location.replace(location.pathname + location.search + '#/');
  }
}
