import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildZip, decodeBackup, encodeBackup, FORMAT, isSafeEntry, planImport, readZip } from '../src/lib/backupCodec';
import * as db from '../src/lib/db';

// Sets up a list the way the previous version did on first run (auto-seeded).
async function initLegacy() {
  await db.completeWelcome('tendiedex');
}
import { blankSpot, type Photo, type Spot } from '../src/lib/types';
import { zipSync, strToU8 } from 'fflate';

const sample = (): { spots: Spot[]; photos: Photo[] } => ({
  spots: [
    { ...blankSpot('Raising Canes', 'FAST_FOOD', 1700000000000), id: 3, status: 'TRIED', flavor: 5, texture: 4, visualAppeal: null, value: 3,
      price: '$9.99', pros: ['Sauce', 'Juicy, hot'], cons: ['Line'], logoAsset: 'raising-canes-32.png', logoFile: 'logo_ab12cd34-ef5.png', seeded: true, ratedAt: 1700000005000 },
    { ...blankSpot('Tyson Nuggets', 'FROZEN', 1700000000001), id: 1 },
  ],
  photos: [
    { id: 9, spotId: 3, fileName: 'photo_22222222-aaa.jpg', createdAt: 20 },
    { id: 8, spotId: 3, fileName: 'photo_11111111-bbb.jpg', createdAt: 10 },
  ],
});

describe('backup codec', () => {
  it('writes the Android backup.json layout', () => {
    const { spots, photos } = sample();
    const json = JSON.parse(encodeBackup(spots, photos, 123));
    expect(json.format).toBe(FORMAT);
    expect(json.version).toBe(1);
    expect(json.exportedAt).toBe(123);
    expect(json.spots.map((s: any) => s.id)).toEqual([1, 3]);
    const canes = json.spots[1];
    expect(Object.keys(canes)).toEqual(['id', 'name', 'category', 'status', 'flavor', 'texture', 'visualAppeal', 'value', 'price', 'pros', 'cons', 'logoAsset', 'logo', 'seeded', 'createdAt', 'ratedAt', 'photos']);
    expect(canes.logo).toBe('logos/logo_ab12cd34-ef5.png');
    expect(canes.photos).toEqual([{ path: 'photos/photo_11111111-bbb.jpg', createdAt: 10 }, { path: 'photos/photo_22222222-aaa.jpg', createdAt: 20 }]);
    expect(json.spots[0].logo).toBeNull();
    expect(json.spots[0].visualAppeal).toBeNull();
  });

  it('round-trips through a zip', () => {
    const { spots, photos } = sample();
    const img = new Uint8Array([1, 2, 3]);
    const zip = buildZip(encodeBackup(spots, photos, 5), [
      { path: 'logos/logo_ab12cd34-ef5.png', data: img },
      { path: 'photos/photo_11111111-bbb.jpg', data: img },
      { path: 'photos/photo_22222222-aaa.jpg', data: img },
    ]);
    const { file, images } = readZip(zip);
    const plan = planImport(file, images);
    expect(plan.spots.sort((a, b) => a.id - b.id)).toEqual([...spots].sort((a, b) => a.id - b.id));
    expect(plan.photos.map((p) => p.fileName).sort()).toEqual(photos.map((p) => p.fileName).sort());
  });

  it('accepts Android-style input: missing keys, labels, out-of-range stars, missing files', () => {
    const text = JSON.stringify({ format: FORMAT, exportedAt: 1, extra: true, spots: [
      { id: 7, name: 'X', category: 'Sit-Down', status: 'tried', flavor: 9, value: 0, createdAt: 2, logo: 'logos/logo_missing.png', photos: [{ path: 'photos/p.jpg', createdAt: 3 }] },
    ] });
    const zip = zipSync({ 'backup.json': strToU8(text), '../evil.txt': strToU8('no'), 'photos/../x': strToU8('no') });
    const { file, images } = readZip(zip);
    expect(images.size).toBe(0);
    const plan = planImport(file, images);
    expect(plan.spots[0]).toMatchObject({ id: 7, category: 'SIT_DOWN', status: 'TRIED', flavor: 5, value: 1, texture: null, logoFile: null, price: '', pros: [] });
    expect(plan.photos).toEqual([]);
  });

  it('rejects files that are not backups', () => {
    expect(() => decodeBackup('{"format":"other","spots":[]}')).toThrow('Not a My Tendie List backup');
    expect(() => readZip(zipSync({ 'a.txt': strToU8('x') }))).toThrow('backup.json not found');
    expect(isSafeEntry('photos/a.jpg')).toBe(true);
    expect(isSafeEntry('photos/..')).toBe(false);
    expect(isSafeEntry('other/a.jpg')).toBe(false);
  });
});

describe('IndexedDB backup round-trip', () => {
  beforeEach(async () => {
    await db.wipeAll();
  });

  it('seeds the 49 TendieDex spots once, all unrated', async () => {
    await initLegacy();
    await initLegacy();
    const spots = await db.allSpots();
    expect(spots).toHaveLength(49);
    expect(spots.every((s) => s.status === 'PLAN_TO_TRY' && s.flavor == null && s.seeded)).toBe(true);
    const by = (c: string) => spots.filter((s) => s.category === c).length;
    expect([by('FROZEN'), by('FAST_FOOD'), by('SIT_DOWN')]).toEqual([12, 16, 21]);
  });

  it('exports and re-imports spots, logos and photos', async () => {
    await initLegacy();
    const [first] = await db.allSpots();
    await db.putImage({ name: 'logo_aaaaaaaa-bbb.png', kind: 'logo', blob: new Blob([new Uint8Array([9, 9])], { type: 'image/png' }) });
    await db.saveSpot({ ...first, flavor: 5, texture: 3, status: 'TRIED', ratedAt: 77, logoFile: 'logo_aaaaaaaa-bbb.png', pros: ['crispy'] });
    await db.addPhoto({ spotId: first.id, fileName: 'photo_cccccccc-ddd.jpg', createdAt: 5 }, new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/jpeg' }));
    const before = await db.allSpots();

    const { bytes, count } = await db.exportBackupZip(1);
    expect(count).toBe(49);
    await db.wipeAll();
    expect(await db.allSpots()).toHaveLength(0);

    expect(await db.importBackupZip(bytes)).toBe(49);
    expect((await db.allSpots()).sort((a, b) => a.id - b.id)).toEqual(before.sort((a, b) => a.id - b.id));
    const photos = await db.photosFor(first.id);
    expect(photos.map((p) => p.fileName)).toEqual(['photo_cccccccc-ddd.jpg']);
    const img = await db.getImage('photo_cccccccc-ddd.jpg');
    expect(new Uint8Array(await img!.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
    const logo = await db.getImage('logo_aaaaaaaa-bbb.png');
    expect(new Uint8Array(await logo!.blob.arrayBuffer())).toEqual(new Uint8Array([9, 9]));
    // import marks the app as seeded so starter spots are not re-added
    await initLegacy();
    expect(await db.allSpots()).toHaveLength(49);
  });
});
