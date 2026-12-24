<script lang="ts">
  import { Button, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, Check, Copy, Globe, Link2, Lock, Pencil, Trophy } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import ErrorAlert from '@/components/app/ErrorAlert.svelte';
  import CopyList from '@/components/decks/CopyList.svelte';
  import { setDeckVisibility } from '@/components/decks/deckActions';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { signInWithReturn } from '@/lib/clientFetch';
  import { DeckInputError } from '@/lib/deckInput';

  import type { DeckJson } from '@/lib/types';

  import { resolve } from '$app/paths';
  let {
    editable,
    id,
    isPublic,
    lists,
    onVisibility = setDeckVisibility,
    owner,
  }: {
    editable: boolean;
    id: string;
    isPublic: boolean;
    lists?: { aspects: string[]; cards: DeckJson; hero: string; sideboard: DeckJson };
    onVisibility?: typeof setDeckVisibility;
    owner: boolean;
  } = $props();
  let published = $state(untrack(() => isPublic));
  const canManageVisibility = $derived(owner && (editable || published));
  let confirm = $state(false);
  let copying = $state(false);
  let pending = $state(false);
  let error = $state<Error | null>(null);
  let copied = $state(false);
  let manualLink = $state('');
  const { oncancel, setOpen } = guardDialog(
    () => pending,
    (value) => (confirm = value)
  );
  const path = $derived(`/decks/${encodeURIComponent(id)}`);
  async function copyLink() {
    const url = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      manualLink = '';
      copied = true;
    } catch {
      copied = false;
      manualLink = url;
    }
  }
  async function updateVisibility() {
    if (pending) return;
    pending = true;
    error = null;
    try {
      await onVisibility(id, !published);
      published = !published;
      copied = false;
      manualLink = '';
      confirm = false;
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error('Could not update visibility.');
    } finally {
      pending = false;
    }
  }
</script>

<div class="space-y-3">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <a class="mc-action" href={resolve(owner ? '/decks' : '/heroes')}>
      <ArrowLeft aria-hidden="true" class="size-4" />{owner ? 'My decks' : 'All heroes'}
    </a>
    {#if owner && editable}<a
        class="ob-button sm:order-last"
        href={resolve(`/build?deck=${encodeURIComponent(id)}`)}
      >
        <Pencil aria-hidden="true" class="size-4" /><span>Edit deck</span>
      </a>{/if}
    <div class="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
      {#if lists && (lists.cards.length > 0 || lists.sideboard.length > 0)}<button
          class="mc-action"
          onclick={() => (copying = true)}
          type="button"
        >
          <Copy aria-hidden="true" class="size-4" /> Copy card list
        </button>{/if}
      {#if published && editable}<Button onclick={copyLink} variant="secondary">
          {#if copied}<Check aria-hidden="true" class="size-4" />{:else}<Link2
              aria-hidden="true"
              class="size-4"
            />{/if}<span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
        </Button>{/if}
      {#if canManageVisibility}
        {#if editable}<a class="mc-action" href={resolve(`/games?deck=${encodeURIComponent(id)}`)}>
            <Trophy aria-hidden="true" class="size-4" /> Log game
          </a>{/if}
        <Button
          variant="secondary"
          onclick={() => {
            error = null;
            confirm = true;
          }}
        >
          {#if published}<Globe aria-hidden="true" class="size-4" />{:else}<Lock
              aria-hidden="true"
              class="size-4"
            />{/if}<span>{published ? 'Make private' : 'Make public'}</span>
        </Button>
      {/if}
    </div>
  </div>
  {#if manualLink}<label class="ob-field">
      <span role="status">Couldn’t copy automatically. Copy this link instead:</span><input
        class="ob-control"
        onfocus={(event) => event.currentTarget.select()}
        readonly
        value={manualLink}
      />
    </label>{/if}
</div>
<Dialog bind:open={copying} title="Copy card list">
  <div class="space-y-3" {@attach dialogInteractions}>
    {#if lists}
      <p>
        {lists.cards.length
          ? `Paste the main deck codes into Import and choose ${lists.hero} (${lists.aspects.join(' / ')}). Signature cards are included automatically.`
          : 'This deck has no chosen main deck cards.'}{lists.sideboard.length > 0
          ? ' Keep the sideboard separate. Import treats every pasted card as a main deck card.'
          : ''}
      </p>
      {#if lists.cards.length > 0}<CopyList entries={lists.cards} label="Main deck" />{/if}
      {#if lists.sideboard.length > 0}<CopyList entries={lists.sideboard} label="Sideboard" />{/if}
    {/if}
  </div>
</Dialog>
{#if canManageVisibility}
  <Dialog
    bind:open={() => confirm, setOpen}
    {oncancel}
    title={published ? 'Make this deck private?' : 'Make this deck public?'}
  >
    <div class="space-y-3" {@attach dialogInteractions}>
      <p>
        {published
          ? 'Only you will be able to view this deck. Previously shared links will stop working for others.'
          : 'Anyone with the link will see your display name, deck, strategy, sideboard and future saved changes. Only you can edit it.'}
      </p>
      {#if error}<ErrorAlert
          title={error.message}
        />{#if error instanceof DeckInputError && error.status === 401}<a
            class="underline"
            href={signInWithReturn(path)}
            rel="noopener noreferrer"
            target="_blank"
          >
            Sign in
          </a>{/if}{/if}
      <div class="flex justify-end gap-2">
        <Button disabled={pending} onclick={() => (confirm = false)} variant="secondary">
          Cancel
        </Button><Button busy={pending} onclick={updateVisibility}>
          {pending ? 'Saving…' : published ? 'Make private' : 'Make public'}
        </Button>
      </div>
    </div>
  </Dialog>
{/if}
