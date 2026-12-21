import { compareCardNames } from '@/lib/cardFormatting';
import { cardRoles, createRanker, ROLES, similarity } from '@/lib/cardIntelligence';
import { countOwned } from '@/lib/cardPool';
import { createDeckCatalog } from '@/lib/deckInput';
import { consolidateCards, isCardLegalForDeck, MAX_DECK_SIZE, validateDeck } from '@/lib/deckRules';
import { recommendationContext } from '@/lib/recommendationContext';
import { sharedCopies } from '@/lib/sessionBuild';
import { applySwaps, optimizeTeam, playableFor } from '@/lib/teamOptimizer';

import type { SuggestionsProps } from '@/components/builder/Suggestions';
import type { BuilderCard } from '@/lib/builder-data';
import type { Feedback, RecommendationData } from '@/lib/recommendationContext';
import type { TeamSwap } from '@/lib/teamOptimizer';

type Input = Pick<
  SuggestionsProps,
  'me' | 'modules' | 'pool' | 'products' | 'seats' | 'villain'
> & {
  data: RecommendationData;
  team: boolean;
};

export type SuggestionPlan = ReturnType<typeof createSuggestionPlan>;

export function createSuggestionPlan({
  data,
  me,
  modules,
  pool,
  products,
  seats: players,
  team,
  villain,
}: Input) {
  const { cardLookup } = createDeckCatalog(
    [...pool, ...players.flatMap((seat) => seat.signatures)],
    []
  );
  const name = (id: string) => cardLookup.get(id)?.name ?? id;
  const seats = players.map((seat) => {
    const cards = consolidateCards(seat.cards, cardLookup);
    const reserved = new Set(seat.reserved.map((id) => cardLookup.get(id)?.id ?? id));
    return {
      ...seat,
      cards,
      reserved: cards.map(({ cardId }) => cardId).filter((id) => reserved.has(id)),
    };
  });
  const mine = seats.find((seat) => seat.id === me)!;
  const playable = playableFor(mine);
  const decks = seats.map(({ id, cards, hero, signatures }) => ({
    id,
    heroId: hero.id,
    cards: [
      ...cards,
      ...signatures.map(({ id: cardId, quantity }) => ({ cardId, quantity })),
    ].flatMap(({ cardId, quantity }) => {
      const card = cardLookup.get(cardId);
      return card ? Array<BuilderCard>(Math.min(MAX_DECK_SIZE, quantity)).fill(card) : [];
    }),
  }));
  const rankers = new Map(
    decks.map(({ cards, heroId, id }) => {
      const rank = createRanker(cards, heroId);
      const cache = new Map<string, ReturnType<typeof rank>>();
      return [
        id,
        (card: BuilderCard) => {
          const saved = cache.get(card.id);
          if (saved) return saved;
          const result = rank(card);
          cache.set(card.id, result);
          return result;
        },
      ] as const;
    })
  );
  const context = recommendationContext(data, decks, villain, modules);
  const roles = decks.find((deck) => deck.id === me)!.cards.map(cardRoles);
  const coverage = (['damage', 'thwart', 'defense'] as const)
    .map((role) => `${roles.filter((scores) => scores[role] >= 0.5).length} ${role}`)
    .join(' · ');
  const validation = {
    ...mine,
    cardLookup,
    deck: mine.cards,
    heroCardCount: mine.signatures.reduce((sum, card) => sum + card.quantity, 0),
  };
  const current = validateDeck(validation);
  const packs = new Set(
    Object.entries(products ?? {}).flatMap(([code, n]) => (n > 0 ? [code] : []))
  );
  // Only solo collections count sideboards. Signature cards occupy unique titles, not shared copies.
  const used = new Map(
    consolidateCards(
      team ? seats.flatMap((seat) => seat.cards) : [...mine.cards, ...(mine.sideboard ?? [])],
      cardLookup
    ).map(({ cardId, quantity }) => [cardId, quantity])
  );
  const held = new Map(mine.cards.map(({ cardId, quantity }) => [cardId, quantity]));
  const unique = new Set([
    ...decks.flatMap(({ cards }) => cards.filter((c) => c.isUnique).map((c) => c.name)),
    ...seats.flatMap((s) => s.hero.identities?.map((face) => face.name) ?? []),
  ]);

  function supply(card: BuilderCard) {
    if (products === null) return null;
    return team ? sharedCopies(card, products) : countOwned(card, packs);
  }

  function compare(id: string) {
    const card = cardLookup.get(id);
    if (!card) return null;
    const scores = cardRoles(card);
    return {
      card,
      roles: ROLES.filter((role) => scores[role] >= 0.5),
      supply: supply(card),
      uniqueInUse: card.isUnique && unique.has(card.name),
      used: used.get(card.id) ?? 0,
    };
  }

  function fit(id: string, card: BuilderCard, replacing?: BuilderCard, feedback?: Feedback) {
    const base = rankers.get(id)!(card);
    const extra = context.adjust(id, card, feedback);
    const score = Math.min(1, Math.max(0, base.score + extra.bonus));
    const reasons = [...extra.reasons, ...base.reasons];
    if (replacing?.type === card.type) reasons.unshift('Same card type');
    return {
      score: replacing ? 0.6 * similarity(replacing, card) + 0.4 * score : score,
      reason: reasons.slice(0, 3).join(' · ') || 'Fits patterns in starter decks',
    };
  }

  function change(swaps: TeamSwap[], add?: string) {
    if (swaps.some((swap) => swap.seatId !== me || mine.reserved.includes(swap.from))) return null;
    const next = consolidateCards(
      add ? [...mine.cards, { cardId: add, quantity: 1 }] : applySwaps(mine.cards, swaps),
      cardLookup
    );
    const result = validateDeck({ ...validation, deck: next });
    if (result.errors.some(({ code }) => code !== 'TOO_FEW_CARDS')) return null;
    for (const { cardId, quantity } of next) {
      const delta = quantity - (held.get(cardId) ?? 0);
      if (delta <= 0) continue;
      const card = cardLookup.get(cardId)!;
      if (card.isUnique && unique.has(card.name)) return null;
      const available = supply(card);
      if (available !== null && (used.get(cardId) ?? 0) + delta > available) return null;
    }
    return next;
  }

  function options(from: string, feedback: Feedback, dismissed: string[]) {
    const replacing = cardLookup.get(from);
    if (from && (!replacing || !held.has(from))) return [];
    if (!from && current.totalCards >= MAX_DECK_SIZE) return [];
    return pool
      .flatMap((card) => {
        if (
          card.heroId ||
          card.setType ||
          card.id === from ||
          dismissed.includes(card.id) ||
          !playable(card) ||
          !isCardLegalForDeck(card, { heroId: mine.hero.id, aspects: mine.aspects })
        )
          return [];
        const next = from
          ? change([{ from, to: card.id, seatId: me, reason: '' }])
          : change([], card.id);
        return next ? [{ card, next, ...fit(me, card, replacing, feedback) }] : [];
      })
      .sort((a, b) => b.score - a.score || compareCardNames(a.card.name, b.card.name))
      .slice(0, 5);
  }

  const plan =
    team && products
      ? optimizeTeam(
          seats.map(({ sideboard: _sideboard, ...shared }) => shared),
          pool,
          products,
          (id, card, replacing) => fit(id, card, replacing).score
        )
      : { conflicts: [], swaps: [] };
  const swaps = plan.swaps.map((swap) => {
    const to = cardLookup.get(swap.to)!;
    const match = fit(swap.seatId, to, cardLookup.get(swap.from));
    return { ...swap, conflict: swap.reason, reason: match.reason };
  });
  const own = swaps.filter(({ seatId }) => seatId === me);
  const stamp = JSON.stringify([
    me,
    villain,
    modules,
    products,
    plan.swaps,
    seats.map(({ signatures, ...seat }) => [
      seat,
      signatures.map(({ id, quantity }) => [id, quantity]),
    ]),
  ]);
  const byName = (seat: typeof mine) =>
    [...seat.cards].sort((a, b) => compareCardNames(name(a.cardId), name(b.cardId)));
  return {
    byName,
    cardLookup,
    compare,
    conflicts: plan.conflicts,
    coverage,
    current,
    discussion: plan.conflicts.filter(({ resolved }) => !resolved),
    insights: context.insights,
    mine,
    name,
    options,
    own,
    proposed: own.length ? change(own) : null,
    seats,
    stamp,
    swaps,
  };
}
