import { deckNavigation, editDeck, sameDeck } from '@/components/builder/useDeckBuilder';

import type { Draft, SaveDeck, Target } from '@/components/builder/useDeckBuilder';
import type { PickChange } from '@/lib/changePick';

import { beforeNavigate, goto } from '$app/navigation';

type Destination = { url: string } | 'view' | null;

export function useDeckBuilder(
  initial: Draft,
  getHeroId: () => string,
  deckId: string | undefined,
  onSave: SaveDeck,
  sessionMode = false,
  initialVersion?: string
) {
  let draft = $state.raw(initial);
  let saved = $state.raw(initial);
  let savedHeroId = $state(getHeroId());
  let version = $state(initialVersion);
  let id = $state(deckId);
  let target = $state<Target>('cards');
  let pending = $state<'manual' | 'auto' | null>(null);
  let failure = $state.raw<{ draft: Draft; error: Error } | null>(null);
  let inFlight: Promise<boolean> | null = null;
  let destination = $state<Destination>(null);
  let leaving = false;
  let savedUrl: string | undefined;
  const dirty = $derived(getHeroId() !== savedHeroId || !sameDeck(draft, saved));
  const navigation = $derived(
    deckNavigation(destination, {
      dirty,
      error: failure?.error,
      id,
      pending: !!pending,
    })
  );
  const dispatch = (action: Parameters<typeof editDeck>[1]) => {
    draft = editDeck(draft, action);
  };

  beforeNavigate((navigation) => {
    if (leaving || (!dirty && !pending) || navigation.willUnload) return;
    const url = navigation.to?.url;
    if (navigation.type === 'goto' && url && url.pathname + url.search === savedUrl) return;
    navigation.cancel();
    if (url) destination = { url: url.href };
  });

  $effect(() => {
    if (!dirty && !pending) {
      leaving = false;
      return;
    }
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving) return;
      event.preventDefault();
      event.returnValue = true;
    };
    const restore = () => {
      leaving = false;
      destination = null;
    };
    window.addEventListener('pageshow', restore);
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  });

  $effect(() => {
    const url = navigation.followUrl;
    if (!url || leaving) return;
    destination = null;
    void follow(url);
  });

  async function follow(url: string, refresh = false) {
    leaving = true;
    try {
      if (refresh) await goto(url, { refreshAll: true });
      else await goto(url);
    } finally {
      leaving = false;
    }
  }

  async function leave(importedUrl?: string) {
    const url = importedUrl ?? navigation.leaveUrl;
    if (!url || inFlight) return;
    // Replacing a deck or changing a seat's pick can keep the exact same URL.
    await follow(url, importedUrl !== undefined);
  }

  async function persist(afterSave?: 'view' | 'auto') {
    pending = afterSave === 'auto' ? 'auto' : 'manual';
    failure = null;
    // Keep the exact immutable snapshot. Edits made while the request is in flight
    // must remain dirty and must never be treated as part of this save.
    const original = draft;
    const heroId = getHeroId();
    const previousId = id;
    const snapshot = { ...original, name: original.name.trim() };
    try {
      const result = await onSave(
        { ...snapshot, heroCardId: heroId },
        id,
        version,
        heroId !== savedHeroId
      );
      id = result.deckId;
      version = result.version;
      savedHeroId = heroId;
      saved = afterSave === 'auto' ? original : snapshot;
      if (afterSave !== 'auto') dispatch({ type: 'trim-name', snapshot: original });
      if (!previousId && !sessionMode) {
        // A shallow entry would reload the original ?hero= URL on Back.
        savedUrl = `/build?deck=${encodeURIComponent(result.deckId)}`;
        try {
          await goto(savedUrl, { replace: true, reset: false });
        } finally {
          savedUrl = undefined;
        }
      }
      return true;
    } catch (cause) {
      if (destination === 'view') destination = null;
      failure = {
        draft: original,
        error: cause instanceof Error ? cause : new Error('Save not confirmed.'),
      };
      return false;
    }
  }

  function save(afterSave?: 'view' | 'auto') {
    if (inFlight) return inFlight;
    if (navigation.conflict) return Promise.resolve(false);
    if (afterSave === 'view') destination = 'view';
    inFlight = persist(afterSave).finally(() => {
      inFlight = null;
      pending = null;
    });
    return inFlight;
  }

  function switchPick(pick: PickChange) {
    dispatch({ type: 'switch', pick });
    if (!navigation.conflict) failure = null;
    target = 'cards';
  }

  return {
    cancelLeave: () => {
      destination = null;
    },
    get conflict() {
      return navigation.conflict;
    },
    get dirty() {
      return dirty;
    },
    dispatch,
    get draft() {
      return draft;
    },
    get error() {
      return failure?.error ?? null;
    },
    get failedCurrent() {
      return failure?.draft === draft;
    },
    get id() {
      return id;
    },
    leave,
    get leaveUrl() {
      return navigation.leaveUrl;
    },
    get pending() {
      return pending;
    },
    save,
    get saving() {
      return pending === 'manual';
    },
    setTarget: (value: Target) => {
      target = value;
    },
    switchPick,
    get target() {
      return target;
    },
    get version() {
      return version;
    },
  };
}
