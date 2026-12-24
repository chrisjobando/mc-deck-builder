<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import {
    ActionMenu,
    Button,
    Checkbox,
    Dialog,
    Drawer,
    Dropdown,
    Notice,
    RadioGroup,
    Select,
    Switch,
    Textarea,
    TextField,
    Tooltip,
  } from '@chrisjobando/obando-ui/svelte';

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
    <TextField
      label="Deck name"
      id="ds-name"
      required
      error={valid ? undefined : 'Enter a deck name.'}
      bind:value={name}
    />
    <Select
      {@attach selectionMotion}
      id="ds-aspect"
      label="Aspect"
      bind:value={aspect}
      options={SELECTABLE_ASPECTS.map((value) => ({ value, label: value }))}
    />
    <div class="sm:col-span-2">
      <Textarea label="Deck notes" id="ds-notes" placeholder="Mulligan strategy" rows={2} />
    </div>
  </div>
  <div class="ob-cluster">
    <RadioGroup
      label="Add cards to"
      name="ds-target"
      segmented
      class="[&>legend]:sr-only"
      options={[
        { label: 'Deck', value: 'Deck' },
        { label: 'Sideboard', value: 'Sideboard' },
      ]}
      bind:value={target}
    />
    <Switch label="Owned only" bind:checked={owned} />
    <Checkbox label="Include Basic cards" />
  </div>
  <div class="ob-cluster">
    <Button disabled={!valid} onclick={() => (dialog = true)}>Preview deck</Button>
    <Button variant="secondary" onclick={() => (drawer = true)}>Open drawer</Button>
    <Dropdown label="Filters" variant="secondary">
      <Checkbox label="Owned cards only" bind:checked={owned} />
    </Dropdown>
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
    <Tooltip label="Help" text="Use Escape to dismiss an overlay." />
  </div>
  <Notice>{notice}</Notice>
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
