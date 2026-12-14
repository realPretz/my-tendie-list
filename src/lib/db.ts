import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { NewPhoto, NewSpot, Photo, Spot } from './types';
import { buildZip, encodeBackup, LOGOS, PHOTOS, planImport, readZip } from './backupCodec';
import seedJson from './seed_spots.json';
import { parseCategory } from './types';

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

const SEEDED = 'seeded_v1';

export function seedSpots(now = Date.now()): NewSpot[] {
  return (seedJson as { name: string; category: string; logo?: string | null }[]).map((s, i) => ({
    name: s.name, category: parseCategory(s.category), status: 'PLAN_TO_TRY',
    flavor: null, texture: null, visualAppeal: null, value: null, price: '', pros: [], cons: [],
    logoAsset: s.logo ?? null, logoFile: null, seeded: true, createdAt: now + i, ratedAt: null,
  }));
}

/** Loads the TendieDex starter spots (unrated, Plan to Try) the first time the app opens. */
export async function ensureSeeded(): Promise<void> {
  const d = await db();
  const tx = d.transaction(['spots', 'meta'], 'readwrite');
  if (!(await tx.objectStore('meta').get(SEEDED))) {
    if ((await tx.objectStore('spots').count()) === 0) {
      for (const s of seedSpots()) await tx.objectStore('spots').add(s as Spot);
    }
    await tx.objectStore('meta').put(true, SEEDED);
  }
  await tx.done;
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
  const d = await db();
  const tx = d.transaction(['spots', 'photos', 'images', 'meta'], 'readwrite');
  await Promise.all([tx.objectStore('spots').clear(), tx.objectStore('photos').clear(), tx.objectStore('images').clear()]);
  for (const s of spots) await tx.objectStore('spots').put(s);
  for (const p of photos) await tx.objectStore('photos').add(p as Photo);
  const usedLogos = new Set(spots.map((s) => s.logoFile).filter(Boolean));
  for (const [path, data] of images) {
    const isLogo = path.startsWith(LOGOS);
    const name = path.slice(isLogo ? LOGOS.length : PHOTOS.length);
    if (isLogo && !usedLogos.has(name)) continue;
    if (!isLogo && !photos.some((p) => p.fileName === name)) continue;
    await tx.objectStore('images').put({ name, kind: isLogo ? 'logo' : 'photo', blob: new Blob([data as BlobPart], { type: mimeFor(name) }) });
  }
  await tx.objectStore('meta').put(true, SEEDED);
  await tx.done;
  return spots.length;
}

export async function wipeAll(): Promise<void> {
  const d = await db();
  const tx = d.transaction(['spots', 'photos', 'images', 'meta'], 'readwrite');
  await Promise.all(['spots', 'photos', 'images', 'meta'].map((n) => tx.objectStore(n as 'spots').clear()));
  await tx.done;
}
