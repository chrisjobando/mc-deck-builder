import { expect, it, vi } from 'vitest';

import { EMPTY_RECOMMENDATIONS, recommendationContext } from '@/lib/recommendationContext';
import { loadRecommendationData } from '@/lib/recommendationData';
import { GET } from '@/pages/api/builder/recommendations';

import type { APIContext } from 'astro';

import type { BuilderCard } from '@/lib/builder-data';

const { encounter, history } = vi.hoisted(() => ({ encounter: vi.fn(), history: vi.fn() }));
vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ id: 'viewer' }) }));
vi.mock('@/lib/db', () => ({
  prisma: { encounterCard: { findMany: encounter }, gamePlayer: { findMany: history } },
}));

function card(text: string, id = 'pick') {
  return { allIds: [id], id, text, traits: null, type: 'event' } as BuilderCard;
}

const damage = card('Deal 4 damage to an enemy.');
const defense = card('Prevent 2 damage.');

async function read(query = '', viewer = 'viewer') {
  const url = new URL(`https://example.test/api/builder/recommendations${query}`);
  const request = new Request(url, { headers: { 'X-Builder-Viewer': viewer } });
  return GET({ request, url } as APIContext);
}

const seats = [{ id: 'me', cards: [] }];
const thwart = card('Remove 2 threat from a scheme.');

it('combines only selected sets and recognizes printed villain keywords, not mentions or minions', async () => {
  const base = { setType: 'villain', type: 'villain', quantity: 1, attack: 2 };
  encounter.mockResolvedValue([
    { ...base, setCode: 'a', setName: 'Alpha', text: 'While ready, Alpha gains Stalwart.' },
    { ...base, setCode: 'b', setName: 'Beta', text: 'Toughness. <b>Stalwart</b>.' },
    { ...base, setCode: 'b', setName: 'Beta', attack: 1 },
    {
      setType: 'modular',
      setCode: 'm',
      setName: 'Mob',
      type: 'minion',
      quantity: 5,
      text: 'Stalwart.',
    },
    {
      setType: 'scenario',
      setCode: 'standard_ii',
      type: 'treachery',
      quantity: 2,
      text: '<b>When Revealed:</b> The villain attacks you.',
    },
    { setType: 'scenario', setCode: 'expert', type: 'side_scheme', quantity: 1 },
  ]);
  history.mockResolvedValue([]);
  const data = await loadRecommendationData('viewer');
  expect(data.villains).toEqual([
    { code: 'a', name: 'Alpha' },
    { code: 'b', name: 'Beta' },
  ]);
  expect(JSON.stringify(data)).not.toContain('When Revealed');
  const plain = recommendationContext(data, seats, 'a', []);
  const setup = recommendationContext(data, seats, 'a', ['m', 'm', 'standard_ii', 'expert']);
  const minions = card('Defeat a minion.');
  expect(plain.adjust('me', minions).bonus).toBe(0);
  expect(setup.adjust('me', minions).bonus).toBeGreaterThan(0);
  expect(setup.adjust('me', defense).bonus).toBeGreaterThan(plain.adjust('me', defense).bonus);
  expect(setup.adjust('me', thwart).bonus).toBeGreaterThan(plain.adjust('me', thwart).bonus);
  expect(setup.insights.join(' ')).toContain('Alpha + Mob + Standard II + Expert');
  expect(setup.insights.join(' ')).not.toContain('Stalwart');
  const beta = recommendationContext(data, seats, 'b', []);
  expect(beta.adjust('me', defense).bonus).toBe(plain.adjust('me', defense).bonus);
  expect(beta.adjust('me', card('Action: Stun the villain.')).bonus).toBeLessThan(0);
  expect(beta.adjust('me', card('Confuse an enemy.')).bonus).toBeLessThan(0);
  expect(
    beta.adjust('me', card('Remove a stun status card from your hero.')).reasons.join(' ')
  ).not.toContain('Stalwart');
  const group = recommendationContext(data, [...seats, { id: 'peer', cards: [] }], 'b', []);
  expect(group.adjust('me', defense).bonus).toBeLessThan(beta.adjust('me', defense).bonus);
});

it('recognizes generated minions and uses the selected difficulty when its set is not synced', async () => {
  vi.resetModules();
  const { loadRecommendationData: load } = await import('@/lib/recommendationData');
  encounter.mockResolvedValue([
    {
      setType: 'villain',
      setCode: 'swarm',
      setName: 'Swarm',
      type: 'villain',
      attack: 2,
      quantity: 1,
    },
    {
      setType: 'villain',
      setCode: 'swarm',
      type: 'treachery',
      quantity: 3,
      text: 'Put a card into play engaged with you as a [[Drone]] minion.',
    },
  ]);
  const data = await load('');
  const standard = recommendationContext(data, seats, 'swarm', ['standard']);
  const expert = recommendationContext(data, seats, 'swarm', ['standard', 'expert_ii']);
  expect(standard.insights.join(' ')).toContain('minion control');
  expect(expert.insights.join(' ')).toContain('Expert II');
  expect(expert.adjust('me', defense).bonus).toBeGreaterThan(standard.adjust('me', defense).bonus);
});

