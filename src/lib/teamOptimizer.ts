import { formatTraits } from '@/lib/cardFormatting';
import { createDeckCatalog } from '@/lib/deckInput';
import {
  getMaxCopies,
  getOffAspectLimits,
  isAspect,
  isCardLegalForDeck,
  validateDeck,
} from '@/lib/deckRules';
import { sharedCopies } from '@/lib/sessionBuild';
import { WARLOCK_ID } from '@/lib/utils';

import type { BuilderCard } from '@/lib/builder-data';
import type { Aspect, DeckJson } from '@/lib/types';

type Candidate = { capacity: number; card: BuilderCard; to: string };

type Claim = {
  card: BuilderCard;
  from: string;
  protectedBy?: 'reserved' | 'signature';
  quantity: number;
  seat: PlanningSeat;
};

type Conflict = {
  cardId: string;
  demands: { claims: Claim[]; needed: number }[];
  message: string;
};

type Edge = {
  capacity: number;
  cost: number;
  reverse: Edge;
  to: Node;
};

type Node = { distance: number; edges: Edge[]; previous?: Edge; queued: boolean };

export type PlanningSeat = {
  aspects: Aspect[];
  cards: DeckJson;
  hero: {
    health?: number;
    id: string;
    identities?: { name: string; traits: string | null }[];
    isMultiAspect: boolean;
  };
  id: string;
  name: string;
  reserved: string[];
  sideboard?: DeckJson;
  signatures: BuilderCard[];
};

type Score = (seatId: string, card: BuilderCard, replacing?: BuilderCard) => number;

export type TeamSwap = { from: string; reason: string; seatId: string; to: string };

function allocate(
  conflicts: Map<string, Conflict>,
  candidates: Map<PlanningSeat, Candidate[]>,
  remaining: Map<string, number>,
  lookup: Map<string, BuilderCard>,
  score: Score,
  allowBundles: boolean
) {
  const source = node();
  const sink = node();
  const stock = new Map<string, Node>();
  const limits = new Map<PlanningSeat, Map<string, Node>>();
  const choices: { edge: Edge; swap: TeamSwap }[] = [];
  const slots = [...conflicts.values()].reduce(
    (sum, conflict) => sum + conflict.demands.reduce((n, demand) => n + demand.needed, 0),
    0
  );

  // Supply and per-deck copy limits are separate bottlenecks. Residual edges let
  // a later claim displace an earlier match onto its next best substitute.
  for (const { demands, message } of conflicts.values()) {
    for (const { claims, needed } of demands) {
      const shortage = node();
      connect(source, shortage, needed);
      for (const { card: original, from, protectedBy, quantity, seat } of claims) {
        if (protectedBy) continue;
        const cut = node();
        connect(shortage, cut, quantity);
        const keep = score(seat.id, original);
        const preserveAspect = multiAspect(seat) && (!allowBundles || slots < seat.aspects.length);
        const { copies, titles } = getOffAspectLimits(seat.hero.id);
        const options = (candidates.get(seat) ?? [])
          .filter(({ card, to }) => {
            if (preserveAspect && (card.aspect ?? 'Basic') !== (original.aspect ?? 'Basic'))
              return false;
            if (
              (Number.isFinite(copies) || Number.isFinite(titles)) &&
              isAspect(card.aspect) &&
              !seat.aspects.includes(card.aspect)
            ) {
              return canSwap(seat, [{ from, to, seatId: seat.id, reason: message }], lookup);
            }
            return true;
          })
          .map((option) => ({
            ...option,
            loss: Math.round((keep - score(seat.id, option.card, original)) * 1_000_000),
          }))
          .filter((option) => Number.isSafeInteger(option.loss))
          .sort((a, b) => a.loss - b.loss);

        // At most slots - 1 other swaps can exhaust distinct better options.
        const seen = new Set<string>();
        const perSeat = limits.get(seat) ?? new Map<string, Node>();
        limits.set(seat, perSeat);
        for (const { capacity, card, loss, to } of options) {
          const key = stockKey(card);
          if (seen.has(key)) continue;
          seen.add(key);
          let supply = stock.get(key);
          if (!supply) {
            supply = node();
            stock.set(key, supply);
            connect(supply, sink, remaining.get(key)!);
          }
          let limit = perSeat.get(key);
          if (!limit) {
            limit = node();
            perSeat.set(key, limit);
            connect(limit, supply, capacity);
          }
          choices.push({
            edge: connect(cut, limit, quantity, loss),
            swap: { from, to, seatId: seat.id, reason: message },
          });
          if (seen.size >= slots) break;
        }
      }
    }
  }
  match(source, sink, slots);
  return choices
    .filter(({ edge }) => edge.reverse.capacity)
    .sort((a, b) => a.edge.cost - b.edge.cost)
    .flatMap(({ edge, swap }) =>
      Array.from({ length: edge.reverse.capacity }, () => ({ ...swap }))
    );
}

