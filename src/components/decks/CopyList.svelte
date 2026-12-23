<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';

  import { deckCardList } from '@/lib/deckLibrary';

  import type { DeckJson } from '@/lib/types';
  let { entries, label }: { entries: DeckJson; label: string } = $props();
  let status = $state('');
  const text = $derived(deckCardList(entries));
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      status = `${label} copied.`;
    } catch {
      status = 'Couldn’t copy automatically. Select and copy the list above.';
    }
  }
</script>

<div class="space-y-2">
  <label class="ob-field">
    <span>{label}</span><textarea
      class="ob-control resize-y font-mono text-sm"
      onfocus={(event) => event.currentTarget.select()}
      readonly
      rows={Math.min(5, entries.length)}
      value={text}></textarea>
  </label>
  <div class="flex flex-wrap items-center gap-2">
    <Button onclick={copy} variant="secondary">Copy {label.toLowerCase()}</Button><span
      class="text-sm"
      role="status"
    >
      {status}
    </span>
  </div>
</div>
