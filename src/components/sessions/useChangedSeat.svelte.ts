import { untrack } from 'svelte';

import { changedSeat } from '@/components/sessions/useChangedSeat';

import type { LobbySnapshot } from '@/lib/sessions';

export function useChangedSeat(session: () => LobbySnapshot | undefined) {
  let previous = untrack(session);
  let highlight = $state<{ id: string }>();
  $effect(() => {
    const current = session();
    const id = previous && current && changedSeat(previous, current);
    previous = current;
    if (id) highlight = { id };
  });
  $effect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => {
      highlight = undefined;
    }, 1500);
    return () => window.clearTimeout(timer);
  });
  return {
    get id() {
      return highlight?.id;
    },
  };
}