/** Apply only the reviewed swaps for one seat. A stale source cannot create a card. */
export function applySwaps(cards: DeckJson, swaps: TeamSwap[]): DeckJson {
  const counts = new Map<string, number>();
  for (const { cardId, quantity } of cards)
    counts.set(cardId, (counts.get(cardId) ?? 0) + quantity);
  for (const { from, to } of swaps) {
    const count = counts.get(from);
    if (!count || from === to) continue;
    if (count === 1) counts.delete(from);
    else counts.set(from, count - 1);
    counts.set(to, (counts.get(to) ?? 0) + 1);
  }
  return Array.from(counts, ([cardId, quantity]) => ({ cardId, quantity }));
}

function canSwap(seat: PlanningSeat, swaps: TeamSwap[], cardLookup: Map<string, BuilderCard>) {
  return validateDeck({
    ...seat,
    cardLookup,
    deck: applySwaps(seat.cards, swaps),
    heroCardCount: seat.signatures.reduce((count, card) => count + card.quantity, 0),
  }).canSave;
}

function connect(from: Node, to: Node, capacity: number, cost = 0): Edge {
  const edge = { capacity, cost, to } as Edge;
  edge.reverse = { capacity: 0, cost: -cost, to: from, reverse: edge };
  from.edges.push(edge);
  to.edges.push(edge.reverse);
  return edge;
}

function inventory(
  seats: PlanningSeat[],
  pool: BuilderCard[],
  lookup: Map<string, BuilderCard>,
  products: Record<string, number>
) {
  const claims = new Map<string, Claim[]>();
  const conflicts = new Map<string, Conflict>();
  const remaining = new Map<string, number>();
  const supply = new Map(pool.map((card) => [card.id, sharedCopies(card, products)]));
  const identities = new Map<string, string>();
  for (const seat of seats) {
    for (const face of seat.hero.identities ?? []) identities.set(face.name, seat.name);
  }
  for (const card of pool) {
    if (supply.get(card.id)! > 0 && !(card.isUnique && identities.has(card.name))) {
      remaining.set(stockKey(card), card.isUnique ? 1 : supply.get(card.id)!);
    }
  }
  function claim(entry: Claim) {
    const key = stockKey(entry.card);
    const entries = claims.get(key) ?? [];
    entries.push(entry);
    claims.set(key, entries);
    remaining.set(key, (remaining.get(key) ?? 0) - entry.quantity);
  }
  for (const seat of seats) {
    const reserved = new Set(seat.reserved.map((id) => lookup.get(id)?.id ?? id));
    for (const { cardId, quantity } of seat.cards) {
      const card = lookup.get(cardId);
      if (!card) {
        conflicts.set(`unknown:${cardId}`, {
          cardId,
          demands: [],
          message: `${seat.name}: unknown card ${cardId}.`,
        });
        continue;
      }
      claim({
        card,
        from: cardId,
        protectedBy: reserved.has(card.id) ? 'reserved' : undefined,
        quantity,
        seat,
      });
    }
    // Implicit kits do not consume products, but do occupy unique titles.
    for (const card of seat.signatures) {
      if (card.isUnique) {
        claim({ card, from: card.id, protectedBy: 'signature', quantity: 1, seat });
      } else {
        remaining.delete(stockKey(card));
      }
    }
  }
  for (const [key, entries] of claims) {
    const { card } = entries.find((entry) => entry.protectedBy !== 'signature') ?? entries[0];
    const count = entries.reduce((sum, entry) => sum + entry.quantity, 0);
    const available = supply.get(card.id) ?? 0;
    const demands: Conflict['demands'] = [];
    const details: string[] = [];
    if (!card.isUnique && count > available) {
      demands.push({ claims: entries, needed: count - available });
      details.push(`${count} needed, ${available} available`);
    } else if (card.isUnique) {
      // Different versions of a unique title share one slot, not their printings.
      const missing = entries.filter(
        (entry) => entry.protectedBy !== 'signature' && !supply.get(entry.card.id)
      );
      const absent = missing.reduce((sum, entry) => sum + entry.quantity, 0);
      if (absent) {
        demands.push({ claims: missing, needed: absent });
        details.push(`${absent} unavailable`);
      }
      const identity = identities.get(card.name);
      const excess =
        count - absent - (identity || missing.some((entry) => entry.protectedBy) ? 0 : 1);
      if (excess > 0) {
        demands.push({
          claims: entries.filter((entry) => !missing.includes(entry)),
          needed: excess,
        });
      }
      if (count > 1) details.push('unique title');
      if (identity) details.push(`check matching identity in ${identity}’s deck`);
    }
    if (!demands.length) continue;
    const users = entries.map(
      ({ protectedBy, seat, quantity }) =>
        `${seat.name}${quantity > 1 ? ` ×${quantity}` : ''}${protectedBy ? ` (${protectedBy})` : ''}`
    );
    conflicts.set(key, {
      cardId: card.id,
      demands,
      message: `${card.name}: ${details.join(', ')} · ${users.join(', ')}.`,
    });
  }
  return { conflicts, remaining, supply };
}

