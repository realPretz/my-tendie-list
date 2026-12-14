import { describe, expect, it } from 'vitest';
import { applyRating, outOfFive, overall, overallOf, scoreNumber } from '../src/lib/scoring';
import { ranks, stats, visible } from '../src/lib/listLogic';
import { blankSpot, type Spot } from '../src/lib/types';

const spot = (id: number, name: string, r: Partial<Spot> = {}): Spot => ({ ...blankSpot(name, 'FAST_FOOD', 1000 + id), id, ...r });

describe('overall score', () => {
  it('is null when nothing is rated', () => {
    expect(overallOf(null, null, null, null)).toBeNull();
    expect(outOfFive(null)).toBe('Unrated');
    expect(scoreNumber(null)).toBe('-');
  });
  it('averages only the filled-in categories', () => {
    expect(overallOf(5, null, null, null)).toBe(5);
    expect(overallOf(5, 4, null, null)).toBe(4.5);
    expect(overallOf(5, 4, 3, null)).toBe(4);
    expect(overallOf(5, 4, 4, 2)).toBe(3.75);
  });
  it('formats like Android (two decimals)', () => {
    expect(scoreNumber(overallOf(5, 4, 4, null))).toBe('4.33');
    expect(outOfFive(4)).toBe('4.00 / 5');
  });
  it('marks a spot Tried when rated and clears ratedAt when all stars are cleared', () => {
    const rated = applyRating(spot(1, 'A', { flavor: 4 }), 42);
    expect(rated.status).toBe('TRIED');
    expect(rated.ratedAt).toBe(42);
    const cleared = applyRating({ ...rated, flavor: null }, 99);
    expect(cleared.ratedAt).toBeNull();
    expect(cleared.status).toBe('TRIED');
  });
});

describe('list logic', () => {
  const spots = [
    spot(1, 'Canes', { status: 'TRIED', flavor: 5, texture: 5 }),
    spot(2, 'Bojangles', { status: 'TRIED', flavor: 4 }),
    spot(3, 'Arbys', { status: 'TRIED', flavor: 4 }),
    spot(4, 'Zaxbys'),
    spot(5, 'Tried but unrated', { status: 'TRIED' }),
  ];
  it('ranks Tried + rated spots by score, ties by name', () => {
    const r = ranks(spots);
    expect([r.get(1), r.get(3), r.get(2)]).toEqual([1, 2, 3]);
    expect(r.has(4)).toBe(false);
    expect(r.has(5)).toBe(false);
  });
  it('computes stats', () => {
    const s = stats(spots);
    expect(s.tried).toBe(4);
    expect(s.planToTry).toBe(1);
    expect(s.average).toBeCloseTo((5 + 4 + 4) / 3);
  });
  it('filters by tab and search, unrated last', () => {
    expect(visible(spots, 'TRIED', '', null, 'OVERALL').map((x) => x.spot.id)).toEqual([1, 3, 2, 5]);
    expect(visible(spots, 'PLAN_TO_TRY', '', null, 'OVERALL').map((x) => x.spot.id)).toEqual([4]);
    expect(visible(spots, 'ALL', 'ANG', null, 'NAME').map((x) => x.spot.name)).toEqual(['Bojangles']);
  });
});
