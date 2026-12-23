<script lang="ts">
  import { Boxes, LogOut, Settings, Shield } from '@lucide/svelte';
  import { onMount, tick } from 'svelte';

  import Avatar from '@/components/ui/Avatar.svelte';
  import { initials } from '@/lib/profile';

  import type { Profile } from '@/lib/profile';

  let { user }: { user: Profile & { email: string; isAdmin: boolean } } = $props();
  let profile = $state<Profile | null>(null);
  let expanded = $state(false);
  let host: HTMLDivElement;
  let button: HTMLButtonElement;
  const current = $derived(profile ?? user);
  onMount(() => {
    const refresh = (event: CustomEvent<Profile>) => (profile = event.detail);
    window.addEventListener('mc-profile-saved', refresh);
    return () => window.removeEventListener('mc-profile-saved', refresh);
  });
  function outside(event: Event) {
    if (expanded && !event.composedPath().includes(host)) expanded = false;
  }
  async function toggle(last = false) {
    expanded = !expanded;
    if (!expanded) return;
    await tick();
    const links = [...host.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]')];
    links[last ? links.length - 1 : 0]?.focus();
  }
  function keyboard(event: KeyboardEvent) {
    if (!expanded || !event.composedPath().includes(host)) return;
    if (event.key === 'Escape') {
      expanded = false;
      button.focus();
      event.preventDefault();
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const links = [...host.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]')];
      const index = links.findIndex((link) => link === document.activeElement);
      links[(index + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length]?.focus();
      event.preventDefault();
    }
    if (event.key === 'Home' || event.key === 'End') {
      const links = [...host.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]')];
      links[event.key === 'Home' ? 0 : links.length - 1]?.focus();
      event.preventDefault();
    }
    if (event.key === 'Tab') {
      expanded = false;
      button.focus();
    }
  }
</script>

<svelte:window onpointerdown={outside} onfocusin={outside} onkeydown={keyboard} />
<div class="relative" bind:this={host}>
  <button
    bind:this={button}
    aria-label="Open user menu"
    aria-haspopup="menu"
    aria-expanded={expanded}
    class="ob-button mc-icon rounded-full"
    data-variant="secondary"
    type="button"
    onclick={() => toggle()}
    onkeydown={(event) => {
      if (!expanded && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        void toggle(event.key === 'ArrowUp');
      }
    }}
  >
    <Avatar class="size-8" src={current.image} fallback={initials(current.name ?? null)} />
  </button>
  {#if expanded}
    <div
      role="menu"
      tabindex="-1"
      aria-label="User menu"
      class="absolute right-0 z-50 mt-2 w-56 rounded-lg border bg-card p-1 text-card-foreground shadow-lg"
    >
      <div class="px-2 py-1.5">
        <div class="text-sm font-medium">{current.name ?? 'Anonymous'}</div>
        {#if user.email}<div class="text-xs text-muted-foreground">{user.email}</div>{/if}
      </div>
      <hr class="my-1 border-border" />
      <a
        role="menuitem"
        tabindex="-1"
        class="mc-action w-full px-2 py-1.5"
        href="/collection"
        onclick={() => (expanded = false)}
      >
        <Boxes class="size-4" />My collection
      </a>
      <a
        role="menuitem"
        tabindex="-1"
        class="mc-action w-full px-2 py-1.5"
        href="/profile"
        onclick={() => (expanded = false)}
      >
        <Settings class="size-4" />Profile & settings
      </a>
      {#if user.isAdmin}<a
          role="menuitem"
          tabindex="-1"
          class="mc-action w-full px-2 py-1.5"
          href="/admin/design"
          onclick={() => (expanded = false)}
        >
          <Shield class="size-4" />Admin
        </a>
        <hr class="my-1 border-border" />{/if}
      <a
        role="menuitem"
        tabindex="-1"
        class="mc-action w-full px-2 py-1.5"
        href="/api/auth/signout"
        onclick={() => (expanded = false)}
      >
        <LogOut class="size-4" />Sign out
      </a>
    </div>
  {/if}
</div>
