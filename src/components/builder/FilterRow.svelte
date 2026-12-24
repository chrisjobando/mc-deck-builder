<script lang="ts" generics="T extends string | number">
  import { Button } from '@chrisjobando/obando-ui/svelte';

  import AspectMark from '@/components/cards/AspectMark.svelte';
  import { formatType } from '@/lib/cardFormatting';

  let {
    label,
    onSelect,
    options,
    selected,
  }: {
    label: string;
    onSelect: (value: T) => void;
    options: readonly T[];
    selected: T[];
  } = $props();
</script>

<div aria-label={label} class="flex items-baseline gap-2" role="group">
  <span class="w-12 shrink-0 text-sm font-medium text-muted-foreground">{label}</span>
  <div class="flex flex-wrap gap-1.5">
    {#each options as option (option)}<Button
        aria-label={option === 'player_side_scheme' ? 'Player Side Scheme' : undefined}
        aria-pressed={selected.includes(option)}
        class="min-h-8 min-w-8 gap-1.5 px-2.5 py-1 text-sm pointer-coarse:min-h-11"
        variant="secondary"
        onclick={() => onSelect(option)}
      >
        {#if label === 'Origin' && option !== ''}<AspectMark aspect={String(option)} compact
          ></AspectMark>{/if}
        {typeof option === 'number'
          ? option === 5
            ? '5+'
            : option
          : option === 'player_side_scheme'
            ? 'PSS'
            : formatType(option) || 'All'}
      </Button>{/each}
  </div>
</div>
