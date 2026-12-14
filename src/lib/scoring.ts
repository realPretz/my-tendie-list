import type { Spot } from './types';

/** Average of the rated categories (1-5 each); null when nothing is rated yet. */
export function overallOf(flavor: number | null, texture: number | null, visualAppeal: number | null, value: number | null): number | null {
  const rated = [flavor, texture, visualAppeal, value].filter((v): v is number => v != null);
  return rated.length === 0 ? null : rated.reduce((a, b) => a + b, 0) / rated.length;
}

export function overall(s: Pick<Spot, 'flavor' | 'texture' | 'visualAppeal' | 'value'>): number | null {
  return overallOf(s.flavor, s.texture, s.visualAppeal, s.value);
}

export function scoreNumber(score: number | null): string {
  return score == null ? '-' : score.toFixed(2);
}

export function outOfFive(score: number | null): string {
  return score == null ? 'Unrated' : scoreNumber(score) + ' / 5';
}

/** Any star change marks the spot Tried and stamps the rating date; clearing all stars clears the date. */
export function applyRating<T extends Spot>(s: T, now = Date.now()): T {
  return overall(s) != null ? { ...s, status: 'TRIED', ratedAt: now } : { ...s, ratedAt: null };
}
