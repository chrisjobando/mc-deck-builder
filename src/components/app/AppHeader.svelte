<script lang="ts">
  import { BookOpen, Layers, Library, Trophy, Users, UsersRound } from '@lucide/svelte';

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
  const navItems = [
    { href: '/heroes', label: 'Heroes', Icon: Users },
    { href: '/browse', label: 'Browse', Icon: BookOpen },
    { href: '/build', label: 'Build', Icon: Layers },
    { href: '/decks', label: 'Decks', Icon: Library },
    { href: '/sessions', label: 'Multiplayer', Icon: UsersRound },
    { href: '/games', label: 'Games', Icon: Trophy },
  ];
  const pathname = $derived(currentPath.split('?')[0]);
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
    <nav aria-label="Main" class="hidden items-center gap-1 @6xl:flex">
      {#each navItems as { Icon, href, label } (href)}
        <a
          aria-current={pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined}
          class="mc-nav-link"
          {href}
        >
          <Icon aria-hidden="true" class="size-4" />{label}
        </a>
      {/each}
    </nav>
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
      <MobileNav
        {currentPath}
        navItems={navItems.map(({ href, label }) => ({ href, label }))}
        user={user && { isAdmin: user.isAdmin }}
      />
    </div>
  </div>
</header>
