<script lang="ts">
  import Icon from './Icon.svelte';
  let { value, onchange, label }: { value: number | null; onchange: (v: number | null) => void; label: string } = $props();
</script>

<div class="stars" role="group" aria-label={label}>
  {#each [1, 2, 3, 4, 5] as i}
    {@const filled = value != null && i <= value}
    <button type="button" class:filled aria-label="{label} {i} star{i > 1 ? 's' : ''}" aria-pressed={value === i}
      onclick={() => onchange(value === i ? null : i)}>
      <Icon name={filled ? 'star' : 'starBorder'} size={30} />
    </button>
  {/each}
</div>

<style>
  .stars { display: flex; }
  button { width: 40px; height: 40px; border: 0; background: none; padding: 0; color: var(--outline); display: grid; place-items: center; border-radius: 50%; }
  button.filled { color: var(--gold); }
  button:active { background: var(--surface-variant); }
</style>
