import { readFileSync } from 'node:fs';

import { compileModule } from 'svelte/compiler';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

import {
  deckNavigation,
  editDeck,
  sameDeck,
  writeOutcome,
} from '@/components/builder/useDeckBuilder';
import { ApiError } from '@/lib/clientFetch';
import { parseStrategy } from '@/lib/deckInput';
import { ROOM_CHANGED } from '@/lib/sessionConstants';

import type { Draft, SaveDeck } from '@/components/builder/useDeckBuilder';
import type { useDeckBuilder } from '@/components/builder/useDeckBuilder.svelte.ts';

type Builder = ReturnType<typeof useDeckBuilder>;
type Navigation = {
  cancel: () => void;
  shallow?: boolean;
  to: { url: URL };
  type: 'goto' | 'link' | 'popstate';
};
type Runtime = {
  effect_root: (run: () => void) => () => void;
  flush: () => void;
};

const disposals: (() => void)[] = [];
const initial: Draft = {
  aspects: ['Justice'],
  cards: [],
  description: null,
  name: 'Initial deck',
  sideboard: [],
  strategy: parseStrategy(),
};
let nativeBuilder: typeof useDeckBuilder;
let runtime: Runtime;
let navigate: (event: Navigation) => void;
const goto = vi.fn(
  async (
    _url: string,
    _options?: { refreshAll?: boolean; replace?: boolean; reset?: boolean }
  ) => {}
);

beforeAll(async () => {
  // Exercise the real compiled rune module without coupling the pure Vitest
  // suite to SvelteKit's virtual navigation modules or a browser DOM.
  const moduleName = 'svelte/internal/client';
  runtime = await import(moduleName);
  const source = readFileSync(new URL('./useDeckBuilder.svelte.ts', import.meta.url), 'utf8');
  const javascript = transpileModule(source, {
    compilerOptions: { module: ModuleKind.ESNext, target: ScriptTarget.ES2022 },
  }).outputText;
  const compiled = compileModule(javascript, {
    dev: false,
    filename: 'useDeckBuilder.svelte.js',
    generate: 'client',
  }).js.code;
  const evaluate = new Function(
    '$',
    'beforeNavigate',
    'goto',
    'deckNavigation',
    'editDeck',
    'sameDeck',
    'ApiError',
    'readDeck',
    'writeOutcome',
    compiled
      .replace(/^import .*?;\s*$/gm, '')
      .replace('export function useDeckBuilder', 'function useDeckBuilder') +
      '\nreturn useDeckBuilder;'
  );
  nativeBuilder = evaluate(
    runtime,
    (callback: typeof navigate) => {
      navigate = callback;
    },
    goto,
    deckNavigation,
    editDeck,
    sameDeck,
    ApiError,
    vi.fn(),
    writeOutcome
  );
});

