<script lang="ts">
  import { TopNav } from '@chrisjobando/obando-ui/svelte';

  import MobileNav from '@/components/app/MobileNav.svelte';
  import ThemePicker from '@/components/app/ThemePicker.svelte';
  import UserMenu from '@/components/app/UserMenu.svelte';
  import { signInWithReturn } from '@/lib/clientFetch';

  let {
    user,
    currentPath,
  }: {
    currentPath: string;
    user: { email: string; image: string | null; isAdmin: boolean; name: string | null } | null;
  } = $props();
  const currentRoot = $derived.by(() => {
    const root = currentPath.match(/^\/[^/?#]*/)?.[0] ?? '/';
    return root === '/sessions' ? '/games' : root;
  });
  const navItems = [
    { href: '/heroes', label: 'Heroes' },
    { href: '/browse', label: 'Browse' },
    { href: '/build', label: 'Build' },
    { href: '/decks', label: 'Decks' },
    { href: '/games', label: 'Games' },
  ];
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
    <div class="hidden min-w-0 flex-1 self-stretch @6xl:grid [&>nav]:max-w-none">
      <TopNav current={currentRoot} items={navItems} label="Main" />
    </div>
    <div class="ml-auto flex items-center gap-1 @6xl:gap-5">
      {#if !user}<ThemePicker />{/if}
      <div class="hidden @6xl:block">
        {#if user}<UserMenu {user} />{:else}<a
            class="ob-button px-5"
            href={signInWithReturn(currentPath)}
          >
            <span>Sign in</span>
          </a>{/if}
      </div>
      <MobileNav {currentPath} {currentRoot} {navItems} user={user && { isAdmin: user.isAdmin }} />
    </div>
  </div>
</header>
