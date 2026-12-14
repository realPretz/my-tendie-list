<script lang="ts">
  import Icon from './Icon.svelte';
  import Modal from './Modal.svelte';
  import { app, goBack } from '../lib/store.svelte';
  import { buildCsv } from '../lib/csv';
  import { SEED_COUNT } from '../lib/seed';

  let busy = $state(false);
  let pending = $state<File | null>(null);
  let importInput = $state<HTMLInputElement>()!;
  const version = __APP_VERSION__;

  function today() {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /** On phones, hand the file to the share sheet (Save to Files, Drive, AirDrop); elsewhere download it. */
  async function deliver(blob: Blob, filename: string) {
    const file = new File([blob], filename, { type: blob.type });
    const touch = matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: filename });
        return true;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return false;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return true;
  }

  async function run(task: () => Promise<string | null>) {
    busy = true;
    try {
      const msg = await task();
      if (msg) app.showToast(msg);
    } catch (e) {
      app.showToast('Failed: ' + ((e as Error).message || String(e)));
    } finally {
      busy = false;
    }
  }

  const loadSeed = () => run(async () => {
    const n = await app.loadSeedSpots();
    if (n === 0) return 'All ' + SEED_COUNT + ' TendieDex spots are already on your list';
    return 'Added ' + n + ' TendieDex spot' + (n === 1 ? '' : 's');
  });

  const exportZip = () => run(async () => {
    const { bytes, count } = await app.exportBackup();
    const ok = await deliver(new Blob([bytes as BlobPart], { type: 'application/zip' }), 'my-tendie-list-backup-' + today() + '.zip');
    return ok ? 'Backed up ' + count + ' spots' : null;
  });

  const exportCsv = () => run(async () => {
    const csv = '\uFEFF' + buildCsv(app.spots);
    const ok = await deliver(new Blob([csv], { type: 'text/csv' }), 'my-tendie-list-' + today() + '.csv');
    return ok ? 'Exported ' + app.spots.length + ' spots to CSV' : null;
  });

  function onPick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    pending = input.files?.[0] ?? null;
    input.value = '';
  }

  function doImport() {
    const f = pending!;
    pending = null;
    run(async () => 'Restored ' + (await app.importBackup(new Uint8Array(await f.arrayBuffer()))) + ' spots');
  }
</script>

<header class="topbar">
  <button class="icon-btn" aria-label="Back" onclick={goBack}><Icon name="back" /></button>
  <h1 class="title">Settings &amp; Backup</h1>
</header>

<main class="settings">
  <h2>Backup</h2>
  <p>Your list lives only on this device. A backup is one .zip holding backup.json plus your own logos and tendie photos.
    Save it somewhere safe (Files, iCloud Drive, Google Drive) and import it on another device. The same file works in the Android app.</p>
  <button class="filled-btn" disabled={busy} onclick={exportZip}>Export backup (.zip)</button>
  <button class="outlined-btn wide" disabled={busy} onclick={() => importInput.click()}>Import backup (.zip)</button>
  <input bind:this={importInput} type="file" accept=".zip,application/zip,application/x-zip-compressed" hidden onchange={onPick} />
  <hr />
  <h2>TendieDex spots</h2>
  <p>Add any of the {SEED_COUNT} TendieDex starter spots (with their logos) that aren't on your list yet.
    Spots already on your list, including their ratings and photos, are left exactly as they are.</p>
  <button class="outlined-btn wide" disabled={busy} onclick={loadSeed}>Load TendieDex spots</button>
  <hr />
  <h2>Spreadsheet</h2>
  <p>Export every spot with its scores, price, pros and cons as a CSV that opens in Excel.</p>
  <button class="outlined-btn wide" disabled={busy} onclick={exportCsv}>Export CSV</button>
  <hr />
  <h2>Storage</h2>
  <p>
    {#if app.persisted === true}This browser has agreed to keep your data unless you delete it.
    {:else if app.persisted === false}This browser may clear site data when space runs low or if the app goes unused for a long time. Export a backup now and then.
    {:else}Export a backup now and then so nothing is lost if the browser clears its data.{/if}
  </p>
  <div class="card about">
    <h2>About</h2>
    <p>My Tendie List {version} (web)</p>
    <p class="small">Starter spots and logos come from <a href="https://github.com/PhoenixSheppy/TendieDex" target="_blank" rel="noopener">TendieDex by PhoenixSheppy</a>.
      They start unrated in Plan to Try so every score is your own.</p>
  </div>
</main>

{#if pending}
  <Modal title="Replace everything?" onclose={() => (pending = null)}>
    Importing replaces all spots, ratings, logos and photos on this device with the ones in the backup.
    {#snippet actions()}
      <button class="text-btn" onclick={() => (pending = null)}>Cancel</button>
      <button class="text-btn" onclick={doImport}>Import</button>
    {/snippet}
  </Modal>
{/if}

<style>
  .settings { padding: 16px 16px calc(32px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 12px; max-width: 720px; margin: 0 auto; }
  .title { flex: 1; }
  h2 { margin: 0; font-size: 1rem; font-weight: 700; }
  p { margin: 0; line-height: 1.45; }
  hr { border: 0; border-top: 1px solid var(--outline-variant); width: 100%; margin: 4px 0; }
  .about { padding: 16px; display: flex; flex-direction: column; gap: 4px; background: var(--surface-container-high); }
  .small { font-size: .8rem; color: var(--on-surface-variant); }
  a { color: var(--primary); }
</style>
