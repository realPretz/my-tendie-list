export type Category = 'FAST_FOOD' | 'SIT_DOWN' | 'FROZEN';
export type Status = 'PLAN_TO_TRY' | 'TRIED';

export const CATEGORIES: { id: Category; label: string; color: string }[] = [
  { id: 'FAST_FOOD', label: 'Fast Food', color: '#DC2626' },
  { id: 'SIT_DOWN', label: 'Sit-Down', color: '#2563EB' },
  { id: 'FROZEN', label: 'Frozen', color: '#0891B2' },
];

export const STATUSES: { id: Status; label: string }[] = [
  { id: 'PLAN_TO_TRY', label: 'Plan to Try' },
  { id: 'TRIED', label: 'Tried' },
];

export function categoryLabel(c: Category): string {
  return CATEGORIES.find((x) => x.id === c)!.label;
}
export function categoryColor(c: Category): string {
  return CATEGORIES.find((x) => x.id === c)!.color;
}
export function statusLabel(s: Status): string {
  return STATUSES.find((x) => x.id === s)!.label;
}

/** Same rules as Category.parse on Android: matches the enum name or label, falls back to Fast Food. */
export function parseCategory(v: unknown): Category {
  const s = typeof v === 'string' ? v.toLowerCase() : '';
  return CATEGORIES.find((c) => c.id.toLowerCase() === s || c.label.toLowerCase() === s)?.id ?? 'FAST_FOOD';
}
/** Same rules as Status.parse on Android: matches the enum name, falls back to Plan to Try. */
export function parseStatus(v: unknown): Status {
  const s = typeof v === 'string' ? v.toLowerCase() : '';
  return STATUSES.find((x) => x.id.toLowerCase() === s)?.id ?? 'PLAN_TO_TRY';
}

export interface Spot {
  id: number;
  name: string;
  category: Category;
  status: Status;
  flavor: number | null;
  texture: number | null;
  visualAppeal: number | null;
  value: number | null;
  price: string;
  pros: string[];
  cons: string[];
  /** File name of a bundled starter-spot logo in /logos. */
  logoAsset: string | null;
  /** Name of a user logo stored in the images store; overrides logoAsset. */
  logoFile: string | null;
  seeded: boolean;
  createdAt: number;
  ratedAt: number | null;
}

export interface Photo {
  id: number;
  spotId: number;
  /** Name in the images store, e.g. photo_ab12cd34-ef5.jpg */
  fileName: string;
  createdAt: number;
}

export type NewSpot = Omit<Spot, 'id'> & { id?: number };
export type NewPhoto = Omit<Photo, 'id'> & { id?: number };

export function blankSpot(name: string, category: Category, now = Date.now()): NewSpot {
  return {
    name: name.trim(), category, status: 'PLAN_TO_TRY',
    flavor: null, texture: null, visualAppeal: null, value: null,
    price: '', pros: [], cons: [], logoAsset: null, logoFile: null,
    seeded: false, createdAt: now, ratedAt: null,
  };
}

/** A spot as stored. `seedId` is web-only: set on spots loaded from the starter list. */
export type StoredSpot = Spot & { seedId?: string };
