import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../src/lib/db';
import { SEED, missingSeedEntries, normalizeSeedId } from '../src/lib/seed';
import type { StoredSpot } from '../src/lib/types';

const legacy = (id: string) => id.replace(/^starter:/, 'tendiedex:');

/** Simulates a list created by the previous version: seed IDs stored with the old prefix. */
async function oldInstall(opts: { rename?: boolean } = {}) {
  await db.completeWelcome('starter');
  const d = await db.db();
  for (const s of (await d.getAll('spots')) as StoredSpot[]) {
    await d.put('spots', { ...s, seedId: s.seedId ? legacy(s.seedId) : s.seedId } as any);
  }
  await d.put('meta', 'tendiedex', 'init_choice');
  if (opts.rename) {
    const all = await db.allSpots();
    await db.saveSpot({ ...all[0], name: 'Renamed starter spot', flavor: 5, status: 'TRIED' });
    await db.deleteSpot(all[1]);
  }
}

beforeEach(async () => {
  await db.wipeAll();
});

describe('seed ID prefix migration', () => {
  it('normalizes the old prefix', () => {
    expect(normalizeSeedId('tendiedex:culvers')).toBe('starter:culvers');
    expect(normalizeSeedId('starter:culvers')).toBe('starter:culvers');
    expect(SEED.every((e) => e.id.startsWith('starter:'))).toBe(true);
  });

  it('old-prefix IDs match before migration runs, so nothing is duplicated', async () => {
    await oldInstall({ rename: true });
    const existing = (await db.allSpots()) as StoredSpot[];
    expect(existing.every((s) => !s.seedId || s.seedId.startsWith('tendiedex:'))).toBe(true);
    // the renamed spot is still recognized by its (old-prefix) seed ID; only the deleted one is missing
    expect(missingSeedEntries(existing).map((e) => e.name)).toEqual([(await db.allSpots()).length && SEED[1].name]);
    expect(await db.loadMissingSeedSpots()).toBe(1);
    expect(await db.allSpots()).toHaveLength(49);
  });

  it('rewrites old-prefix IDs and the stored choice, keeps ratings, and is idempotent', async () => {
    await oldInstall({ rename: true });
    await db.migrateSeedIds();
    const spots = (await db.allSpots()) as StoredSpot[];
    expect(spots.every((s) => !s.seedId || s.seedId.startsWith('starter:'))).toBe(true);
    expect(spots.find((s) => s.name === 'Renamed starter spot')?.flavor).toBe(5);
    expect(await db.initChoice()).toBe('starter');
    const before = JSON.stringify(spots);
    await db.migrateSeedIds();
    expect(JSON.stringify(await db.allSpots())).toBe(before);
    expect(await db.loadMissingSeedSpots()).toBe(1);
    expect(await db.loadMissingSeedSpots()).toBe(0);
  });

  it('does not change the backup format', async () => {
    await db.completeWelcome('starter');
    const { unzipSync, strFromU8 } = await import('fflate');
    const { bytes } = await db.exportBackupZip(1);
    const json = strFromU8(unzipSync(bytes)['backup.json']);
    expect(json).not.toContain('seedId');
    expect(json.toLowerCase()).not.toContain('tendiedex');
  });
});
