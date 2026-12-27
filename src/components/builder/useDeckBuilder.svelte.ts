import {
  deckNavigation,
  editDeck,
  readDeck,
  sameDeck,
  writeOutcome,
} from '@/components/builder/useDeckBuilder';
import { ApiError } from '@/lib/clientFetch';

import type { Draft, ReadDeck, SaveDeck, Target } from '@/components/builder/useDeckBuilder';
import type { PickChange } from '@/lib/changePick';

import { beforeNavigate, goto } from '$app/navigation';

type Destination = { url: string } | 'view' | null;

export function useDeckBuilder(
  initial: Draft,
  getHeroId: () => string,
  deckId: string | undefined,
  onSave: SaveDeck,
  sessionMode = false,
  initialVersion?: string,
  onRead: ReadDeck = readDeck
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
  let leaving = $state(false);
  // A write that may have committed even though no success reached the editor. It keeps
  // the editor dirty until the stored deck is read back; see `persist`.
  let uncertain = $state.raw<{
    draft: Draft & { heroCardId: string };
    id?: string;
    version?: string;
    warned?: boolean;
  } | null>(null);
  let savedUrl: string | undefined;
  const dirty = $derived(!!uncertain || getHeroId() !== savedHeroId || !sameDeck(draft, saved));
  const navigation = $derived(
    deckNavigation(destination, {
      dirty,
      error: failure?.error,
      id,
      pending: !!pending,
    })
  );
  const dispatch = (action: Parameters<typeof editDeck>[1]) => {
    if (leaving) return;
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
    if (!dirty && !pending) return;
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
    if (!url || inFlight || leaving) return;
    // Replacing a deck or changing a seat's pick can keep the exact same URL.
    await follow(url, importedUrl !== undefined);
  }

  async function persist(afterSave?: 'view' | 'auto') {
    pending = afterSave === 'auto' ? 'auto' : 'manual';
    failure = null;
    // Keep the exact immutable snapshot. Edits made while the request is in flight
    // must remain dirty and must never be treated as part of this save.
    let original = draft;
    let heroId = getHeroId();
    const previousId = id;
    let attempted: typeof uncertain = null;
    try {
      if (uncertain) {
        const { id: sentId, warned } = uncertain;
        if (!sentId) {
          // A first save has no ID to read back. A room rejects a second creation for the
          // same seat, but a personal save has no such guard, so warn once and then let
          // the next Save through; otherwise an offline user could never save again.
          if (!sessionMode && !warned) {
            uncertain = { ...uncertain, warned: true };
            throw new Error(
              'The first save may have created a deck. Check your deck library, then save again to create it anyway.'
            );
          }
        } else {
          const stored = await onRead(sentId);
          const outcome = writeOutcome(stored, uncertain);
          if (outcome === 'other') {
            throw new ApiError(
              409,
              'A newer deck exists. Your changes are still here; reload before saving.'
            );
          }
          // The user can keep editing while the recovery read is in flight.
          original = draft;
          heroId = getHeroId();
          if (outcome === 'committed') {
            version = stored.version;
            saved = stored.draft;
            savedHeroId = stored.draft.heroCardId;
            uncertain = null;
            if (heroId === savedHeroId && sameDeck(original, saved)) return true;
          }
          // An unchanged version doesn't rule out a pending commit. Even a revert
          // must win the version check before we can stop guarding the draft.
        }
      }
      const snapshot = { ...original, name: original.name.trim() };
      attempted = { draft: { ...snapshot, heroCardId: heroId }, id, version };
      const result = await onSave(attempted.draft, id, version, heroId !== savedHeroId);
      if (!result?.deckId || !result.version) throw new Error('Save not confirmed.');
      attempted = null;
      uncertain = null;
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
      // Only a confirmed client rejection proves that the write did not happen.
      // Network failures, server failures and malformed successes may have committed.
      if (attempted && !(cause instanceof ApiError && cause.status >= 400 && cause.status < 500)) {
        uncertain = attempted;
      }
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
    if (navigation.conflict || leaving) return Promise.resolve(false);
    if (afterSave === 'view') destination = 'view';
    inFlight = persist(afterSave).finally(() => {
      inFlight = null;
      pending = null;
    });
    return inFlight;
  }

  function switchPick(pick: PickChange) {
    if (leaving) return;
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
      return pending === 'manual' || leaving;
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