it('rewards uncovered team roles, counts repeated signatures and revises coverage as decks change', () => {
  const kit = { ...damage, heroId: 'hero' };
  const me = { id: 'me', cards: [kit, kit, kit, ...Array<BuilderCard>(7).fill(defense)] };
  const team = (cards: BuilderCard[]) =>
    recommendationContext(EMPTY_RECOMMENDATIONS, [me, { id: 'peer', cards }], null, []);
  const short = team([defense]);
  expect(short.insights.join(' ')).toContain('light on thwart');
  expect(short.adjust('me', thwart).bonus).toBeGreaterThan(short.adjust('me', damage).bonus);
  expect(short.adjust('me', thwart).reasons.join(' ')).toContain('teammates’ defense');
  expect(team([thwart]).adjust('me', thwart).bonus).toBe(0);
  expect(recommendationContext(EMPTY_RECOMMENDATIONS, [me], null, []).insights).toEqual([]);
});

it('shares catalog reads but learns only repeat, non-signature choices for the current viewer', async () => {
  vi.resetModules();
  const { loadRecommendationData: load } = await import('@/lib/recommendationData');
  const pick = { cardId: 'old-print', quantity: 3, signature: false, name: 'Private choice' };
  const kit = { ...pick, signature: true, cardId: 'mandatory' };
  history
    .mockResolvedValueOnce([
      { cards: [kit, pick, { ...pick, cardId: 'one-off' }] },
      { cards: [kit, pick] },
      { cards: [kit] },
      { cards: [{ cardId: 'bad' }] },
    ])
    .mockResolvedValueOnce([]);
  encounter.mockResolvedValue([]);
  encounter.mockClear();
  const [mine, other] = await Promise.all([load('a'), load('b')]);
  expect(encounter).toHaveBeenCalledTimes(1);
  expect(history).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { userId: 'a', deckId: { not: null } },
      select: { cards: true },
    })
  );
  expect(mine.preferences).toEqual({ 'old-print': 2 / 8 });
  expect(JSON.stringify(mine)).not.toContain('Private choice');
  expect(other.preferences).toEqual({});
  const { adjust } = recommendationContext(mine, seats, null, []);
  const candidate = { ...damage, allIds: ['pick', 'old-print'] };
  expect(adjust('me', candidate)).toEqual({ bonus: 0, reasons: [] });
  const learned = adjust('me', candidate, {}).bonus;
  expect(learned).toBeGreaterThan(0);
  expect(learned).toBeLessThan(0.02);
  expect(adjust('me', candidate, { pick: -1 }).bonus).toBeLessThan(0);
  expect(adjust('me', candidate, { pick: 1 }).bonus).toBeGreaterThan(learned);
  expect(adjust('me', candidate, { pick: 99999 }).bonus).toBeLessThan(0.1);
  expect(adjust('me', candidate, { pick: NaN }).bonus).toBe(learned);
});

it('loads the team catalog without history and requests only the authenticated viewer’s picks on demand', async () => {
  encounter
    .mockClear()
    .mockResolvedValue([
      { setType: 'villain', setCode: 'a', setName: 'Alpha', type: 'villain', quantity: 1 },
    ]);
  const cards = [{ cardId: 'repeat', quantity: 1, signature: false, name: 'Private choice' }];
  history.mockClear().mockResolvedValue([{ cards }, { cards }]);
  const team = await read('?view=team');
  expect(team.headers.get('Cache-Control')).toBe('private, no-store');
  expect(await team.json()).toMatchObject({ preferences: {}, villains: [{ code: 'a' }] });
  expect(history).not.toHaveBeenCalled();
  expect((await read('?view=preferences', 'previous-viewer')).status).toBe(409);
  expect(history).not.toHaveBeenCalled();
  const personal = await read('?view=preferences&userId=other');
  expect(personal.headers.get('Cache-Control')).toBe('private, no-store');
  expect(await personal.json()).toEqual({ preferences: { repeat: 2 / 8 }, sets: {}, villains: [] });
  expect(history).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      where: { userId: 'viewer', deckId: { not: null } },
    })
  );
  expect(encounter).toHaveBeenCalledTimes(1);
});

it('returns a private, retryable failure and does not pin stale catalog reads', async () => {
  history.mockResolvedValue([]);
  encounter.mockRejectedValueOnce(new Error('sensitive backend detail')).mockResolvedValueOnce([]);
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const failed = await read();
    expect(failed.status).toBe(503);
    expect(failed.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await failed.text()).not.toContain('sensitive backend detail');
    expect(log).toHaveBeenCalledExactlyOnceWith('Recommendation read failed:', 'Error');
  } finally {
    log.mockRestore();
  }
  expect(await (await read()).json()).toEqual(EMPTY_RECOMMENDATIONS);
  encounter.mockResolvedValueOnce([
    { setType: 'villain', setCode: 'b', setName: 'Beta', type: 'villain', quantity: 1 },
  ]);
  expect(await (await read()).json()).toMatchObject({ villains: [{ code: 'b' }] });
});
