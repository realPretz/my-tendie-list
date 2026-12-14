<script lang="ts">
  import type { Spot } from '../lib/types';
  import { categoryColor } from '../lib/types';
  import { app } from '../lib/store.svelte';

  let { spot, size = 48, onclick }: { spot: Spot; size?: number; onclick?: () => void } = $props();
  let src = $state<string | null>(null);
  let failed = $state(false);

  $effect(() => {
    const file = spot.logoFile, asset = spot.logoAsset;
    failed = false;
    if (file) {
      let cancelled = false;
      app.imageUrl(file).then((u) => { if (!cancelled) { src = u; failed = !u; } });
      return () => { cancelled = true; };
    }
    src = null;
    if (asset) {
      let cancelled = false;
      app.seedLogoUrl(asset).then((u) => { if (!cancelled) src = u; });
      return () => { cancelled = true; };
    }
  });
  const letter = $derived(spot.name.trim().charAt(0).toUpperCase() || '?');
</script>

{#snippet body()}
  {#if src && !failed}
    <img {src} alt="" style="padding:{size / 10}px" onerror={() => (failed = true)} />
  {:else}
    <span class="letter" style="background:{categoryColor(spot.category)};font-size:{size * 0.45}px">{letter}</span>
  {/if}
{/snippet}

{#if onclick}
  <button type="button" class="logo" style="width:{size}px;height:{size}px;border-radius:{size / 5}px" {onclick} aria-label="Change logo">{@render body()}</button>
{:else}
  <div class="logo" style="width:{size}px;height:{size}px;border-radius:{size / 5}px">{@render body()}</div>
{/if}

<style>
  .logo { flex: none; background: #fff; overflow: hidden; display: grid; place-items: center; border: 0; padding: 0; box-shadow: 0 0 0 1px var(--outline-variant); }
  img { width: 100%; height: 100%; object-fit: contain; box-sizing: border-box; }
  .letter { width: 100%; height: 100%; display: grid; place-items: center; color: #fff; font-weight: 700; }
</style>
