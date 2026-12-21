import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { defaultFilters, filterBrowseCards } from '@/components/browse/filters';

import type { BrowseFilters } from '@/components/browse/filters';
import type { BrowseCard } from '@/lib/builder-data';

const PAGE = 60;

type ReturnState = { filters: BrowseFilters; top: number; visible: number };

export function useBrowse(cards: BrowseCard[], owned: Set<string>) {
  const [filters, setFilters] = useState(defaultFilters);
  const [visible, setVisible] = useState(PAGE);
  const [heroes, setHeroes] = useState<BrowseCard[]>();
  const [failed, setFailed] = useState(false);
  const focusNext = useRef<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const restore = useRef<number | null>(null);
  const pending = filters.includeHeroes && !heroes;

  useLayoutEffect(() => {
    const saved: ReturnState | undefined = history.state?.mcBrowse;
    if (!saved) return;
    restore.current = saved.top;
    setVisible(saved.visible);
    setFilters({ ...saved.filters, ownedOnly: owned.size > 0 && saved.filters.ownedOnly });
  }, [owned]);

  useLayoutEffect(() => {
    function save() {
      if (restore.current !== null) return;
      history.replaceState(
        { ...history.state, mcBrowse: { filters, visible, top: window.scrollY } },
        ''
      );
    }
    const timer = window.setTimeout(save, 200);
    document.addEventListener('scrollend', save);
    window.addEventListener('pagehide', save);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('scrollend', save);
      window.removeEventListener('pagehide', save);
    };
  }, [filters, visible]);

  useEffect(() => {
    if (!pending || failed) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const response = await fetch('/api/browse/heroes', { signal });
        if (!response.ok) throw new Error();
        const rows: BrowseCard[] = await response.json();
        if (!Array.isArray(rows) || rows.some((row) => !row.heroId || !Array.isArray(row.packs)))
          throw new Error();
        if (!signal.aborted) setHeroes(rows);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [failed, pending]);

  const filtered = useMemo(
    () => filterBrowseCards(cards, heroes, owned, filters),
    [cards, heroes, owned, filters]
  );

  useLayoutEffect(() => {
    if (focusNext.current !== null) {
      const tile = grid.current?.querySelectorAll<HTMLButtonElement>(
        'button[aria-haspopup="dialog"]'
      )[focusNext.current];
      tile?.focus({ preventScroll: true });
      tile?.scrollIntoView({ behavior: 'instant', block: 'center' });
      focusNext.current = null;
    }
  }, [visible]);

  useEffect(() => {
    if (restore.current === null || pending) return;
    const frame = requestAnimationFrame(() => {
      if (restore.current !== null) window.scrollTo({ behavior: 'instant', top: restore.current });
      restore.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [pending, filters, visible]);

  function append(keyboard: boolean) {
    restore.current = null;
    if (keyboard) focusNext.current = visible;
    setVisible(visible + PAGE);
  }

  function change(next: Partial<BrowseFilters>) {
    restore.current = null;
    if (next.includeHeroes === false) setFailed(false);
    setFilters({ ...filters, ...next });
    setVisible(PAGE);
  }

  const range =
    visible > PAGE && visible - PAGE < filtered.length
      ? `Showing cards ${visible - PAGE + 1} to ${Math.min(visible, filtered.length)} of ${filtered.length}.`
      : '';
  return {
    append,
    change,
    failed,
    filtered,
    filters,
    grid,
    heroes,
    pending,
    range,
    retry: () => setFailed(false),
    visible,
  };
}
