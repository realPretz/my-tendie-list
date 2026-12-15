import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { NewPhoto, NewSpot, Photo, Spot, StoredSpot } from './types';
import { buildZip, encodeBackup, LOGOS, PHOTOS, planImport, readZip } from './backupCodec';
import { SEED, missingSeedEntries, nameKey, normalizeSeedId, seedSpot } from './seed';

export interface StoredImage { name: string; kind: 'logo' | 'photo'; blob: Blob }

interface TendieDB extends DBSchema {
  spots: { key: number; value: Spot };
  photos: { key: number; value: Photo; indexes: { spotId: number } };
  images: { key: string; value: StoredImage };
  meta: { key: string; value: unknown };
}

export const DB_NAME = 'my-tendie-list';
let dbp: Promise<IDBPDatabase<TendieDB>> | null = null;

export function db(): Promise<IDBPDatabase<TendieDB>> {
  dbp ??= openDB<TendieDB>(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore('spots', { keyPath: 'id', autoIncrement: true });
      const photos = d.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
      photos.createIndex('spotId', 'spotId');
      d.createObjectStore('images', { keyPath: 'name' });
      d.createObjectStore('meta');
    },
  });
  return dbp;
}

/** For tests: forget the cached connection. */
export async function closeDb() {
  if (dbp) (await dbp).close();
  dbp = null;
}

/**
 * Set once the list has been initialized: the user answered the first-visit prompt, restored a backup,
 * or the app was already in use before the prompt existed (earlier versions set 'seeded_v1').
 */
const INITIALIZED = 'initialized_v1';
const LEGACY_SEEDED = 'seeded_v1';
/** 'starter' | 'empty' | 'backup' | 'existing': what initialized the list ('tendiedex' is the older name for 'starter'). */
const INIT_CHOICE = 'init_choice';

export type InitChoice = 'starter' | 'empty';

/**
 * One-time, idempotent clean-up of older data: seed IDs stored as "tendiedex:<slug>" become
 * "starter:<slug>", and a stored first-visit choice of "tendiedex" becomes "starter".
 * Matching also accepts the old prefix, so nothing breaks if this has not run yet.
 */
export async function migrateSeedIds(): Promise<void> {
  const d = await db();
  const tx = d.transaction(['spots', 'meta'], 'readwrite');
  const store = tx.objectStore('spots');
  for (const s of (await store.getAll()) as StoredSpot[]) {
    if (s.seedId && normalizeSeedId(s.seedId) !== s.seedId) await store.put({ ...s, seedId: normalizeSeedId(s.seedId) } as Spot);
  }
  const meta = tx.objectStore('meta');
  if ((await meta.get(INIT_CHOICE)) === 'tendiedex') await meta.put('starter', INIT_CHOICE);
  await tx.done;
}

export function seedSpots(now = Date.now()): NewSpot[] {
  return SEED.map((e, i) => seedSpot(e, now + i));
}

/**
 * True when the first-visit welcome prompt should be shown: the database has never been initialized.
 * Earlier installs (meta 'seeded_v1') and any database that already holds spots count as initialized,
 * and are marked so without changing their data.
 */
export async function needsWelcome(): Promise<boolean> {
  const d = await db();
  const tx = d.transaction(['spots', 'meta'], 'readwrite');
  const meta = tx.objectStore('meta');
  let needed = false;
  if (!(await meta.get(INITIALIZED))) {
    if ((await meta.get(LEGACY_SEEDED)) || (await tx.objectStore('spots').count()) > 0) {
      await meta.put(true, INITIALIZED);
      await meta.put('existing', INIT_CHOICE);
    } else {
      needed = true;
    }
  }
  await tx.done;
  return needed;
}

/**
 * Records the first-visit choice. Only acts while the list is uninitialized and empty,
 * so it can never overwrite data. Returns the number of starter spots loaded.
 */
export async function completeWelcome(choice: InitChoice, now = Date.now()): Promise<number> {
  const d = await db();
  const tx = d.transaction(['spots', 'meta'], 'readwrite');
  const meta = tx.objectStore('meta');
  let added = 0;
  const fresh = !(await meta.get(INITIALIZED)) && !(await meta.get(LEGACY_SEEDED)) && (await tx.objectStore('spots').count()) === 0;
  if (fresh) {
    if (choice === 'starter') {
      for (const s of seedSpots(now)) { await tx.objectStore('spots').add(s as Spot); added++; }
    }
    await meta.put(true, INITIALIZED);
    await meta.put(choice, INIT_CHOICE);
  }
  await tx.done;
  return added;
}

export async function initChoice(): Promise<string | undefined> {
  return (await (await db()).get('meta', INIT_CHOICE)) as string | undefined;
}

/**
 * Adds the starter spots that are not in the list yet (matched by seed ID, then by
 * case-insensitive name). Existing spots, ratings and photos are never changed. Returns how many were added.
 */
export async function loadMissingSeedSpots(now = Date.now()): Promise<number> {
  const d = await db();
  const tx = d.transaction(['spots', 'meta'], 'readwrite');
  const store = tx.objectStore('spots');
  const existing = (await store.getAll()) as StoredSpot[];
  const missing = missingSeedEntries(existing);
  for (const [i, e] of missing.entries()) await store.add(seedSpot(e, now + i) as unknown as Spot);
  const meta = tx.objectStore('meta');
  if (!(await meta.get(INITIALIZED))) {
    await meta.put(true, INITIALIZED);
    await meta.put('existing', INIT_CHOICE);
  }
  await tx.done;
  return missing.length;
}

