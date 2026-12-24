<script lang="ts">
  import { Dropdown } from '@chrisjobando/obando-ui/svelte';
  import { Boxes, LogOut, Settings, Shield } from '@lucide/svelte';
  import { onMount, tick } from 'svelte';
  import { on } from 'svelte/events';

  import Avatar from '@/components/ui/Avatar.svelte';
  import { initials } from '@/lib/profile';

  import type { Profile } from '@/lib/profile';

  let { user }: { user: Profile & { email: string; isAdmin: boolean } } = $props();
  let profile = $state<Profile | null>(null);
  let open = $state(false);
  const current = $derived(profile ?? user);

  // Preserve the account link shortcuts in addition to Dropdown's native Tab and Escape.
  function linkShortcuts(host: HTMLElement) {
    return on(host, 'keydown', async (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const { key } = event;
      const arrow = key === 'ArrowDown' || key === 'ArrowUp';
      if (!arrow && !(open && (key === 'Home' || key === 'End'))) return;
      event.preventDefault();
      open = true;
      await tick();
      if (!open) return;
      const links = [...host.querySelectorAll('a')];
      const index = links.findIndex((link) => link === document.activeElement);
      const first = key === 'Home' || (index < 0 && key === 'ArrowDown');
      const last = key === 'End' || (index < 0 && key === 'ArrowUp');
      const next = (index + (key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
      links[first ? 0 : last ? links.length - 1 : next]?.focus();
    });
  }

  onMount(() => {
    const refresh = (event: CustomEvent<Profile>) => (profile = event.detail);
    window.addEventListener('mc-profile-saved', refresh);
    return () => window.removeEventListener('mc-profile-saved', refresh);
  });
</script>

<div
  class="flex [&_button]:size-11 [&_button]:rounded-full [&_button]:p-0"
  {@attach linkShortcuts}
  bind:clientWidth={
    null,
    (width) => {
      if (!width) open = false;
    }
  }
>
  <Dropdown bind:open label="Open user menu" variant="secondary" chevron={false}>
    {#snippet trigger()}
      <Avatar src={current.image} fallback={initials(current.name)} />
    {/snippet}
    {#snippet children(close)}
      <div class="pb-2 [overflow-wrap:anywhere]">
        <div class="text-sm font-medium">{current.name ?? 'Anonymous'}</div>
        {#if user.email}<div class="text-xs text-muted-foreground">{user.email}</div>{/if}
      </div>
      <hr class="border-border" />
      <a class="mc-action w-full" href="/collection" onclick={close}>
        <Boxes class="size-4" />My collection
      </a>
      <a class="mc-action w-full" href="/profile" onclick={close}>
        <Settings class="size-4" />Profile & settings
      </a>
      {#if user.isAdmin}
        <a class="mc-action w-full" href="/admin/design" onclick={close}>
          <Shield class="size-4" />Admin
        </a>
        <hr class="border-border" />
      {/if}
      <a class="mc-action w-full" href="/api/auth/signout" onclick={close}>
        <LogOut class="size-4" />Sign out
      </a>
    {/snippet}
  </Dropdown>
</div>
