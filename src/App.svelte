<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from './lib/store.svelte';
  import ListScreen from './components/ListScreen.svelte';
  import DetailScreen from './components/DetailScreen.svelte';
  import SettingsScreen from './components/SettingsScreen.svelte';
  import WelcomeScreen from './components/WelcomeScreen.svelte';
  import { registerSW } from 'virtual:pwa-register';

  type Route = { name: 'list' } | { name: 'detail'; id: number } | { name: 'settings' };
  function parse(h: string): Route {
    const m = h.match(/^#\/spot\/(\d+)/);
    if (m) return { name: 'detail', id: Number(m[1]) };
    if (h.startsWith('#/settings')) return { name: 'settings' };
    return { name: 'list' };
  }
  let route = $state<Route>(parse(location.hash));
  let listScroll = 0;
  let needRefresh = $state(false);
  let updateSW: ((reload?: boolean) => Promise<void>) | null = null;

  onMount(() => {
    const onHash = () => {
      const next = parse(location.hash);
      if (route.name === 'list' && next.name !== 'list') listScroll = window.scrollY;
      route = next;
      requestAnimationFrame(() => window.scrollTo(0, next.name === 'list' ? listScroll : 0));
    };
    addEventListener('hashchange', onHash);
    app.init();
    updateSW = registerSW({
      onNeedRefresh() { needRefresh = true; },
      onOfflineReady() { app.showToast('Ready to work offline'); },
      onRegisteredSW(_url, reg) {
        // Check for a new version every hour while the app is open
        if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      },
    });
    return () => removeEventListener('hashchange', onHash);
  });
</script>

{#if !app.loaded}
  <div class="boot" aria-busy="true"></div>
{:else if app.welcome}
  <WelcomeScreen />
{:else if route.name === 'detail'}
  {#key route.id}<DetailScreen id={route.id} />{/key}
{:else if route.name === 'settings'}
  <SettingsScreen />
{:else}
  <ListScreen />
{/if}

{#if needRefresh}
  <div class="snackbar update" role="status">
    <span>A new version is available.</span>
    <button class="text-btn inverse" onclick={() => updateSW?.(true)}>Update</button>
    <button class="text-btn inverse" onclick={() => (needRefresh = false)}>Later</button>
  </div>
{:else if app.toast && !app.welcome}
  <div class="snackbar" role="status">{app.toast}</div>
{/if}
