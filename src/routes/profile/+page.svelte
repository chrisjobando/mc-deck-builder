<script lang="ts">
  import { Boxes, ChevronRight, LogOut } from '@lucide/svelte';

  import ProfileEditor from '@/components/account/ProfileEditor.svelte';
  import ThemePicker from '@/components/app/ThemePicker.svelte';
  import { ALL_PACKS } from '@/lib/packs';
  import { feedbackKey } from '@/lib/profile';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { profile, providerImage, viewerId, tracking, owned, collectionLabel, passwordChanged } =
    $derived(data);
  let feedbackStatus = $state('');
  function resetFeedback() {
    try {
      localStorage.removeItem(feedbackKey(viewerId));
      feedbackStatus = 'Suggestion preferences reset.';
    } catch {
      feedbackStatus = 'This browser could not clear your suggestion preferences.';
    }
  }
</script>

<svelte:head><title>Profile & settings · MC Deckbuilder</title></svelte:head>
<div class="mx-auto max-w-3xl space-y-4">
  <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Profile & settings</h1>
  <div class="divide-y rounded-2xl border bg-card px-4 sm:px-7">
    <section class="space-y-3 py-5">
      <h2 class="text-xl font-semibold">Player profile</h2>
      <ProfileEditor initial={{ name: profile.name, image: profile.image }} {providerImage} />
    </section>
    <section class="grid gap-3 py-5">
      <div
        class="flex flex-col items-baseline justify-between gap-x-4 gap-y-1 sm:flex-row sm:flex-wrap"
      >
        <h2 class="text-xl font-semibold">Appearance</h2>
        <p class="text-sm text-muted-foreground">Applies instantly in this browser.</p>
      </div>
      <ThemePicker showLabels />
    </section>
    <section class="py-4">
      <a class="group flex min-h-12 items-center gap-3 rounded-md" href="/collection">
        <Boxes aria-hidden class="size-5 shrink-0 text-ring" />
        <div class="min-w-0 flex-1 space-y-2">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 class="text-xl font-semibold group-hover:text-ring">My collection</h2>
            <span class="text-sm font-medium text-ring tabular-nums">{collectionLabel}</span>
          </div>
          {#if tracking}<progress
              class="ob-progress"
              max="100"
              aria-hidden="true"
              value={(owned / ALL_PACKS.length) * 100}
            ></progress>{/if}
        </div>
        <ChevronRight aria-hidden class="size-5 shrink-0 text-ring" />
      </a>
    </section>
    <section class="flex flex-wrap items-center justify-between gap-3 py-5">
      <div class="min-w-0 flex-1 basis-64 space-y-1">
        <h2 class="text-xl font-semibold">Card suggestions</h2>
        <p class="text-sm text-muted-foreground">
          Clear accepted and dismissed cards for this account in this browser. Your games and decks
          won’t change.
        </p>
        <p class="text-sm empty:hidden" id="feedback-status" role="status">{feedbackStatus}</p>
      </div>
      <button
        class="ob-button"
        data-variant="secondary"
        data-viewer={viewerId}
        id="reset-feedback"
        onclick={resetFeedback}
        type="button"
      >
        Reset preferences
      </button>
    </section>
    <section class="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 py-4">
      <div class="min-w-0 space-y-1">
        <h2 class="text-xl font-semibold">Account</h2>
        <p class="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          Signed in as {profile.email}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-x-5">
        <a
          class="mc-action"
          data-sveltekit-reload
          href="/account/change-password?callbackUrl=%2Fprofile"
        >
          Change password
        </a>
        <a class="mc-action" href="/api/auth/signout">
          <LogOut aria-hidden class="size-4" /> Sign out
        </a>
      </div>
      {#if passwordChanged}<p class="w-full text-sm" role="status">Password updated.</p>{/if}
    </section>
  </div>
</div>
