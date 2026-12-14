import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as db from '../src/lib/db';
import { buildZip, encodeBackup, planImport, readZip } from '../src/lib/backupCodec';
import { blankSpot, type Spot } from '../src/lib/types';

/**
 * Cross-app check, run by scripts/android-compat.sh (skipped in normal test runs):
 *  - COMPAT_WRITE=<path>: write a backup zip the way the web app does, for the Android unit test to read.
 *  - COMPAT_READ=<path>: read a zip written by the Android app's BackupCodec + ZipOutputStream.
 */
const writePath = process.env.COMPAT_WRITE;
const readPath = process.env.COMPAT_READ;

describe.skipIf(!writePath)('write web backup for Android', () => {
  it('writes', () => {
    const spots: Spot[] = [
      { ...blankSpot("Raising Cane's", 'FAST_FOOD', 1000), id: 7, status: 'TRIED', flavor: 5, texture: 4, visualAppeal: null, value: 3,
        price: '$9.99', pros: ['Juicy', 'Sauce, "Cane\'s"'], cons: ['Long line'], logoAsset: 'raising-canes-32.png', logoFile: 'logo_0123abcd-ef0.png', seeded: true, ratedAt: 2000 },
      { ...blankSpot('Homemade', 'SIT_DOWN', 3000), id: 9 },
    ];
    const photos = [{ id: 1, spotId: 7, fileName: 'photo_aaaa1111-222.jpg', createdAt: 5 }];
    const zip = buildZip(encodeBackup(spots, photos, 42), [
      { path: 'logos/logo_0123abcd-ef0.png', data: new Uint8Array([137, 80, 78, 71]) },
      { path: 'photos/photo_aaaa1111-222.jpg', data: new Uint8Array([255, 216, 255, 224]) },
    ]);
    writeFileSync(writePath!, zip);
  });
});

describe.skipIf(!readPath || !existsSync(readPath ?? ''))('read Android backup', () => {
  it('imports into IndexedDB', async () => {
    const bytes = new Uint8Array(readFileSync(readPath!));
    const { file, images } = readZip(bytes);
    const plan = planImport(file, images);
    expect(plan.spots).toHaveLength(2);
    const canes = plan.spots.find((s) => s.id === 7)!;
    expect(canes).toMatchObject({ name: "Raising Cane's", category: 'FAST_FOOD', status: 'TRIED', flavor: 5, texture: 4, visualAppeal: null, value: 3,
      price: '$9.99', pros: ['Juicy', "Cane's sauce"], cons: ['Long line'], logoAsset: 'raising-canes-32.png', logoFile: 'logo_abc.png', seeded: true, createdAt: 1000, ratedAt: 2000 });
    expect(plan.photos.map((p) => p.fileName)).toEqual(['photo_1.jpg', 'photo_2.jpg']);
    await db.wipeAll();
    expect(await db.importBackupZip(bytes)).toBe(2);
    const img = await db.getImage('photo_2.jpg');
    expect(new Uint8Array(await img!.blob.arrayBuffer())).toEqual(new Uint8Array([2, 2, 2]));
    expect(img!.blob.type).toBe('image/jpeg');
  });
});
