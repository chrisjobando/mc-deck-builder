<script lang="ts">
  import { ActionMenu, Button, Dialog, Drawer } from '@chrisjobando/obando-ui/svelte';
  import { CircleHelp } from '@lucide/svelte';

  import Popover from '@/components/ui/Popover.svelte';
  import { SELECTABLE_ASPECTS } from '@/lib/deckRules';

  let name = $state('Black Panther deck');
  let aspect = $state('Leadership');
  let owned = $state(true);
  let notice = $state('These examples do not change your saved decks.');
  let target = $state('Deck');
  let dialog = $state(false);
  let drawer = $state(false);
  const valid = $derived(name.trim().length > 0);
</script>

<div class="ob-surface mc-panel grid gap-6">
  <h3 class="text-xl font-semibold">Deck controls</h3>
  <div class="grid gap-4 sm:grid-cols-2">
    <div class="ob-field">
      <label for="ds-name">Deck name</label>
      <input
        aria-describedby={!valid ? 'ds-name-error' : undefined}
        aria-invalid={!valid}
        class="ob-control"
        id="ds-name"
        required
        bind:value={name}
      />
      {#if !valid}<small class="ob-error" id="ds-name-error">Enter a deck name.</small>{/if}
    </div>
    <div class="ob-field self-start">
      <label for="ds-aspect">Aspect</label>
      <select class="ob-control" id="ds-aspect" bind:value={aspect}>
        {#each SELECTABLE_ASPECTS as value (value)}<option>{value}</option>{/each}
      </select>
    </div>
    <div class="ob-field sm:col-span-2">
      <label for="ds-notes">Deck notes</label><textarea
        class="ob-control"
        id="ds-notes"
        placeholder="Mulligan strategy"
        rows={2}></textarea>
    </div>
  </div>
  <div class="ob-cluster">
    <div aria-label="Add cards to" class="mc-segments" role="group">
      {#each ['Deck', 'Sideboard'] as value (value)}<button
          aria-pressed={target === value}
          onclick={() => (target = value)}
          type="button"
        >
          {value}
        </button>{/each}
    </div>
    <label class="ob-choice">
      <input bind:checked={owned} role="switch" type="checkbox" />Owned only
    </label>
    <label class="ob-choice"><input type="checkbox" />Include Basic cards</label>
  </div>
  <div class="ob-cluster">
    <Button disabled={!valid} onclick={() => (dialog = true)}>Preview deck</Button>
    <Button variant="secondary" onclick={() => (drawer = true)}>Open drawer</Button>
    <Popover label="Filters">
      {#snippet trigger()}Filters{/snippet}
      <label class="ob-choice">
        <input bind:checked={owned} type="checkbox" />Owned cards only
      </label>
    </Popover>
    <ActionMenu
      label="Actions"
      actions={[
        { label: 'Reset name', run: () => (name = 'Black Panther deck') },
        {
          label: 'Simulate save',
          disabled: !valid,
          run: () => (notice = 'Save simulated. No deck was written.'),
        },
      ]}
    />
    <Button
      aria-label="Help"
      class="mc-icon"
      variant="secondary"
      title="Use Escape to dismiss an overlay."
    >
      <CircleHelp class="size-5" />
    </Button>
  </div>
  <p class="ob-notice" role="status">{notice}</p>
</div>
<Dialog bind:open={dialog} title={name}>
  <p>{aspect} · {owned ? 'Owned cards' : 'All cards'}</p>
  <div class="mt-4 flex justify-end">
    <Button variant="secondary" onclick={() => (dialog = false)}>Back to controls</Button>
  </div>
</Dialog>
<Drawer bind:open={drawer} title={target}>
  <p class="p-5">
    {target === 'Deck'
      ? 'Chosen cards count toward your deck size.'
      : 'Sideboard cards do not count toward your deck size.'}
  </p>
</Drawer>
