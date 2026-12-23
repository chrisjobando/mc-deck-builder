<script lang="ts">
  import { Button, Drawer } from '@chrisjobando/obando-ui/svelte';
  import { Check, LogOut, Menu, Shield } from '@lucide/svelte';

  import { drawerInteractions } from '@/components/ui/dialogInteractions';
  import { signInWithReturn } from '@/lib/clientFetch';

  let {
    currentPath,
    navItems,
    user,
  }: {
    currentPath: string;
    navItems: { href: string; label: string }[];
    user: { isAdmin: boolean } | null;
  } = $props();
  let open = $state(false);
  const pathOnly = $derived(currentPath.split('?')[0]);
  const linkItems = $derived(
    [
      ...navItems,
      ...(user
        ? [
            { href: '/collection', label: 'My collection' },
            { href: '/profile', label: 'Profile & settings' },
          ]
        : []),
    ].map((item) => ({
      ...item,
      active: pathOnly === item.href || pathOnly.startsWith(`${item.href}/`),
    }))
  );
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
    class="mc-mobile-nav flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    {@attach drawerInteractions}
  >
    {#each linkItems as item (item.href)}
      <a
        aria-current={item.active ? 'page' : undefined}
        class="mc-nav-link justify-between"
        href={item.href}
        onclick={() => (open = false)}
      >
        {item.label}{#if item.active}<Check aria-hidden="true" class="size-4" />{/if}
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

<style>
  :global(.ob-dialog[data-placement='end']:has(> .mc-mobile-nav)) {
    inset: auto 0 0;
    width: 100%;
    max-width: 100%;
    height: fit-content;
    max-height: 90dvh;
    margin: auto 0 0;
    padding: 0;
    border-radius: 18px 18px 0 0;
    transform: translateY(100%);
  }
  :global(.ob-dialog[data-placement='end']:has(> .mc-mobile-nav)[open]) {
    transform: none;
  }
  :global(.ob-dialog:has(> .mc-mobile-nav) > .ob-dialog-heading) {
    position: sticky;
    top: 0;
    z-index: 10;
    margin-bottom: 0;
    padding: 0.75rem 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--card);
  }
  :global(.ob-dialog:has(> .mc-mobile-nav) > .ob-dialog-heading h2) {
    font-size: 1.25rem;
  }
  @starting-style {
    :global(.ob-dialog[data-placement='end']:has(> .mc-mobile-nav)[open]) {
      transform: translateY(100%);
    }
  }
</style>