export async function allSpots(): Promise<Spot[]> { return (await db()).getAll('spots'); }
export async function allPhotos(): Promise<Photo[]> { return (await db()).getAll('photos'); }
export async function getSpot(id: number): Promise<Spot | undefined> { return (await db()).get('spots', id); }
export async function photosFor(spotId: number): Promise<Photo[]> {
  const list = await (await db()).getAllFromIndex('photos', 'spotId', spotId);
  return list.sort((a, b) => a.createdAt - b.createdAt);
}

export async function addSpot(s: NewSpot): Promise<number> {
  const { id: _ignored, ...rest } = s;
  return (await db()).add('spots', rest as Spot);
}

/** Strips Svelte proxies so IndexedDB can clone the object. */
function plain(s: Spot): Spot {
  return { ...s, pros: [...s.pros], cons: [...s.cons] };
}

export async function saveSpot(s: Spot): Promise<void> {
  await (await db()).put('spots', plain(s));
}

export async function deleteSpot(s: Spot): Promise<void> {
  const d = await db();
  const tx = d.transaction(['spots', 'photos', 'images'], 'readwrite');
  const photos = await tx.objectStore('photos').index('spotId').getAll(s.id);
  for (const p of photos) {
    await tx.objectStore('photos').delete(p.id);
    await tx.objectStore('images').delete(p.fileName);
  }
  if (s.logoFile) await tx.objectStore('images').delete(s.logoFile);
  await tx.objectStore('spots').delete(s.id);
  await tx.done;
}

export async function putImage(img: StoredImage): Promise<void> { await (await db()).put('images', img); }
export async function getImage(name: string): Promise<StoredImage | undefined> { return (await db()).get('images', name); }
export async function deleteImage(name: string): Promise<void> { await (await db()).delete('images', name); }

export async function addPhoto(p: NewPhoto, blob: Blob): Promise<number> {
  const d = await db();
  const tx = d.transaction(['photos', 'images'], 'readwrite');
  await tx.objectStore('images').put({ name: p.fileName, kind: 'photo', blob });
  const { id: _ignored, ...rest } = p;
  const id = await tx.objectStore('photos').add(rest as Photo);
  await tx.done;
  return id;
}

export async function deletePhoto(p: Photo): Promise<void> {
  const d = await db();
  const tx = d.transaction(['photos', 'images'], 'readwrite');
  await tx.objectStore('photos').delete(p.id);
  await tx.objectStore('images').delete(p.fileName);
  await tx.done;
}

async function blobBytes(b: Blob): Promise<Uint8Array> {
  return new Uint8Array(await b.arrayBuffer());
}

/** Builds a backup .zip identical in layout to the Android export. */
export async function exportBackupZip(now = Date.now()): Promise<{ bytes: Uint8Array; count: number }> {
  const [spots, photos] = await Promise.all([allSpots(), allPhotos()]);
  const json = encodeBackup(spots, photos, now);
  const files: { path: string; data: Uint8Array }[] = [];
  for (const name of new Set(spots.map((s) => s.logoFile).filter((x): x is string => !!x))) {
    const img = await getImage(name);
    if (img) files.push({ path: LOGOS + name, data: await blobBytes(img.blob) });
  }
  for (const p of photos) {
    const img = await getImage(p.fileName);
    if (img) files.push({ path: PHOTOS + p.fileName, data: await blobBytes(img.blob) });
  }
  return { bytes: buildZip(json, files), count: spots.length };
}

function mimeFor(name: string): string {
  const n = name.toLowerCase();
  if (n.endsWith('.png')) return 'image/png';
  if (n.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

/** Replaces everything with the contents of a backup zip (from either the web or the Android app). */
export async function importBackupZip(bytes: Uint8Array): Promise<number> {
  const { file, images } = readZip(bytes);
  const { spots, photos } = planImport(file, images);
  // seedId is not stored in backups: recover it for seed spots whose name still matches a starter spot,
  // so "Load starter spots" can recognize them by seed ID even if they are renamed later.
  const seedIdByName = new Map(SEED.map((e) => [nameKey(e.name), e.id]));
  const tagged: StoredSpot[] = spots.map((s) => {
    const id = s.seeded ? seedIdByName.get(nameKey(s.name)) : undefined;
    return id ? { ...s, seedId: id } : s;
  });
  const d = await db();
  const tx = d.transaction(['spots', 'photos', 'images', 'meta'], 'readwrite');
  await Promise.all([tx.objectStore('spots').clear(), tx.objectStore('photos').clear(), tx.objectStore('images').clear()]);
  for (const s of tagged) await tx.objectStore('spots').put(s);
  for (const p of photos) await tx.objectStore('photos').add(p as Photo);
  const usedLogos = new Set(spots.map((s) => s.logoFile).filter(Boolean));
  for (const [path, data] of images) {
    const isLogo = path.startsWith(LOGOS);
    const name = path.slice(isLogo ? LOGOS.length : PHOTOS.length);
    if (isLogo && !usedLogos.has(name)) continue;
    if (!isLogo && !photos.some((p) => p.fileName === name)) continue;
    await tx.objectStore('images').put({ name, kind: isLogo ? 'logo' : 'photo', blob: new Blob([data as BlobPart], { type: mimeFor(name) }) });
  }
  const meta = tx.objectStore('meta');
  await meta.put(true, INITIALIZED);
  if (!(await meta.get(INIT_CHOICE))) await meta.put('backup', INIT_CHOICE);
  await tx.done;
  return spots.length;
}

export async function wipeAll(): Promise<void> {
  const d = await db();
  const tx = d.transaction(['spots', 'photos', 'images', 'meta'], 'readwrite');
  await Promise.all(['spots', 'photos', 'images', 'meta'].map((n) => tx.objectStore(n as 'spots').clear()));
  await tx.done;
}
