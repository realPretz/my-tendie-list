import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import type { NewPhoto, Photo, Spot } from './types';
import { parseCategory, parseStatus } from './types';

/**
 * Backup format shared with the Android app (BackupCodec.kt / BackupManager.kt):
 * a .zip holding backup.json plus logos/<file> (user logos) and photos/<file> (tendie photos).
 */
export const FORMAT = 'my-tendie-list-backup';
export const LOGOS = 'logos/';
export const PHOTOS = 'photos/';
const SAFE_ENTRY = /^(logos|photos)\/[A-Za-z0-9._-]+$/;

export interface BackupPhoto { path: string; createdAt: number }
export interface BackupSpot {
  id: number; name: string; category: string; status: string;
  flavor: number | null; texture: number | null; visualAppeal: number | null; value: number | null;
  price: string; pros: string[]; cons: string[];
  logoAsset: string | null; logo: string | null; seeded: boolean;
  createdAt: number; ratedAt: number | null; photos: BackupPhoto[];
}
export interface BackupFile { format: string; version: number; exportedAt: number; spots: BackupSpot[] }

export function isSafeEntry(name: string): boolean {
  return SAFE_ENTRY.test(name) && !name.endsWith('/.') && !name.endsWith('/..');
}

export function encodeBackup(spots: Spot[], photos: Photo[], exportedAt: number): string {
  const bySpot = new Map<number, Photo[]>();
  for (const p of photos) bySpot.set(p.spotId, [...(bySpot.get(p.spotId) ?? []), p]);
  const file: BackupFile = {
    format: FORMAT, version: 1, exportedAt,
    spots: [...spots].sort((a, b) => a.id - b.id).map((s) => ({
      id: s.id, name: s.name, category: s.category, status: s.status,
      flavor: s.flavor, texture: s.texture, visualAppeal: s.visualAppeal, value: s.value,
      price: s.price, pros: s.pros, cons: s.cons, logoAsset: s.logoAsset,
      logo: s.logoFile ? LOGOS + s.logoFile : null, seeded: s.seeded,
      createdAt: s.createdAt, ratedAt: s.ratedAt,
      photos: (bySpot.get(s.id) ?? []).sort((a, b) => a.createdAt - b.createdAt)
        .map((p) => ({ path: PHOTOS + p.fileName, createdAt: p.createdAt })),
    })),
  };
  return JSON.stringify(file, null, 4);
}

const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null);
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const req = (v: number | null, what: string): number => {
  if (v == null) throw new Error('Backup is missing ' + what);
  return v;
};

export function decodeBackup(text: string): BackupFile {
  let raw: any;
  try { raw = JSON.parse(text); } catch { throw new Error('Not a My Tendie List backup'); }
  if (!raw || raw.format !== FORMAT) throw new Error('Not a My Tendie List backup');
  if (!Array.isArray(raw.spots)) throw new Error('Backup is missing spots');
  return {
    format: FORMAT,
    version: int(raw.version) ?? 1,
    exportedAt: req(int(raw.exportedAt), 'exportedAt'),
    spots: raw.spots.map((b: any): BackupSpot => {
      if (typeof b?.name !== 'string') throw new Error('Backup spot is missing a name');
      return {
        id: req(int(b.id), 'a spot id'), name: b.name, category: str(b.category), status: str(b.status),
        flavor: int(b.flavor), texture: int(b.texture), visualAppeal: int(b.visualAppeal), value: int(b.value),
        price: str(b.price), pros: strList(b.pros), cons: strList(b.cons),
        logoAsset: typeof b.logoAsset === 'string' ? b.logoAsset : null,
        logo: typeof b.logo === 'string' ? b.logo : null,
        seeded: b.seeded === true, createdAt: req(int(b.createdAt), 'createdAt'), ratedAt: int(b.ratedAt),
        photos: Array.isArray(b.photos)
          ? b.photos.filter((p: any) => typeof p?.path === 'string').map((p: any) => ({ path: p.path, createdAt: int(p.createdAt) ?? 0 }))
          : [],
      };
    }),
  };
}

const clamp = (v: number | null) => (v == null ? null : Math.min(5, Math.max(1, v)));

/** Converts a decoded backup into rows (spot ids preserved; photo ids are reassigned on insert). */
export function toEntities(file: BackupFile): { spots: Spot[]; photos: NewPhoto[] } {
  const spots: Spot[] = file.spots.map((b) => ({
    id: b.id, name: b.name, category: parseCategory(b.category), status: parseStatus(b.status),
    flavor: clamp(b.flavor), texture: clamp(b.texture), visualAppeal: clamp(b.visualAppeal), value: clamp(b.value),
    price: b.price, pros: b.pros, cons: b.cons, logoAsset: b.logoAsset,
    logoFile: b.logo && b.logo.startsWith(LOGOS) ? b.logo.slice(LOGOS.length) : null,
    seeded: b.seeded, createdAt: b.createdAt, ratedAt: b.ratedAt,
  }));
  const photos: NewPhoto[] = file.spots.flatMap((b) =>
    b.photos.filter((p) => p.path.startsWith(PHOTOS))
      .map((p) => ({ spotId: b.id, fileName: p.path.slice(PHOTOS.length), createdAt: p.createdAt })));
  return { spots, photos };
}

/** Builds the zip: backup.json first, then logos/ and photos/ entries. */
export function buildZip(json: string, files: { path: string; data: Uint8Array }[]): Uint8Array {
  const entries: Record<string, Uint8Array> = { 'backup.json': strToU8(json) };
  for (const f of files) if (isSafeEntry(f.path)) entries[f.path] = f.data;
  return zipSync(entries, { level: 6 });
}

/** Reads a backup zip; ignores anything that is not backup.json or a safe logos/ or photos/ entry. */
export function readZip(bytes: Uint8Array): { file: BackupFile; images: Map<string, Uint8Array> } {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, { filter: (f) => f.name === 'backup.json' || isSafeEntry(f.name) });
  } catch {
    throw new Error("That file isn't a valid .zip");
  }
  const json = entries['backup.json'];
  if (!json) throw new Error('backup.json not found in the zip');
  const file = decodeBackup(strFromU8(json));
  const images = new Map<string, Uint8Array>();
  for (const [name, data] of Object.entries(entries)) if (name !== 'backup.json') images.set(name, data);
  return { file, images };
}

/** Applies the same clean-up as Android: drop photos and user logos whose files are missing from the zip. */
export function planImport(file: BackupFile, images: Map<string, Uint8Array>) {
  const { spots, photos } = toEntities(file);
  const keptPhotos = photos.filter((p) => images.has(PHOTOS + p.fileName));
  const fixedSpots = spots.map((s) => (s.logoFile != null && !images.has(LOGOS + s.logoFile) ? { ...s, logoFile: null } : s));
  return { spots: fixedSpots, photos: keptPhotos };
}
