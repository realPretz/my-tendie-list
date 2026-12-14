import type { Category, Spot } from './types';
import { overall } from './scoring';

export type ListTab = 'TRIED' | 'PLAN_TO_TRY' | 'ALL';
export const TABS: { id: ListTab; label: string }[] = [
  { id: 'TRIED', label: 'Tried' },
  { id: 'PLAN_TO_TRY', label: 'Plan to Try' },
  { id: 'ALL', label: 'All' },
];

export type SortOption = 'OVERALL' | 'FLAVOR' | 'TEXTURE' | 'VISUAL' | 'VALUE' | 'NAME' | 'DATE_RATED';
export const SORTS: { id: SortOption; label: string }[] = [
  { id: 'OVERALL', label: 'Overall Score' },
  { id: 'FLAVOR', label: 'Flavor' },
  { id: 'TEXTURE', label: 'Texture' },
  { id: 'VISUAL', label: 'Visual Appeal' },
  { id: 'VALUE', label: 'Value' },
  { id: 'NAME', label: 'Name' },
  { id: 'DATE_RATED', label: 'Date Rated' },
];

export interface RankedSpot { spot: Spot; rank: number | null }

const byName = (a: Spot, b: Spot) => {
  const x = a.name.toLowerCase(), y = b.name.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
};

/** MyAnimeList-style global rank: every Tried + rated spot ordered by overall score (ties by name). */
export function ranks(spots: Spot[]): Map<number, number> {
  const list = spots.filter((s) => s.status === 'TRIED' && overall(s) != null)
    .sort((a, b) => (overall(b)! - overall(a)!) || byName(a, b));
  return new Map(list.map((s, i) => [s.id, i + 1]));
}

export function stats(spots: Spot[]) {
  const tried = spots.filter((s) => s.status === 'TRIED');
  const scores = tried.map(overall).filter((v): v is number => v != null);
  return {
    tried: tried.length,
    planToTry: spots.filter((s) => s.status === 'PLAN_TO_TRY').length,
    average: scores.length === 0 ? null : scores.reduce((a, b) => a + b, 0) / scores.length,
  };
}

function key(s: Spot, sort: SortOption): number | null {
  switch (sort) {
    case 'OVERALL': return overall(s);
    case 'FLAVOR': return s.flavor;
    case 'TEXTURE': return s.texture;
    case 'VISUAL': return s.visualAppeal;
    case 'VALUE': return s.value;
    case 'DATE_RATED': return s.ratedAt;
    default: return null;
  }
}

export function visible(spots: Spot[], tab: ListTab, query: string, category: Category | null, sort: SortOption): RankedSpot[] {
  const r = ranks(spots);
  const q = query.trim().toLowerCase();
  const filtered = spots.filter((s) => {
    const tabOk = tab === 'ALL' || s.status === tab;
    return tabOk && (category == null || s.category === category) && (q === '' || s.name.toLowerCase().includes(q));
  });
  const sorted = sort === 'NAME'
    ? filtered.sort(byName)
    : filtered.sort((a, b) => {
        const ka = key(a, sort), kb = key(b, sort);
        if ((ka == null) !== (kb == null)) return ka == null ? 1 : -1;
        return ((kb ?? 0) - (ka ?? 0)) || byName(a, b);
      });
  return sorted.map((spot) => ({ spot, rank: spot.status === 'TRIED' ? r.get(spot.id) ?? null : null }));
}
