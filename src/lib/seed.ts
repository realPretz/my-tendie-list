import seedJson from './seed_spots.json';
import { parseCategory, type Category, type Spot } from './types';

export interface SeedEntry { id: string; name: string; category: string; logo?: string | null }

export const SEED: SeedEntry[] = seedJson as SeedEntry[];
export const SEED_COUNT = SEED.length;

/** Case- and whitespace-insensitive name key used for the fallback match. */
export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

export function seedSpot(e: SeedEntry, createdAt: number) {
  return {
    name: e.name, category: parseCategory(e.category) as Category, status: 'PLAN_TO_TRY' as const,
    flavor: null, texture: null, visualAppeal: null, value: null, price: '', pros: [] as string[], cons: [] as string[],
    logoAsset: e.logo ?? null, logoFile: null, seeded: true, createdAt, ratedAt: null,
    seedId: e.id,
  };
}

type Existing = Pick<Spot, 'name'> & { seedId?: string; seeded?: boolean };

/**
 * Seed entries that are not in `existing` yet.
 * A seed counts as present when a spot carries its seed ID, or (fallback) when a spot has the same
 * name ignoring case, e.g. spots imported from an Android backup or renamed seed spots.
 */
export function missingSeedEntries(existing: Existing[], seed: SeedEntry[] = SEED): SeedEntry[] {
  const ids = new Set(existing.map((s) => s.seedId).filter((x): x is string => !!x).map(normalizeSeedId));
  const names = new Set(existing.map((s) => nameKey(s.name)));
  return seed.filter((e) => !ids.has(e.id) && !names.has(nameKey(e.name)));
}


const LEGACY_SEED_PREFIX = 'tendiedex:';
const SEED_PREFIX = 'starter:';

/** Seed IDs used to start with "tendiedex:". Treat the old and new prefixes as the same ID. */
export function normalizeSeedId(id: string): string {
  return id.startsWith(LEGACY_SEED_PREFIX) ? SEED_PREFIX + id.slice(LEGACY_SEED_PREFIX.length) : id;
}