afterEach(() => {
  for (const dispose of disposals.splice(0)) dispose();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function deferred() {
  let resolve!: (value: { deckId: string; version: string }) => void;
  let reject!: (cause: Error) => void;
  const promise = new Promise<{ deckId: string; version: string }>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, reject, resolve };
}

function mount(
  save: SaveDeck,
  deckId: string | null = 'deck',
  read = vi.fn(async (_id: string) => ({
    deckId: 'deck',
    draft: { ...initial, heroCardId: 'hero' },
    version: 'v1',
  })),
  sessionMode = false
) {
  vi.stubGlobal('window', new EventTarget());
  let builder!: Builder;
  disposals.push(
    runtime.effect_root(() => {
      builder = nativeBuilder(
        initial,
        () => 'hero',
        deckId ?? undefined,
        save,
        sessionMode,
        'v1',
        read
      );
    })
  );
  runtime.flush();
  return builder;
}

it('rejects edits through the entire delayed Save & switch navigation', async () => {
  vi.useFakeTimers();
  goto.mockImplementationOnce(() => new Promise((resolve) => setTimeout(resolve, 300)));
  const builder = mount(async () => ({ deckId: 'deck', version: 'v2' }));
  builder.dispatch({ type: 'name', name: 'Saved before switch' });
  navigate({
    cancel: vi.fn(),
    to: { url: new URL('https://example.test/build?seat=2') },
    type: 'link',
  });
  await builder.save();
  runtime.flush();
  expect(builder.saving).toBe(true);
  builder.dispatch({ type: 'name', name: 'Must not be lost' });
  builder.dispatch({ type: 'quantity', target: 'cards', cardId: 'a', delta: 1, max: 3 });
  builder.switchPick({ ...initial, name: 'Other pick', heroCardId: 'other' });
  expect(builder.draft.name).toBe('Saved before switch');
  expect(builder.draft.cards).toEqual([]);
  await vi.advanceTimersByTimeAsync(299);
  expect(builder.saving).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(builder.saving).toBe(false);
  builder.dispatch({ type: 'name', name: 'Editable again' });
  expect(builder.draft.name).toBe('Editable again');
});

it('reconciles committed B after a lost response and saves current A with actual v2', async () => {
  const pending = deferred();
  const read = vi.fn(async () => ({
    deckId: 'deck',
    draft: { ...initial, name: 'B', heroCardId: 'hero' },
    version: 'v2',
  }));
  const save = vi
    .fn<SaveDeck>()
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce({ deckId: 'deck', version: 'v3' });
  const builder = mount(save, 'deck', read);
  builder.dispatch({ type: 'name', name: 'B' });
  const request = builder.save('auto');
  builder.dispatch({ type: 'name', name: initial.name });
  pending.reject(new TypeError('Response lost'));
  expect(await request).toBe(false);
  runtime.flush();
  expect(builder.dirty).toBe(true);
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  expect(await builder.save()).toBe(true);
  expect(read).toHaveBeenCalledExactlyOnceWith('deck');
  expect(save).toHaveBeenLastCalledWith({ ...initial, heroCardId: 'hero' }, 'deck', 'v2', false);
  expect(builder.draft).toEqual(initial);
  expect(builder.dirty).toBe(false);
});

it('never overwrites an unknown external version while reconciling', async () => {
  const read = vi.fn(async () => ({
    deckId: 'deck',
    draft: { ...initial, name: 'External', heroCardId: 'hero' },
    version: 'external',
  }));
  const save = vi.fn<SaveDeck>().mockRejectedValue(new Error('Response lost'));
  const builder = mount(save, 'deck', read);
  builder.dispatch({ type: 'name', name: 'B' });
  await builder.save('auto');
  builder.dispatch({ type: 'name', name: initial.name });
  expect(await builder.save()).toBe(false);
  expect(builder.conflict).toBe(true);
  expect(builder.error).toMatchObject({ status: 409 });
  expect(builder.draft).toEqual(initial);
  expect(builder.dirty).toBe(true);
  expect(await builder.save()).toBe(false);
  expect(save).toHaveBeenCalledTimes(1);
});

it('retains uncertainty and unload guards when reconciliation reads fail', async () => {
  const read = vi.fn().mockRejectedValue(new Error('Read unavailable'));
  const save = vi.fn<SaveDeck>().mockRejectedValue(new ApiError(503, 'Response lost'));
  const builder = mount(save, 'deck', read);
  builder.dispatch({ type: 'name', name: 'B' });
  await builder.save('auto');
  builder.dispatch({ type: 'name', name: initial.name });
  expect(await builder.save()).toBe(false);
  runtime.flush();
  expect(builder.dirty).toBe(true);
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  const cancel = vi.fn();
  navigate({ cancel, to: { url: new URL('https://example.test/decks') }, type: 'link' });
  expect(cancel).toHaveBeenCalledOnce();
  expect(await builder.save()).toBe(false);
  expect(read).toHaveBeenCalledTimes(2);
  expect(save).toHaveBeenCalledTimes(1);
});

it('skips a pointless write when the committed deck is already what the editor shows', async () => {
  const read = vi.fn(async () => ({
    deckId: 'deck',
    draft: { ...initial, name: 'B', heroCardId: 'hero' },
    version: 'v2',
  }));
  const save = vi.fn<SaveDeck>().mockRejectedValue(new TypeError('Response lost'));
  const builder = mount(save, 'deck', read);
  builder.dispatch({ type: 'name', name: 'B' });
  expect(await builder.save('auto')).toBe(false);
  runtime.flush();
  expect(builder.dirty).toBe(true);
  expect(await builder.save()).toBe(true);
  expect(save).toHaveBeenCalledTimes(1);
  expect(builder.version).toBe('v2');
  expect(builder.dirty).toBe(false);
});

it('retries the current draft when the stored version is unchanged', async () => {
  const read = vi.fn(async () => ({
    deckId: 'deck',
    draft: { ...initial, heroCardId: 'hero' },
    version: 'v1',
  }));
  const save = vi
    .fn<SaveDeck>()
    .mockRejectedValueOnce(new ApiError(503, 'Unavailable'))
    .mockResolvedValueOnce({ deckId: 'deck', version: 'v2' });
  const builder = mount(save, 'deck', read);
  builder.dispatch({ type: 'name', name: 'B' });
  expect(await builder.save()).toBe(false);
  builder.dispatch({ type: 'name', name: 'C' });
  expect(await builder.save()).toBe(true);
  expect(save).toHaveBeenLastCalledWith(
    { ...initial, heroCardId: 'hero', name: 'C' },
    'deck',
    'v1',
    false
  );
  expect(builder.dirty).toBe(false);
});

it('protects the revert if the uncertain write commits after the recovery read', async () => {
  const save = vi
    .fn<SaveDeck>()
    .mockRejectedValueOnce(new TypeError('Connection lost'))
    .mockRejectedValueOnce(new ApiError(409, 'The pending save landed first.'));
  const builder = mount(save);
  builder.dispatch({ type: 'name', name: 'B' });
  const request = builder.save('auto');
  builder.dispatch({ type: 'name', name: initial.name });
  await request;
  expect(await builder.save()).toBe(false);
  expect(save).toHaveBeenLastCalledWith({ ...initial, heroCardId: 'hero' }, 'deck', 'v1', false);
  expect(builder.dirty).toBe(true);
  expect(builder.conflict).toBe(true);
});

it('lets a lost first personal save be retried after one warning instead of trapping the draft', async () => {
  const save = vi
    .fn<SaveDeck>()
    .mockRejectedValueOnce(new Error('Response lost'))
    .mockResolvedValueOnce({ deckId: 'created', version: 'v1' });
  const builder = mount(save, null);
  expect(await builder.save()).toBe(false);
  runtime.flush();
  expect(builder.dirty).toBe(true);
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  expect(await builder.save()).toBe(false);
  expect(builder.error?.message).toMatch(/may have created a deck/);
  expect(save).toHaveBeenCalledTimes(1);
  expect(await builder.save()).toBe(true);
  expect(save).toHaveBeenCalledTimes(2);
  expect(builder.id).toBe('created');
  expect(builder.dirty).toBe(false);
});

it('retries a lost first room save at once because the room rejects a second creation', async () => {
  const save = vi
    .fn<SaveDeck>()
    .mockRejectedValueOnce(new Error('Response lost'))
    .mockResolvedValueOnce({ deckId: 'created', version: 'v1' });
  const builder = mount(save, null, undefined, true);
  expect(await builder.save()).toBe(false);
  expect(await builder.save()).toBe(true);
  expect(save).toHaveBeenCalledTimes(2);
  expect(builder.dirty).toBe(false);
});

it('keeps the draft editable and savable when only the room moved under a save', async () => {
  const save = vi
    .fn<SaveDeck>()
    .mockRejectedValueOnce(new ApiError(409, 'The room changed.', ROOM_CHANGED))
    .mockResolvedValueOnce({ deckId: 'deck', version: 'v2' });
  const builder = mount(save, 'deck', undefined, true);
  builder.dispatch({ type: 'name', name: 'Keep my work' });
  expect(await builder.save('auto')).toBe(false);
  runtime.flush();
  expect(builder.conflict).toBe(false);
  expect(builder.failedCurrent).toBe(true);
  expect(builder.dirty).toBe(true);
  expect(await builder.save()).toBe(true);
  expect(save).toHaveBeenLastCalledWith(
    { ...initial, heroCardId: 'hero', name: 'Keep my work' },
    'deck',
    'v1',
    false
  );
  expect(builder.version).toBe('v2');
});

it('still locks the editor on a genuine conflict with the stored deck', async () => {
  const save = vi
    .fn<SaveDeck>()
    .mockRejectedValue(new ApiError(409, 'This deck changed elsewhere.'));
  const builder = mount(save, 'deck', undefined, true);
  builder.dispatch({ type: 'name', name: 'Keep my work' });
  expect(await builder.save('auto')).toBe(false);
  expect(builder.conflict).toBe(true);
  expect(await builder.save()).toBe(false);
  expect(save).toHaveBeenCalledTimes(1);
});

it('joins in-flight writes and leaves edits made during an autosave dirty', async () => {
  const pending = deferred();
  const save = vi.fn<SaveDeck>(() => pending.promise);
  const builder = mount(save);
  builder.dispatch({ type: 'name', name: 'First edit' });
  const request = builder.save('auto');
  builder.dispatch({ type: 'name', name: 'Second edit' });
  expect(builder.save()).toBe(request);
  pending.resolve({ deckId: 'deck', version: 'v2' });
  expect(await request).toBe(true);
  runtime.flush();
  expect(save).toHaveBeenCalledExactlyOnceWith(
    { ...initial, heroCardId: 'hero', name: 'First edit' },
    'deck',
    'v1',
    false
  );
  expect(builder.draft.name).toBe('Second edit');
  expect(builder.dirty).toBe(true);
  expect(builder.version).toBe('v2');
  expect(builder.pending).toBeNull();
});

it('retains failed drafts and never overwrites a conflicting server version', async () => {
  const save = vi.fn<SaveDeck>().mockRejectedValue(new ApiError(412, 'Newer version exists.'));
  const builder = mount(save);
  builder.dispatch({ type: 'name', name: 'Keep my work' });
  expect(await builder.save()).toBe(false);
  expect(builder.failedCurrent).toBe(true);
  expect(builder.conflict).toBe(true);
  builder.dispatch({ type: 'name', name: 'Keep this too' });
  expect(builder.failedCurrent).toBe(false);
  expect(await builder.save()).toBe(false);
  expect(save).toHaveBeenCalledTimes(1);
  expect(builder.draft.name).toBe('Keep this too');
  expect(builder.version).toBe('v1');
});

it('guards browser-history navigation and follows it only after the current draft is saved', async () => {
  const pending = deferred();
  const builder = mount(() => pending.promise);
  builder.dispatch({ type: 'name', name: '  Trim on save  ' });
  const cancel = vi.fn();
  navigate({ cancel, to: { url: new URL('https://example.test/decks') }, type: 'popstate' });
  expect(cancel).toHaveBeenCalledOnce();
  expect(builder.leaveUrl).toBe('https://example.test/decks');
  const request = builder.save();
  runtime.flush();
  expect(goto).not.toHaveBeenCalled();
  pending.resolve({ deckId: 'deck', version: 'v2' });
  await request;
  runtime.flush();
  expect(builder.draft.name).toBe('Trim on save');
  expect(builder.dirty).toBe(false);
  expect(goto).toHaveBeenCalledExactlyOnceWith('https://example.test/decks');
});

it('keeps history navigation blocked when the draft changes during the joined save', async () => {
  const pending = deferred();
  const builder = mount(() => pending.promise);
  builder.dispatch({ type: 'name', name: 'Before save' });
  const request = builder.save('auto');
  navigate({ cancel: vi.fn(), to: { url: new URL('https://example.test/build') }, type: 'link' });
  builder.dispatch({ type: 'name', name: 'After save started' });
  pending.resolve({ deckId: 'deck', version: 'v2' });
  await request;
  runtime.flush();
  expect(goto).not.toHaveBeenCalled();
  expect(builder.leaveUrl).toBe('https://example.test/build');
  expect(builder.dirty).toBe(true);
  builder.leave();
  expect(goto).toHaveBeenCalledExactlyOnceWith('https://example.test/build');
});

it('commits a real saved-deck history entry before following Save & view', async () => {
  const pending = deferred();
  const builder = mount(() => pending.promise, null);
  const cancel = vi.fn();
  goto.mockImplementationOnce(async (url) => {
    navigate({ cancel, to: { url: new URL(url, 'https://example.test') }, type: 'goto' });
  });
  const request = builder.save('view');
  expect(goto).not.toHaveBeenCalled();
  pending.resolve({ deckId: 'new deck', version: 'v2' });
  expect(await request).toBe(true);
  runtime.flush();
  expect(cancel).not.toHaveBeenCalled();
  expect(goto).toHaveBeenNthCalledWith(1, '/build?deck=new%20deck', {
    replace: true,
    reset: false,
  });
  expect(goto).toHaveBeenNthCalledWith(2, '/decks/new%20deck');
  expect(builder.id).toBe('new deck');
});

it('still guards a dirty draft when Back targets a shallow history entry', () => {
  const builder = mount(vi.fn<SaveDeck>());
  builder.dispatch({ type: 'name', name: 'Important edits' });
  const cancel = vi.fn();
  const url = new URL('https://example.test/build?deck=previous');
  navigate({ cancel, shallow: true, to: { url }, type: 'popstate' });
  expect(cancel).toHaveBeenCalledOnce();
  expect(builder.leaveUrl).toBe(url.href);
});

it('reloads the editor data after an import replaces the current deck at the same URL', async () => {
  const save = vi.fn<SaveDeck>();
  const builder = mount(save);
  builder.dispatch({ type: 'name', name: 'Discarded by the confirmed import' });
  await builder.leave('/build?deck=deck');
  expect(goto).toHaveBeenCalledExactlyOnceWith('/build?deck=deck', { refreshAll: true });
  expect(save).not.toHaveBeenCalled();
});

it('protects document unloads while dirty and removes that protection after saving', async () => {
  const builder = mount(async () => ({ deckId: 'deck', version: 'v2' }));
  builder.dispatch({ type: 'name', name: 'Pending work' });
  runtime.flush();
  const dirtyUnload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(dirtyUnload);
  expect(dirtyUnload.defaultPrevented).toBe(true);
  await builder.save();
  runtime.flush();
  const savedUnload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(savedUnload);
  expect(savedUnload.defaultPrevented).toBe(false);
});
