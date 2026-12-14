<script lang="ts">
  import Icon from './Icon.svelte';
  import SpotLogo from './SpotLogo.svelte';
  import Modal from './Modal.svelte';
  import { app, navigate } from '../lib/store.svelte';
  import { CATEGORIES, categoryColor, categoryLabel, statusLabel, type Category } from '../lib/types';
  import { SORTS, TABS, stats as statsOf, visible as visibleOf } from '../lib/listLogic';
  import { overall, scoreNumber } from '../lib/scoring';

  const stats = $derived(statsOf(app.spots));
  const items = $derived(visibleOf([...app.spots], app.tab, app.query, app.category, app.sort));
  const sortLabel = $derived(SORTS.find((s) => s.id === app.sort)!.label);
  let sortMenu = $state(false);
  let showAdd = $state(false);
  let newName = $state('');
  let newCat = $state<Category>('FAST_FOOD');

  function count(t: string) {
    return t === 'TRIED' ? stats.tried : t === 'PLAN_TO_TRY' ? stats.planToTry : app.spots.length;
  }
  async function add() {
    if (!newName.trim()) return;
    const id = await app.addSpot(newName, newCat);
    showAdd = false;
    newName = '';
    navigate('#/spot/' + id);
  }
</script>

<header class="topbar primary">
  <h1>My Tendie List</h1>
  <div class="menu-wrap">
    <button class="icon-btn" aria-label="Sort" onclick={() => (sortMenu = !sortMenu)}><Icon name="sort" /></button>
    {#if sortMenu}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="menu-scrim" onclick={() => (sortMenu = false)}></div>
      <div class="menu" role="menu">
        {#each SORTS as opt}
          <button role="menuitem" onclick={() => { app.sort = opt.id; sortMenu = false; }}>
            <span class="check">{#if opt.id === app.sort}<Icon name="check" />{/if}</span>{opt.label}
          </button>
        {/each}
      </div>
    {/if}
  </div>
  <button class="icon-btn" aria-label="Settings" onclick={() => navigate('#/settings')}><Icon name="settings" /></button>
</header>

<main class="list-main">
  <div class="stats card secondary">
    <div><b>{stats.tried}</b><small>Tried</small></div>
    <div><b>{stats.planToTry}</b><small>Plan to Try</small></div>
    <div><b>{stats.average == null ? '-' : scoreNumber(stats.average)}</b><small>Avg Score</small></div>
  </div>

  <label class="search">
    <Icon name="search" />
    <input type="search" placeholder="Search restaurants & brands" bind:value={app.query} autocomplete="off" />
    {#if app.query}<button class="icon-btn small" aria-label="Clear" onclick={() => (app.query = '')}><Icon name="close" size={20} /></button>{/if}
  </label>

  <div class="chips">
    <button class="chip" class:selected={app.category == null} onclick={() => (app.category = null)}>All</button>
    {#each CATEGORIES as c}
      <button class="chip" class:selected={app.category === c.id} onclick={() => (app.category = app.category === c.id ? null : c.id)}>
        <span class="dot" style="background:{c.color}"></span>{c.label}
      </button>
    {/each}
  </div>

  <div class="tabs" role="tablist">
    {#each TABS as t}
      <button role="tab" aria-selected={app.tab === t.id} class:active={app.tab === t.id} onclick={() => (app.tab = t.id)}>
        {t.label} ({count(t.id)})
      </button>
    {/each}
  </div>
  <p class="sorted">Sorted by {sortLabel}</p>

  {#if items.length === 0}
    {#if !app.loaded}
      <p class="empty">Loading...</p>
    {:else if app.spots.length === 0}
      <div class="empty-state" data-testid="empty-list">
        <img src={import.meta.env.BASE_URL + 'icons/icon-192.png'} alt="" width="88" height="88" />
        <h2>Your list is empty</h2>
        <p>Add the restaurants, fast-food spots and frozen brands you try, rate their tenders, and snap a photo. You can also load the TendieDex spots from Settings.</p>
        <button class="filled-btn inline" onclick={() => (showAdd = true)}><Icon name="add" size={20} />Add your first spot</button>
      </div>
    {:else if app.query.trim() || app.category}
      <div class="empty-state small">
        <h2>No spots match</h2>
        <p>Try a different search or category.</p>
        <button class="outlined-btn" onclick={() => { app.query = ''; app.category = null; }}>Clear filters</button>
      </div>
    {:else if app.tab === 'TRIED'}
      <div class="empty-state small" data-testid="empty-tried">
        <h2>Nothing rated yet</h2>
        <p>Open a spot from Plan to Try and give it some stars. Your rated spots will be ranked here.</p>
        <button class="outlined-btn" onclick={() => (app.tab = 'PLAN_TO_TRY')}>Go to Plan to Try</button>
      </div>
    {:else}
      <div class="empty-state small">
        <h2>Nothing here yet</h2>
        <p>Every spot on your list has been tried. Add a new one to plan your next tendie run.</p>
        <button class="outlined-btn" onclick={() => (showAdd = true)}><Icon name="add" size={20} />Add spot</button>
      </div>
    {/if}
  {:else}
    <ul class="rows">
      {#each items as item (item.spot.id)}
        {@const s = item.spot}
        {@const score = overall(s)}
        <li>
          <button class="row" onclick={() => navigate('#/spot/' + s.id)} data-testid="spot-row">
            <SpotLogo spot={s} size={48} />
            <div class="row-text">
              <div class="row-title">
                {#if item.rank != null}<span class="rank">#{item.rank}</span>{/if}
                <span class="name">{s.name}</span>
              </div>
              <div class="row-sub">
                <span class="dot" style="background:{categoryColor(s.category)}"></span>
                {[categoryLabel(s.category), s.price.trim() || null, item.rank == null ? statusLabel(s.status) : null].filter(Boolean).join(' · ')}
              </div>
            </div>
            {#if score != null}
              <span class="score"><Icon name="star" size={18} />{scoreNumber(score)}</span>
            {:else}
              <span class="unrated">Unrated</span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</main>

<button class="fab" onclick={() => (showAdd = true)}><Icon name="add" />Add spot</button>

{#if showAdd}
  <Modal title="Add a spot" onclose={() => (showAdd = false)}>
    <form id="add-form" onsubmit={(e) => { e.preventDefault(); add(); }}>
      <label class="field"><span>Restaurant or brand</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input bind:value={newName} autofocus enterkeyhint="done" />
      </label>
      <div class="chips flush">
        {#each CATEGORIES as c}
          <button type="button" class="chip" class:selected={newCat === c.id} onclick={() => (newCat = c.id)}>{c.label}</button>
        {/each}
      </div>
    </form>
    {#snippet actions()}
      <button class="text-btn" onclick={() => (showAdd = false)}>Cancel</button>
      <button class="text-btn" form="add-form" type="submit" disabled={!newName.trim()}>Add</button>
    {/snippet}
  </Modal>
{/if}

<style>
  .list-main { padding-bottom: calc(96px + env(safe-area-inset-bottom)); }
  .stats { display: flex; justify-content: space-evenly; margin: 8px 12px; padding: 10px 0; text-align: center; }
  .stats b { display: block; font-size: 1.375rem; }
  .stats small { font-size: .7rem; letter-spacing: .03em; }
  .search { display: flex; align-items: center; gap: 8px; margin: 4px 12px; padding: 0 8px 0 12px; height: 52px; border: 1px solid var(--outline); border-radius: 6px; color: var(--on-surface-variant); }
  .search:focus-within { border: 2px solid var(--primary); padding-left: 11px; }
  .search input { flex: 1; border: 0; outline: 0; background: none; color: var(--on-surface); font-size: 16px; min-width: 0; }
  .search input::-webkit-search-cancel-button { display: none; }
  .tabs { display: flex; border-bottom: 1px solid var(--outline-variant); margin-top: 6px; }
  .tabs button { flex: 1; border: 0; background: none; padding: 14px 4px 12px; color: var(--on-surface-variant); font-weight: 500; font-size: .875rem; border-bottom: 3px solid transparent; white-space: nowrap; }
  .tabs button.active { color: var(--primary); border-bottom-color: var(--primary); }
  .sorted { font-size: .7rem; color: var(--on-surface-variant); margin: 4px 16px; }
  .empty-state { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: 40px 32px; color: var(--on-surface-variant); }
  .empty-state img { border-radius: 20px; opacity: .9; margin-bottom: 4px; }
  .empty-state h2 { margin: 0; font-size: 1.25rem; color: var(--on-surface); }
  .empty-state p { margin: 0; line-height: 1.5; max-width: 320px; }
  .empty-state button { margin-top: 8px; }
  .filled-btn.inline { width: auto; padding: 0 22px; display: inline-flex; align-items: center; gap: 8px; }
  .empty { text-align: center; padding: 48px 32px; color: var(--on-surface-variant); }
  .rows { list-style: none; margin: 0; padding: 0; }
  .rows li + li .row { border-top: 1px solid var(--outline-variant); }
  .row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border: 0; background: none; text-align: left; color: inherit; font: inherit; }
  .row:active { background: var(--surface-variant); }
  .row-text { flex: 1; min-width: 0; }
  .row-title { display: flex; align-items: center; gap: 6px; }
  .name { font-size: 1rem; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row-sub { font-size: .8rem; color: var(--on-surface-variant); display: flex; align-items: center; gap: 4px; }
  .score { display: flex; align-items: center; font-weight: 700; font-size: 1rem; }
  .score :global(svg) { color: var(--gold); }
  .unrated { font-size: .75rem; color: var(--outline); font-weight: 500; }
  .fab { position: fixed; right: calc(16px + env(safe-area-inset-right)); bottom: calc(16px + env(safe-area-inset-bottom)); display: flex; align-items: center; gap: 10px; height: 56px; padding: 0 20px 0 16px; border: 0; border-radius: 16px; background: var(--primary-container); color: var(--on-primary-container); font-weight: 500; font-size: .95rem; box-shadow: 0 3px 8px rgba(0,0,0,.25); z-index: 10; }
  .menu-wrap { position: relative; }
  .menu-scrim { position: fixed; inset: 0; z-index: 20; }
  .menu { position: absolute; right: 0; top: 44px; z-index: 21; background: var(--surface-container-high); color: var(--on-surface); border-radius: 4px; box-shadow: 0 4px 16px rgba(0,0,0,.25); padding: 8px 0; min-width: 200px; }
  .menu button { display: flex; align-items: center; gap: 12px; width: 100%; border: 0; background: none; padding: 12px 16px; text-align: left; font-size: 1rem; color: inherit; }
  .menu button:active { background: var(--surface-variant); }
  .check { width: 24px; height: 24px; display: inline-grid; }
  form { display: grid; gap: 12px; }
</style>
