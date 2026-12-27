<script lang="ts">
  import { onMount } from 'svelte';

  import MobileNav from '../../../src/components/app/MobileNav.svelte';
  import ThemePicker from '../../../src/components/app/ThemePicker.svelte';
  import UserMenu from '../../../src/components/app/UserMenu.svelte';
  import { signInWithReturn } from '../../../src/lib/clientFetch';
  import { readBuildDeckAppearance } from './buildDeckAppearance';

  import type { BuildDeckAppearance } from './buildDeckAppearance';

  import { resolve } from '$app/paths';

  let {
    user,
    currentPath,
  }: {
    currentPath: string;
    user: { email: string; image: string | null; isAdmin: boolean; name: string | null } | null;
  } = $props();
  const currentRoot = $derived.by(() => {
    const root = currentPath.match(/^\/[^/?#]*/)?.[0] ?? '/';
    if (root === '/heroes' || root === '/browse') return '/browse';
    if (root === '/games' || root === '/sessions') return '/games';
    return root;
  });
  const pathname = $derived(currentPath.split(/[?#]/)[0]);
  const directItems = [
    { href: '/browse', label: 'Browse' },
    { href: '/decks', label: 'Decks' },
    { href: '/games', label: 'Games' },
  ];
  const navItems = [{ href: '/build', label: 'Build deck' }, ...directItems];
  let buildDeckAppearance = $state<BuildDeckAppearance>('primary');

  onMount(() => {
    buildDeckAppearance = readBuildDeckAppearance();
  });
</script>

<header class="@container sticky top-0 z-40 border-b border-border bg-card">
  <div class="mx-auto flex min-h-16 max-w-7xl items-center gap-2 px-4 @6xl:gap-8">
    <a
      aria-label="MC Deckbuilder home"
      class="flex items-center gap-2 font-heading text-lg font-bold tracking-tight @2xl:text-xl"
      href="/"
    >
      <img alt="" class="size-9 shrink-0" height="36" src="/favicon.svg" width="36" />
      <span>MC <span class="hidden @sm:inline">Deckbuilder</span></span>
    </a>
    <nav aria-label="Main" class="hidden min-w-0 flex-1 items-center gap-2 @6xl:flex">
      <a
        class={buildDeckAppearance === 'primary' ? 'ob-button mr-2' : 'mc-nav-link mr-2'}
        data-variant={buildDeckAppearance === 'primary' ? 'primary' : undefined}
        href={resolve('/build')}
      >
        <span>Build deck</span>
      </a>
      <div class="flex items-center gap-2">
        {#each directItems as item (item.href)}
          <a
            aria-current={currentRoot === item.href ? 'page' : undefined}
            class="mc-nav-link"
            href={item.href}
          >
            {item.label}
          </a>
        {/each}
      </div>
    </nav>
    <div class="ml-auto flex items-center gap-1 @6xl:gap-5">
      {#if !user}<ThemePicker />{/if}
      <div class="hidden @6xl:block">
        {#if user}<UserMenu {user} />{:else}<a
            class="ob-button px-5"
            data-variant="secondary"
            href={signInWithReturn(currentPath)}
          >
            <span>Sign in</span>
          </a>{/if}
      </div>
      <MobileNav {currentPath} {currentRoot} {navItems} user={user && { isAdmin: user.isAdmin }} />
    </div>
  </div>
</header>

{#if pathname === '/heroes' || pathname === '/browse'}
  <nav aria-label="Browse views" class="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2">
    <a
      aria-current={pathname === '/heroes' ? 'page' : undefined}
      class="mc-nav-link"
      href="/heroes"
    >
      Heroes
    </a>
    <a
      aria-current={pathname === '/browse' ? 'page' : undefined}
      class="mc-nav-link"
      href="/browse"
    >
      Player cards
    </a>
  </nav>
{/if}
