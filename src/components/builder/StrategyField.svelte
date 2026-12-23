<script lang="ts">
  import { displayAspect, formatType } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  import type { BuilderCard } from '@/lib/builder-data';

  let {
    cards,
    label,
    onChange,
    placeholder,
    value,
  }: {
    cards: BuilderCard[];
    label: string;
    onChange: (value: string) => void;
    placeholder: string;
    value: string;
  } = $props();
  const id = $props.id();
  const input = { current: null as HTMLTextAreaElement | null };
  let cursor = $state<number | null>(null);
  function setCursor(value: number | null | ((current: typeof cursor) => typeof cursor)) {
    cursor =
      typeof value === 'function'
        ? (value as (current: typeof cursor) => typeof cursor)(cursor)
        : value;
  }
  let index = $state(0);
  function setIndex(value: typeof index | ((current: typeof index) => typeof index)) {
    index =
      typeof value === 'function'
        ? (value as (current: typeof index) => typeof index)(index)
        : value;
  }
  let match = $derived(
    cursor === null ? null : /(?:^|[\s(*])@([^@\n[\]]*)$/.exec(value.slice(0, cursor))
  );
  let options = $derived(
    match
      ? cards.filter((card) => card.name.toLowerCase().includes(match[1].toLowerCase())).slice(0, 6)
      : []
  );
  function insert(card: BuilderCard) {
    if (cursor === null || !match) return;
    const prefix = value.slice(0, cursor - match[1].length - 1);
    const next = `${prefix}@[${card.name}](${card.id})${value[cursor] ? '' : ' '}`;
    if (next.length + value.length - cursor > 4000) {
      input.current?.setCustomValidity('Shorten the text to make room for this card link.');
      input.current?.reportValidity();
      return;
    }
    input.current?.setCustomValidity('');
    onChange(next + value.slice(cursor));
    setCursor(null);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(next.length, next.length);
    });
  }
</script>

<div class="ob-field">
  <label for={id}>{label}</label>
  <textarea
    aria-activedescendant={options[index] ? `${id}-${index}` : undefined}
    aria-autocomplete="list"
    aria-controls={match ? `${id}-options` : undefined}
    class="ob-control"
    {id}
    maxLength={4000}
    onblur={() => setCursor(null)}
    oninput={(event) => {
      event.currentTarget.setCustomValidity('');
      onChange(event.currentTarget.value);
      setCursor(event.currentTarget.selectionStart);
      setIndex(0);
    }}
    onclick={() => setCursor(null)}
    onkeydown={(event) => {
      if (!match || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setCursor(null);
      } else if (event.key === 'Enter' && options[index]) {
        event.preventDefault();
        insert(options[index]);
      } else if (options.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        const next =
          (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        setIndex(next);
        document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
      } else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) setCursor(null);
    }}
    {placeholder}
    {@attach (node) => {
      input.current = node;
      return () => {
        input.current = null;
      };
    }}
    rows={3}
    {value}></textarea>
  {#if match}<div
      aria-label="Card suggestions"
      class="max-h-48 overflow-auto rounded-lg border bg-card p-1"
      id={`${id}-options`}
      role="listbox"
    >
      {#each options as card, i (card.id)}<button
          aria-selected={i === index}
          class={cn(
            'flex min-h-11 w-full flex-wrap items-center justify-between gap-x-2 rounded-md px-2 text-left text-sm hover:bg-muted',
            i === index && 'bg-secondary'
          )}
          id={`${id}-${i}`}
          onclick={() => insert(card)}
          onmousedown={(event) => event.preventDefault()}
          role="option"
          tabindex={-1}
          type="button"
        >
          <strong>{card.name}</strong>
          <span class="text-xs text-muted-foreground">
            {displayAspect(card)} · {formatType(card.type)} · {card.id}
          </span>
        </button>{/each}
      {#if !options.length}<p class="p-2 text-sm text-muted-foreground">No matching cards.</p>{/if}
    </div>{/if}
</div>
