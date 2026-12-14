import { allSpots, getImage, putImage } from './db';
import type { StoredImage } from './db';

/**
 * Seed (TendieDex) logos are not precached by the service worker, so people who decline the preload
 * never download them. Instead, when a spot that uses a seed logo is in the list, its logo file is
 * copied into IndexedDB. That keeps it available offline even if the browser evicts the HTTP/Cache
 * Storage copy, and it sits next to the user's own data.
 */
export const SEED_LOGO_PREFIX = 'seedlogo:';

export function seedLogoUrl(asset: string): string {
  return import.meta.env.BASE_URL + 'logos/' + asset;
}

async function fetchLogo(asset: string): Promise<Blob | null> {
  try {
    const res = await fetch(seedLogoUrl(asset));
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

/** Copies any seed logos used by current spots that are not stored yet. Safe to call often. */
export async function cacheSeedLogos(): Promise<void> {
  const assets = new Set((await allSpots()).map((s) => (!s.logoFile ? s.logoAsset : null)).filter((x): x is string => !!x));
  for (const asset of assets) {
    if (await getImage(SEED_LOGO_PREFIX + asset)) continue;
    const blob = await fetchLogo(asset);
    if (blob) await putImage({ name: SEED_LOGO_PREFIX + asset, kind: 'logo', blob } satisfies StoredImage);
  }
}

/** The stored copy of a seed logo, fetching and storing it if needed. */
export async function seedLogoBlob(asset: string): Promise<Blob | null> {
  const hit = await getImage(SEED_LOGO_PREFIX + asset);
  if (hit) return hit.blob;
  const blob = await fetchLogo(asset);
  if (blob) await putImage({ name: SEED_LOGO_PREFIX + asset, kind: 'logo', blob });
  return blob;
}
