<script lang="ts">
  import { Button, Drawer } from '@chrisjobando/obando-ui/svelte';
  import { Check, LogOut, Menu, Shield } from '@lucide/svelte';

  import { drawerInteractions } from '@/components/ui/dialogInteractions';
  import { signInWithReturn } from '@/lib/clientFetch';

  let {
    currentPath,
    currentRoot,
    navItems,
    user,
  }: {
    currentPath: string;
    currentRoot: string;
    navItems: { href: string; label: string }[];
    user: { isAdmin: boolean } | null;
  } = $props();
  const linkItems = $derived([
    ...navItems,
    ...(user
      ? [
          { href: '/collection', label: 'My collection' },
          { href: '/profile', label: 'Profile & settings' },
        ]
      : []),
  ]);
  let open = $state(false);
  $effect(() => {
    currentPath;
    open = false;
  });
</script>

<div
  class="@6xl:hidden"
  bind:clientWidth={
    null,
    (width) => {
      if (!width) open = false;
    }
  }
>
  <Button aria-label="Open menu" class="mc-icon" variant="secondary" onclick={() => (open = true)}>
    <Menu class="size-5" />
  </Button>
</div>
<Drawer bind:open title="Menu">
  <nav
    aria-label="Main"
    class="mc-sheet flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    {@attach drawerInteractions}
  >
    {#each linkItems as item (item.href)}
      {const active = $derived(currentRoot === item.href)}
      <a
        aria-current={active ? 'page' : undefined}
        class="mc-nav-link justify-between"
        href={item.href}
        onclick={() => (open = false)}
      >
        {item.label}{#if active}<Check aria-hidden="true" class="size-4" />{/if}
      </a>
    {/each}
    {#if user?.isAdmin}<a
        class="mc-action px-3"
        href="/admin/design"
        onclick={() => (open = false)}
      >
        <Shield class="size-4" />Admin
      </a>{/if}
    <div class="mt-2 border-t border-border/60 pt-3">
      {#if user}<a class="ob-button w-full" data-variant="secondary" href="/api/auth/signout">
          <LogOut class="size-4" />Sign out
        </a>
      {:else}<a class="ob-button w-full" href={signInWithReturn(currentPath)}>
          <span>Sign in</span>
        </a>{/if}
    </div>
  </nav>
</Drawer>