// Successive shortest augmenting paths maximize the number repaired first,
// then minimize total keep value lost minus replacement value.
function match(source: Node, sink: Node, slots: number) {
  while (slots > 0) {
    source.distance = 0;
    const queue = [source];
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      current.queued = false;
      for (const edge of current.edges) {
        const { capacity, cost, to } = edge;
        if (!(capacity > 0 && current.distance + cost < to.distance)) continue;
        to.distance = current.distance + cost;
        to.previous = edge;
        if (!to.queued && to !== sink) {
          to.queued = true;
          queue.push(to);
        }
      }
    }
    if (sink.distance === Infinity) return;
    let amount = slots;
    for (let edge = sink.previous; edge; edge = edge.reverse.to.previous) {
      amount = Math.min(amount, edge.capacity);
    }
    for (let edge = sink.previous; edge; edge = edge.reverse.to.previous) {
      edge.capacity -= amount;
      edge.reverse.capacity += amount;
    }
    for (const visited of queue) visited.distance = Infinity;
    sink.distance = Infinity;
    slots -= amount;
  }
}

function multiAspect(seat: PlanningSeat) {
  return seat.hero.isMultiAspect || seat.hero.id === WARLOCK_ID;
}

function node(): Node {
  return { distance: Infinity, edges: [], queued: false };
}

/**
 * Propose repairs, not general upgrades. Each seat's swaps are reviewed as a unit:
 * an individual change from a balanced multi-aspect bundle may not be legal alone.
 * Only stock not already in use can be assigned as a substitute.
 */
