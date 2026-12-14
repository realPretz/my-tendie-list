<script lang="ts">
  import Icon from './Icon.svelte';
  import SpotLogo from './SpotLogo.svelte';
  import StarRating from './StarRating.svelte';
  import Modal from './Modal.svelte';
  import PhotoThumb from './PhotoThumb.svelte';
  import { app, goBack } from '../lib/store.svelte';
  import { CATEGORIES, STATUSES, type Photo, type Spot, type Status } from '../lib/types';
  import { applyRating, outOfFive, overall } from '../lib/scoring';
  import { ranks } from '../lib/listLogic';
  import { photosFor } from '../lib/db';

  let { id }: { id: number } = $props();

  let draft = $state<Spot | null>(null);
  let missing = $state(false);
  let photos = $state<Photo[]>([]);
  let confirmDelete = $state(false);
  let viewing = $state<Photo | null>(null);
  let confirmPhotoDelete = $state(false);
  let busyPhotos = $state(0);
  let proText = $state('');
  let conText = $state('');
  let logoInput = $state<HTMLInputElement>()!;
  let cameraInput = $state<HTMLInputElement>()!;
  let libraryInput = $state<HTMLInputElement>()!;

  $effect(() => {
    if (draft == null && app.loaded) {
      const s = app.spots.find((x) => x.id === id);
      if (s) draft = { ...s, pros: [...s.pros], cons: [...s.cons] };
      else missing = true;
    }
  });
  $effect(() => {
    void app.imageVersion;
    let cancelled = false;
    photosFor(id).then((p) => { if (!cancelled) photos = p; });
    return () => { cancelled = true; };
  });

  const score = $derived(draft ? overall(draft) : null);
  const rank = $derived(draft ? ranks(app.spots.map((x) => (x.id === draft!.id ? draft! : x))).get(draft.id) ?? null : null);

  function update(change: (s: Spot) => Spot) {
    if (!draft) return;
    draft = change(draft);
    app.save(draft);
  }

  function setStatus(st: Status) {
    update((s) => ({ ...s, status: st, ratedAt: st === 'TRIED' ? (s.ratedAt ?? Date.now()) : s.ratedAt }));
  }

  async function onLogo(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !draft) return;
    try {
      const name = await app.importLogo(file);
      const old = draft.logoFile;
      update((s) => ({ ...s, logoFile: name }));
      if (old) app.deleteLogo(old);
    } catch {
      app.showToast("Couldn't read that image");
    }
  }

  function removeLogo() {
    if (!draft?.logoFile) return;
    const old = draft.logoFile;
    update((s) => ({ ...s, logoFile: null }));
    app.deleteLogo(old);
  }

  async function onPhotos(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])].slice(0, 10);
    input.value = '';
    for (const f of files) {
      busyPhotos++;
      try { await app.addPhoto(id, f); } catch { app.showToast("Couldn't import a photo"); } finally { busyPhotos--; }
    }
  }

  function addItem(kind: 'pros' | 'cons') {
    const t = (kind === 'pros' ? proText : conText).trim();
    if (!t) return;
    update((s) => ({ ...s, [kind]: [...s[kind], t] }));
    if (kind === 'pros') proText = ''; else conText = '';
  }
  function removeItem(kind: 'pros' | 'cons', i: number) {
    update((s) => ({ ...s, [kind]: s[kind].filter((_, j) => j !== i) }));
  }

  async function doDelete() {
    confirmDelete = false;
    if (draft) await app.deleteSpot(draft);
    goBack();
  }

  const ratingRows: { key: 'flavor' | 'texture' | 'visualAppeal' | 'value'; label: string }[] = [
    { key: 'flavor', label: 'Flavor' },
    { key: 'texture', label: 'Texture' },
    { key: 'visualAppeal', label: 'Visual Appeal' },
    { key: 'value', label: 'Value' },
  ];
</script>

