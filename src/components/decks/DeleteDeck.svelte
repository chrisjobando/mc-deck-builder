<script lang="ts">
  import { Button, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { Trash2 } from '@lucide/svelte';

  import ErrorAlert from '@/components/app/ErrorAlert.svelte';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { signInWithReturn } from '@/lib/clientFetch';
  import { DeckInputError } from '@/lib/deckInput';

  import type { DeckSummary } from '@/lib/deckLibrary';

  let { deck, onDelete }: { deck: DeckSummary; onDelete: () => Promise<void> } = $props();
  let busy = $state(false);
  let error = $state<Error | null>(null);
  const { oncancel, setOpen } = guardDialog(
    () => busy,
    (value) => (open = value)
  );
  let open = $state(false);
  async function remove() {
    if (busy) return;
    busy = true;
    error = null;
    try {
      await onDelete();
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error('Could not delete the deck.');
      busy = false;
    }
  }
</script>

<button
  aria-label={`Delete ${deck.name}`}
  class="relative z-10 grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
  type="button"
  onclick={() => {
    error = null;
    open = true;
  }}
>
  <Trash2 aria-hidden="true" class="size-4" />
</button>
<Dialog bind:open={() => open, setOpen} {oncancel} title="Delete this deck?">
  <div class="space-y-3" {@attach dialogInteractions}>
    <p class="[overflow-wrap:anywhere]">
      This permanently deletes “{deck.name}” and its sideboard. This can’t be undone.
    </p>
    {#if error}<ErrorAlert
        title={error.message}
      />{#if error instanceof DeckInputError && error.status === 401}<a
          class="underline"
          href={signInWithReturn('/decks')}
          rel="noopener noreferrer"
          target="_blank"
        >
          Sign in
        </a>{/if}{/if}
    <div class="flex justify-end gap-2">
      <Button disabled={busy} onclick={() => (open = false)} variant="secondary">
        Cancel
      </Button><Button
        {busy}
        class="border-destructive text-destructive"
        onclick={remove}
        variant="secondary"
      >
        {busy ? 'Deleting…' : 'Delete deck'}
      </Button>
    </div>
  </div>
</Dialog>
