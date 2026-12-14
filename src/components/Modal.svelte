<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, onclose, children, actions }: { title: string; onclose: () => void; children?: Snippet; actions: Snippet } = $props();
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="scrim" onclick={onclose}>
  <div class="dialog" role="dialog" aria-modal="true" aria-label={title} tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <h2>{title}</h2>
    {#if children}<div class="content">{@render children()}</div>{/if}
    <div class="actions">{@render actions()}</div>
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; background: rgba(0,0,0,.4); display: grid; place-items: center; z-index: 50; padding: 24px; }
  .dialog { background: var(--surface-container-high); color: var(--on-surface); border-radius: 28px; padding: 24px; width: min(100%, 400px); max-height: 85vh; overflow: auto; }
  h2 { margin: 0 0 16px; font-size: 1.4rem; font-weight: 500; }
  .content { color: var(--on-surface-variant); }
  .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
</style>
