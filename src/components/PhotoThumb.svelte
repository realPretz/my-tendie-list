<script lang="ts">
  import { app } from '../lib/store.svelte';
  let { name, full = false, onclick }: { name: string; full?: boolean; onclick?: () => void } = $props();
  let src = $state<string | null>(null);
  $effect(() => {
    let cancelled = false;
    app.imageUrl(name).then((u) => { if (!cancelled) src = u; });
    return () => { cancelled = true; };
  });
</script>

{#if full}
  {#if src}<img class="full" {src} alt="Tendie" />{/if}
{:else}
  <button type="button" class="thumb" {onclick} aria-label="Open photo">
    {#if src}<img {src} alt="Tendie" loading="lazy" />{/if}
  </button>
{/if}

<style>
  .thumb { flex: none; width: 120px; height: 120px; border-radius: 12px; overflow: hidden; border: 0; padding: 0; background: var(--surface-variant); }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .full { max-width: 100%; max-height: 100%; object-fit: contain; }
</style>
