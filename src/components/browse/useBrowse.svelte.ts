import { onMount, tick } from 'svelte';

import { defaultFilters, filterBrowseCards } from '@/components/browse/filters';

import type { BrowseFilters } from '@/components/browse/filters';
import type { BrowseCard } from '@/lib/builder-data';

import { snapshot } from '$app/navigation';

const PAGE = 60;

type ReturnState = { filters: BrowseFilters; top: number; visible: number };

export function useBrowse(cards: () => BrowseCard[], owned: () => Set<string>) {
  let filters = $state(defaultFilters());
  let visible = $state(PAGE);
  let heroes = $state<BrowseCard[]>();
  let failed = $state(false);
  let grid = $state<HTMLDivElement>();
  let mounted = $state(false);
  let restore = $state<number | null>(null);
  const pending = $derived(filters.includeHeroes && !heroes);
  const filtered = $derived(filterBrowseCards(cards(), heroes, owned(), filters));
  const range = $derived(
    visible > PAGE && visible - PAGE < filtered.length
      ? `Showing cards ${visible - PAGE + 1} to ${Math.min(visible, filtered.length)} of ${filtered.length}.`
      : ''
  );
  snapshot<ReturnState>({
    id: 'mc-browse',
    capture: () => ({ filters: $state.snapshot(filters), visible, top: window.scrollY }),
    restore: (saved) => {
      restore = saved.top;
      visible = saved.visible;
      filters = { ...saved.filters, ownedOnly: owned().size > 0 && saved.filters.ownedOnly };
    },
    reset: () => {
      restore = null;
      visible = PAGE;
      filters = defaultFilters();
    },
  });

  onMount(() => {
    mounted = true;
  });
  $effect(() => {
    if (!pending || failed) return;
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      try {
        const response = await fetch('/api/browse/heroes', { signal });
        if (!response.ok) throw new Error();
        const rows: BrowseCard[] = await response.json();
        if (!Array.isArray(rows) || rows.some((row) => !row.heroId || !Array.isArray(row.packs)))
          throw new Error();
        if (!signal.aborted) heroes = rows;
      } catch {
        if (!signal.aborted) failed = true;
      }
    })();
    return () => controller.abort();
  });
  $effect(() => {
    if (restore === null || pending || !mounted) return;
    const top = restore;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ behavior: 'instant', top });
      restore = null;
    });
    return () => cancelAnimationFrame(frame);
  });
  async function append(keyboard: boolean) {
    restore = null;
    const index = visible;
    visible += PAGE;
    if (keyboard) {
      await tick();
      const tile = grid?.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]')[
        index
      ];
      tile?.focus({ preventScroll: true });
      tile?.scrollIntoView({ behavior: 'instant', block: 'center' });
    }
  }
  function change(next: Partial<BrowseFilters>) {
    restore = null;
    if (next.includeHeroes === false) failed = false;
    filters = { ...filters, ...next };
    visible = PAGE;
  }
  return {
    append,
    change,
    get failed() {
      return failed;
    },
    get filtered() {
      return filtered;
    },
    get filters() {
      return filters;
    },
    get grid() {
      return grid;
    },
    set grid(value: HTMLDivElement | undefined) {
      grid = value;
    },
    get heroes() {
      return heroes;
    },
    get pending() {
      return pending;
    },
    get range() {
      return range;
    },
    retry: () => {
      failed = false;
    },
    get visible() {
      return visible;
    },
  };
}