<header class="topbar">
  <button class="icon-btn" aria-label="Back" onclick={goBack}><Icon name="back" /></button>
  <h1 class="title">{draft?.name ?? ''}</h1>
  {#if draft}<button class="icon-btn" aria-label="Delete spot" onclick={() => (confirmDelete = true)}><Icon name="delete" /></button>{/if}
</header>

{#if !draft}
  <p class="empty">{missing ? 'This spot no longer exists.' : 'Loading...'}</p>
{:else}
  {@const s = draft}
  <main class="detail">
    <section class="head">
      <SpotLogo spot={s} size={88} onclick={() => logoInput.click()} />
      <div class="head-fields">
        <label class="field"><span>Name</span>
          <input value={s.name} oninput={(e) => update((x) => ({ ...x, name: e.currentTarget.value }))} />
        </label>
        <div class="row-btns">
          <button class="text-btn" onclick={() => logoInput.click()}>Change logo</button>
          {#if s.logoFile}<button class="text-btn" onclick={removeLogo}>{s.logoAsset ? 'Restore default' : 'Remove logo'}</button>{/if}
        </div>
      </div>
      <input bind:this={logoInput} type="file" accept="image/*" hidden onchange={onLogo} />
    </section>

    <div class="segmented" role="radiogroup" aria-label="Status">
      {#each STATUSES as st}
        <button role="radio" aria-checked={s.status === st.id} class:selected={s.status === st.id} onclick={() => setStatus(st.id)}>
          {#if s.status === st.id}<Icon name="check" size={18} />{/if}{st.label}
        </button>
      {/each}
    </div>

    <div class="card secondary overall">
      <div>
        <div class="label">Overall Score</div>
        <div class="big" data-testid="overall">{outOfFive(score)}</div>
      </div>
      {#if rank != null && s.status === 'TRIED'}<span class="rank">#{rank}</span>{/if}
    </div>

    <section>
      {#each ratingRows as r}
        <div class="rating-row">
          <span>{r.label}</span>
          <StarRating label={r.label} value={s[r.key]} onchange={(v) => update((x) => applyRating({ ...x, [r.key]: v }))} />
        </div>
      {/each}
      {#if score != null}
        <button class="text-btn" onclick={() => update((x) => ({ ...x, flavor: null, texture: null, visualAppeal: null, value: null, ratedAt: null, status: 'PLAN_TO_TRY' }))}>
          Clear rating (back to Plan to Try)
        </button>
      {/if}
    </section>

    <label class="field"><span>Price</span>
      <input value={s.price} placeholder="$9.99" inputmode="decimal" oninput={(e) => update((x) => ({ ...x, price: e.currentTarget.value }))} />
    </label>

    <section>
      <h3>Category</h3>
      <div class="chips flush">
        {#each CATEGORIES as c}
          <button class="chip" class:selected={s.category === c.id} onclick={() => update((x) => ({ ...x, category: c.id }))}>{c.label}</button>
        {/each}
      </div>
    </section>

    {#each [{ k: 'pros' as const, title: 'Pros', color: 'var(--pro)' }, { k: 'cons' as const, title: 'Cons', color: 'var(--con)' }] as list}
      <section class="items">
        <h3 style="color:{list.color}">{list.title}</h3>
        {#each s[list.k] as item, i}
          <div class="item"><span class="bullet" style="background:{list.color}"></span><span class="item-text">{item}</span>
            <button class="icon-btn small" aria-label="Remove" onclick={() => removeItem(list.k, i)}><Icon name="close" size={18} /></button>
          </div>
        {/each}
        <form class="add-item" onsubmit={(e) => { e.preventDefault(); addItem(list.k); }}>
          {#if list.k === 'pros'}
            <input class="outlined" placeholder="Add to pros" bind:value={proText} enterkeyhint="done" />
            <button class="icon-btn" aria-label="Add pro" disabled={!proText.trim()}><Icon name="add" /></button>
          {:else}
            <input class="outlined" placeholder="Add to cons" bind:value={conText} enterkeyhint="done" />
            <button class="icon-btn" aria-label="Add con" disabled={!conText.trim()}><Icon name="add" /></button>
          {/if}
        </form>
      </section>
    {/each}

    <section>
      <h2 class="photos-title">Tendie Photos</h2>
      <div class="row-btns">
        <button class="outlined-btn" onclick={() => cameraInput.click()}><Icon name="camera" size={18} />Take Photo</button>
        <button class="outlined-btn" onclick={() => libraryInput.click()}><Icon name="image" size={18} />From Library</button>
      </div>
      <input bind:this={cameraInput} type="file" accept="image/*" capture="environment" hidden onchange={onPhotos} />
      <input bind:this={libraryInput} type="file" accept="image/*" multiple hidden onchange={onPhotos} />
      {#if photos.length === 0 && busyPhotos === 0}
        <p class="hint">No photos yet.</p>
      {:else}
        <div class="strip">
          {#each photos as p (p.id)}
            <PhotoThumb name={p.fileName} onclick={() => (viewing = p)} />
          {/each}
          {#if busyPhotos > 0}<div class="thumb-busy">Saving…</div>{/if}
        </div>
      {/if}
    </section>
  </main>
{/if}

{#if confirmDelete}
  <Modal title="Delete this spot?" onclose={() => (confirmDelete = false)}>
    This removes {draft?.name ?? 'this spot'}, its ratings, logo and photos. This can't be undone.
    {#snippet actions()}
      <button class="text-btn" onclick={() => (confirmDelete = false)}>Cancel</button>
      <button class="text-btn danger" onclick={doDelete}>Delete</button>
    {/snippet}
  </Modal>
{/if}

{#if viewing}
  <div class="viewer" role="dialog" aria-modal="true" aria-label="Photo">
    <PhotoThumb name={viewing.fileName} full />
    <div class="viewer-bar">
      <button class="icon-btn light" aria-label="Close" onclick={() => (viewing = null)}><Icon name="close" /></button>
      <button class="icon-btn light" aria-label="Delete photo" onclick={() => (confirmPhotoDelete = true)}><Icon name="delete" /></button>
    </div>
  </div>
  {#if confirmPhotoDelete}
    <Modal title="Delete this photo?" onclose={() => (confirmPhotoDelete = false)}>
      {#snippet actions()}
        <button class="text-btn" onclick={() => (confirmPhotoDelete = false)}>Cancel</button>
        <button class="text-btn danger" onclick={async () => { const p = viewing!; confirmPhotoDelete = false; viewing = null; await app.deletePhoto(p); }}>Delete</button>
      {/snippet}
    </Modal>
  {/if}
{/if}

<style>
  .detail { padding: 16px 16px calc(40px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 14px; max-width: 720px; margin: 0 auto; }
  .title { flex: 1; }
  .head { display: flex; align-items: center; gap: 12px; }
  .head-fields { flex: 1; min-width: 0; }
  .row-btns { display: flex; flex-wrap: wrap; gap: 8px; }
  .segmented { display: flex; border: 1px solid var(--outline); border-radius: 20px; overflow: hidden; }
  .segmented button { flex: 1; height: 40px; border: 0; background: none; color: var(--on-surface); font-weight: 500; font-size: .875rem; display: flex; align-items: center; justify-content: center; gap: 6px; }
  .segmented button + button { border-left: 1px solid var(--outline); }
  .segmented button.selected { background: var(--secondary-container); color: var(--on-secondary-container); }
  .overall { display: flex; align-items: center; justify-content: space-between; padding: 16px; }
  .label { font-size: .875rem; font-weight: 500; }
  .big { font-size: 1.75rem; font-weight: 700; }
  .rating-row { display: flex; align-items: center; justify-content: space-between; min-height: 44px; }
  h3 { margin: 0 0 6px; font-size: .875rem; font-weight: 700; }
  .photos-title { margin: 0 0 8px; font-size: 1rem; font-weight: 700; }
  .items { display: flex; flex-direction: column; gap: 4px; }
  .item { display: flex; align-items: center; gap: 8px; }
  .bullet { width: 6px; height: 6px; border-radius: 3px; flex: none; }
  .item-text { flex: 1; overflow-wrap: anywhere; }
  .add-item { display: flex; align-items: center; gap: 4px; }
  .add-item input { flex: 1; }
  .hint { font-size: .8rem; color: var(--on-surface-variant); }
  .strip { display: flex; gap: 8px; overflow-x: auto; padding: 8px 0; -webkit-overflow-scrolling: touch; }
  .thumb-busy { flex: none; width: 120px; height: 120px; border-radius: 12px; background: var(--surface-variant); display: grid; place-items: center; font-size: .8rem; color: var(--on-surface-variant); }
  .viewer { position: fixed; inset: 0; background: #000; z-index: 40; display: grid; place-items: center; }
  .viewer-bar { position: absolute; top: 0; left: 0; right: 0; display: flex; justify-content: space-between; padding: calc(8px + env(safe-area-inset-top)) calc(8px + env(safe-area-inset-right)) 8px calc(8px + env(safe-area-inset-left)); }
  .empty { text-align: center; padding: 48px; color: var(--on-surface-variant); }
</style>
