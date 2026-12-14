<script lang="ts">
  import { app } from '../lib/store.svelte';
  import { SEED_COUNT } from '../lib/seed';
</script>

<div class="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title" data-testid="welcome">
  <div class="panel">
    <img class="art" src={import.meta.env.BASE_URL + 'icons/icon-192.png'} alt="" width="96" height="96" />
    <h1 id="welcome-title">Welcome to My Tendie List</h1>
    <p class="lead">
      Keep your own ranked list of chicken tenders, like MyAnimeList but for tendies. Rate each spot on
      <b>Flavor</b>, <b>Texture</b>, <b>Visual Appeal</b> and <b>Value</b>, add photos, and see your favorites at the top.
    </p>
    <p class="sub">Would you like to start with the {SEED_COUNT} spots and restaurant logos from TendieDex?</p>

    <button class="choice primary" disabled={app.welcomeBusy} onclick={() => app.chooseWelcome('tendiedex')} data-testid="welcome-seed">
      <b>Load {SEED_COUNT} TendieDex spots</b>
      <small>Frozen, fast food and sit-down spots with their logos, all unrated in Plan to Try.</small>
    </button>
    <button class="choice" disabled={app.welcomeBusy} onclick={() => app.chooseWelcome('empty')} data-testid="welcome-empty">
      <b>Start with an empty list</b>
      <small>Add only the places you want. You can load the TendieDex spots later from Settings.</small>
    </button>

    <p class="foot">Everything stays on this device. You can change your mind later in Settings.</p>
  </div>
</div>

<style>
  .welcome {
    position: fixed; inset: 0; z-index: 45; overflow-y: auto; background: var(--background); color: var(--on-surface);
    display: flex; justify-content: center; align-items: safe center;
    padding: calc(24px + env(safe-area-inset-top)) calc(20px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(20px + env(safe-area-inset-left));
  }
  .panel { width: min(100%, 440px); display: flex; flex-direction: column; align-items: stretch; gap: 12px; text-align: center; }
  .art { align-self: center; border-radius: 22px; box-shadow: 0 4px 14px rgba(0,0,0,.18); }
  h1 { margin: 8px 0 0; font-size: 1.6rem; }
  .lead { margin: 0; line-height: 1.5; color: var(--on-surface-variant); }
  .sub { margin: 8px 0 0; font-weight: 500; }
  .choice {
    display: flex; flex-direction: column; gap: 4px; text-align: left; padding: 14px 18px; border-radius: 16px;
    border: 1px solid var(--outline); background: var(--surface-container); color: var(--on-surface);
  }
  .choice b { font-size: 1.05rem; }
  .choice small { font-size: .82rem; line-height: 1.4; opacity: .85; }
  .choice.primary { background: var(--primary); color: var(--on-primary); border-color: transparent; box-shadow: 0 2px 8px rgba(0,0,0,.2); }
  .choice:active { filter: brightness(.95); }
  .foot { margin: 6px 0 0; font-size: .78rem; color: var(--on-surface-variant); }
</style>
