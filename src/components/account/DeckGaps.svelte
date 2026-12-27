<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Accordion, Button, Dialog, Link, List, Select } from '@chrisjobando/obando-ui/svelte';

  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { ApiError, needsSignIn, signInWithReturn } from '@/lib/clientFetch';
  import { collectionGaps } from '@/lib/collectionGaps';
  import { isRecord } from '@/lib/deckInput';

  import type { GapCard } from '@/lib/collectionGaps';

  type Choice = { id: string; name: string };
  let { owned }: { owned: ReadonlySet<string> } = $props();
  let open = $state(false);
  let decks = $state<Choice[]>();
  let id = $state('');
  let cards = $state<GapCard[]>();
  let error = $state<Error>();
  let retry = $state(0);
  const gaps = $derived(cards && collectionGaps(cards, owned));
  function isChoice(card: unknown): card is Choice {
    return isRecord(card) && typeof card.id === 'string' && typeof card.name === 'string';
  }
  function isGapCard(card: unknown): card is GapCard {
    return (
      isChoice(card) &&
      'quantity' in card &&
      Number.isSafeInteger(card.quantity) &&
      'packQuantities' in card &&
      isRecord(card.packQuantities) &&
      Object.values(card.packQuantities).every(Number.isSafeInteger)
    );
  }
  $effect(() => {
    if (!open) return;
    const selected = id;
    void retry;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const response = await fetch(
        '/api/user/collection-gaps' + (selected ? `?deck=${encodeURIComponent(selected)}` : ''),
        { signal, cache: 'no-store', redirect: 'manual' }
      );
      if (needsSignIn(response)) throw new ApiError(401, 'Your session expired.');
      const data: unknown = response.headers.get('content-type')?.includes('application/json')
        ? await response.json()
        : null;
      if (signal.aborted) return;
      if (!response.ok || !isRecord(data))
        throw new Error(
          isRecord(data) && typeof data.error === 'string'
            ? data.error
            : 'Could not load your decks.'
        );
      if (!selected && Array.isArray(data.decks) && data.decks.every(isChoice)) decks = data.decks;
      else if (selected && Array.isArray(data.cards) && data.cards.every(isGapCard))
        cards = data.cards;
      else throw new Error('The deck list was incomplete.');
    }
    void load().catch((cause) => {
      if (!signal.aborted)
        error = cause instanceof Error ? cause : new Error('Could not load deck details.');
    });
    return () => controller.abort();
  });
</script>

<button class="mc-action" type="button" onclick={() => (open = true)}>Check a saved deck</button>
<Dialog bind:open title="Which packs fill the gaps?">
  <div class="space-y-3" {@attach dialogInteractions}>
    <p>
      Compare one pack at a time against your current selection. Counts cover the main deck, not the
      hero kit or sideboard.
    </p>
    {#if decks}
      {#if decks.length}
        <Select
          {@attach selectionMotion}
          label="My decks"
          options={[
            { value: '', label: 'Select a deck', disabled: true },
            ...decks.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          bind:value={
            () => id,
            (next: string) => {
              error = undefined;
              cards = undefined;
              id = next;
            }
          }
        />
      {:else}<p>Save a deck first to compare your collection.</p>{/if}
    {/if}
    {#if error}
      <div class="ob-notice" role="alert">
        {error.message}
        {#if error instanceof ApiError && error.status === 401}<Link
            href={signInWithReturn('/collection')}
            rel="noopener noreferrer"
            target="_blank"
          >
            Sign in
          </Link>{/if}
        <Button
          onclick={() => {
            error = undefined;
            retry += 1;
          }}
          variant="secondary"
        >
          Retry
        </Button>
      </div>
    {:else if !decks || (id && !cards)}<p role="status">Checking your decks…</p>{/if}
    {#if gaps}
      <div class="space-y-3 text-sm" role="status">
        {#if gaps.missing.length}
          <h3 class="font-semibold">
            Missing copies: {gaps.missing.reduce((sum, c) => sum + c.short, 0)}
          </h3>
          {#if gaps.packs.length}<ol class="divide-y">
              {#each gaps.packs.slice(0, 5) as pack (pack.code)}<li
                  class="flex items-center justify-between gap-3 py-2"
                >
                  <span>{pack.name}</span><strong>
                    {pack.copies}
                    {pack.copies === 1 ? 'copy' : 'copies'}
                  </strong>
                </li>{/each}
            </ol>{:else}<p>No additional listed product covers these copies.</p>{/if}
          {#snippet missingCards()}
            <List
              embedded
              items={gaps.missing.map((card) => ({
                id: card.id,
                label: `${card.short}× ${card.name}`,
              }))}
              label="Missing cards"
            />
          {/snippet}
          <Accordion items={[{ id: 'missing', label: 'Missing cards', content: missingCards }]} />
        {:else}<p>No chosen cards are missing.</p>{/if}
      </div>
    {/if}
  </div>
</Dialog>