export function optimizeTeam(
  seats: PlanningSeat[],
  pool: BuilderCard[],
  products: Record<string, number>,
  score: Score
) {
  const { cardLookup } = createDeckCatalog(pool, []);
  let state = inventory(seats, pool, cardLookup, products);
  const initial = state.conflicts;
  const swaps: TeamSwap[] = [];
  const restricted = new Set<string>();
  // Composite off-aspect limits may bind even when each swap works alone.
  // Keep the valid subset and make one bounded retry with ordinary aspects.
  for (let pass = 0; pass < 2 && state.conflicts.size; pass++) {
    const candidates = new Map<PlanningSeat, Candidate[]>();
    for (const seat of seats) {
      candidates.set(
        seat,
        replacementOptions(seat, pool, cardLookup, state, restricted.has(seat.id))
      );
    }
    const solve = (bundles: boolean) =>
      allocate(state.conflicts, candidates, state.remaining, cardLookup, score, bundles);
    // A whole-seat review can replace one card of each aspect with Basics together.
    // If that joint solution breaks balance, reassign globally with like-for-like cuts.
    let proposals = solve(pass === 0);
    if (
      pass === 0 &&
      seats.some((seat) => {
        if (!multiAspect(seat)) return false;
        const edits = proposals.filter((swap) => swap.seatId === seat.id);
        return edits.length && !canSwap(seat, edits, cardLookup);
      })
    ) {
      proposals = solve(false);
    }
    seats = seats.map((seat) => {
      let edits = proposals.filter((swap) => swap.seatId === seat.id);
      if (!edits.length) return seat;
      if (!canSwap(seat, edits, cardLookup)) {
        restricted.add(seat.id);
        const valid: TeamSwap[] = [];
        for (const edit of edits) {
          if (canSwap(seat, [...valid, edit], cardLookup)) valid.push(edit);
        }
        edits = valid;
      }
      swaps.push(...edits);
      return { ...seat, cards: applySwaps(seat.cards, edits) };
    });
    state = inventory(seats, pool, cardLookup, products);
    if (!restricted.size) break;
  }
  const conflicts = Array.from(initial, ([key, { cardId, message }]) => ({
    cardId,
    message,
    resolved: !state.conflicts.has(key),
  }));
  return { swaps, conflicts };
}

// Check known play prerequisites separately from construction legality. Only count
// traits on an identity or granted by its fixed kit, never a card we may swap away.
export function playableFor(seat: PlanningSeat) {
  const forms = seat.hero.identities ?? [];
  const traits = new Set(
    forms.flatMap((face) => formatTraits(face.traits).map((t) => t.toLowerCase()))
  );
  for (const card of seat.signatures) {
    if (card.type !== 'upgrade') continue;
    for (const match of (card.text ?? '').matchAll(/\bgains? (?:the )?\[\[([^\]]+)\]\] trait/gi))
      traits.add(match[1].toLowerCase().replace(/\.$/, ''));
  }
  return (card: BuilderCard) => {
    const text = card.text ?? '';
    if (/play only if your identity has at least 14 printed hit points/i.test(text))
      return (seat.hero.health ?? 0) >= 14;
    if (/play only if you are the Bucky Barnes or Sam Wilson player/i.test(text))
      return forms.some(({ name }) => name === 'Bucky Barnes' || name === 'Sam Wilson');
    const required = text.match(
      /play only if (?:your (?:identity|hero) has|you have) the (.+?) trait/i
    );
    if (!required) return true;
    return [...required[1].matchAll(/\[\[([^\]]+)\]\]/g)].some((match) =>
      traits.has(match[1].toLowerCase().replace(/\.$/, ''))
    );
  };
}

function replacementOptions(
  seat: PlanningSeat,
  pool: BuilderCard[],
  lookup: Map<string, BuilderCard>,
  state: ReturnType<typeof inventory>,
  restrict: boolean
): Candidate[] {
  const used = new Map<string, number>();
  const printings = new Map<string, string>();
  const playable = playableFor(seat);
  for (const { cardId, quantity } of seat.cards) {
    const id = lookup.get(cardId)?.id ?? cardId;
    used.set(id, (used.get(id) ?? 0) + quantity);
    printings.set(id, cardId);
  }
  return pool.flatMap((card) => {
    if (
      card.heroId ||
      card.setType ||
      !state.supply.get(card.id) ||
      (state.remaining.get(stockKey(card)) ?? 0) <= 0 ||
      !isCardLegalForDeck(card, { aspects: seat.aspects, heroId: seat.hero.id }) ||
      !playable(card) ||
      (restrict && isAspect(card.aspect) && !seat.aspects.includes(card.aspect))
    ) {
      return [];
    }
    const capacity = getMaxCopies(card, seat.hero.id) - (used.get(card.id) ?? 0);
    return capacity > 0 ? [{ card, capacity, to: printings.get(card.id) ?? card.id }] : [];
  });
}

function stockKey(card: BuilderCard) {
  return card.isUnique ? `unique:${card.name}` : `card:${card.id}`;
}

export function teamConflicts(
  seats: PlanningSeat[],
  pool: BuilderCard[],
  products: Record<string, number>
) {
  const { cardLookup } = createDeckCatalog(pool, []);
  const { conflicts } = inventory(seats, pool, cardLookup, products);
  return [...conflicts.values()].map(({ message }) => message);
}
