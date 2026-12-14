import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../src/lib/db';
import { SEED, missingSeedEntries } from '../src/lib/seed';
import { blankSpot, type Spot, type StoredSpot } from '../src/lib/types';
import { buildZip, encodeBackup } from '../src/lib/backupCodec';

const names = (s: { name: string }[]) => s.map((x) => x.name).sort();

beforeEach(async () => {
  await db.wipeAll();
});

describe('first-visit welcome', () => {
  it('a brand-new database asks, and nothing is loaded before the choice', async () => {
    expect(await db.needsWelcome()).toBe(true);
    expect(await db.allSpots()).toHaveLength(0);
    // asking again (reload before choosing) still asks
    expect(await db.needsWelcome()).toBe(true);
  });

  it('"Load 49 TendieDex spots" loads them unrated with seed IDs, and never asks again', async () => {
    expect(await db.completeWelcome('tendiedex')).toBe(49);
    const spots = (await db.allSpots()) as StoredSpot[];
    expect(spots).toHaveLength(49);
    expect(spots.every((s) => s.status === 'PLAN_TO_TRY' && s.flavor == null && s.seeded && !!s.logoAsset)).toBe(true);
    expect(new Set(spots.map((s) => s.seedId)).size).toBe(49);
    expect(spots.map((s) => s.seedId).sort()).toEqual(SEED.map((e) => e.id).sort());
    expect(await db.needsWelcome()).toBe(false);
    expect(await db.initChoice()).toBe('tendiedex');
    // a second answer is ignored
    expect(await db.completeWelcome('empty')).toBe(0);
    expect(await db.allSpots()).toHaveLength(49);
  });

  it('"Start with an empty list" leaves it empty, and never asks again even after deleting everything', async () => {
    expect(await db.needsWelcome()).toBe(true);
    expect(await db.completeWelcome('empty')).toBe(0);
    expect(await db.allSpots()).toHaveLength(0);
    expect(await db.needsWelcome()).toBe(false);
    expect(await db.initChoice()).toBe('empty');
    expect(await db.needsWelcome()).toBe(false);
  });

  it('restoring a backup on a fresh device initializes the list and does not trigger the prompt', async () => {
    const spot = { ...blankSpot('My Spot', 'FAST_FOOD', 1), id: 1, flavor: 4 };
    const zip = buildZip(encodeBackup([spot], [], 1), []);
    expect(await db.needsWelcome()).toBe(true);
    expect(await db.importBackupZip(zip)).toBe(1);
    expect(await db.needsWelcome()).toBe(false);
    expect(names(await db.allSpots())).toEqual(['My Spot']);
    // the prompt cannot overwrite the restored data
    await db.completeWelcome('tendiedex');
    expect(names(await db.allSpots())).toEqual(['My Spot']);
  });

  it('an install from the previous version (auto-seeded, meta seeded_v1) is not asked and keeps its data', async () => {
    const d = await db.db();
    await d.add('spots', { ...blankSpot('Chick-fil-A', 'FAST_FOOD', 1), flavor: 5, status: 'TRIED' } as any);
    await d.put('meta', true, 'seeded_v1');
    expect(await db.needsWelcome()).toBe(false);
    const spots = await db.allSpots();
    expect(spots).toHaveLength(1);
    expect(spots[0].flavor).toBe(5);
  });

  it('a database that already has spots but no marker is not asked', async () => {
    await db.addSpot(blankSpot('Mine', 'FROZEN'));
    expect(await db.needsWelcome()).toBe(false);
    expect(await db.allSpots()).toHaveLength(1);
  });
});

describe('Settings: Load TendieDex spots', () => {
  it('fills an empty list and adds nothing the second time', async () => {
    await db.completeWelcome('empty');
    expect(await db.loadMissingSeedSpots()).toBe(49);
    expect(await db.loadMissingSeedSpots()).toBe(0);
    expect(await db.allSpots()).toHaveLength(49);
  });

  it('adds only missing spots and never touches existing ratings or photos', async () => {
    await db.completeWelcome('tendiedex');
    const all = await db.allSpots();
    const keep = all[0], renamed = all[1];
    // rate one, rename another seeded spot, delete three
    await db.saveSpot({ ...keep, flavor: 5, texture: 2, status: 'TRIED', ratedAt: 9 });
    await db.saveSpot({ ...renamed, name: 'My renamed favorite', value: 4, status: 'TRIED' });
    await db.addPhoto({ spotId: keep.id, fileName: 'photo_keep-1.jpg', createdAt: 1 }, new Blob([new Uint8Array([7])]));
    for (const s of all.slice(2, 5)) await db.deleteSpot(s);
    await db.addSpot(blankSpot('Corner Diner', 'SIT_DOWN'));
    const before = (await db.allSpots()).sort((a, b) => a.id - b.id);

    expect(await db.loadMissingSeedSpots()).toBe(3);
    const after = await db.allSpots();
    expect(after).toHaveLength(50);
    // existing rows unchanged
    expect(after.filter((s) => before.some((b) => b.id === s.id)).sort((a, b) => a.id - b.id)).toEqual(before);
    expect((await db.photosFor(keep.id)).map((p) => p.fileName)).toEqual(['photo_keep-1.jpg']);
    // the renamed seed spot was recognized by its seed ID and not re-added
    expect(after.filter((s) => s.name === 'My renamed favorite')).toHaveLength(1);
    expect(await db.loadMissingSeedSpots()).toBe(0);
  });

  it('falls back to a case-insensitive name match for spots without a seed ID (e.g. from Android backups)', async () => {
    await db.completeWelcome('empty');
    const android = { ...blankSpot('  chick-fil-a ', 'FAST_FOOD'), flavor: 3, status: 'TRIED' as const, seeded: true };
    await db.addSpot(android);
    await db.addSpot({ ...blankSpot('CULVERS', 'FAST_FOOD'), seeded: true });
    expect(await db.loadMissingSeedSpots()).toBe(47);
    const spots = await db.allSpots();
    expect(spots).toHaveLength(49);
    const cfa = spots.filter((s) => s.name.trim().toLowerCase() === 'chick-fil-a');
    expect(cfa).toHaveLength(1);
    expect(cfa[0].flavor).toBe(3);
  });

  it('matching helper: seed ID wins, then name; ignores case and extra spaces', () => {
    const seed = SEED.slice(0, 3);
    expect(missingSeedEntries([], seed)).toHaveLength(3);
    expect(missingSeedEntries([{ name: 'anything', seedId: seed[0].id }], seed).map((e) => e.id)).toEqual([seed[1].id, seed[2].id]);
    expect(missingSeedEntries([{ name: seed[1].name.toUpperCase() + '  ' }], seed).map((e) => e.id)).toEqual([seed[0].id, seed[2].id]);
  });
});
