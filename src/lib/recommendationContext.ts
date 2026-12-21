import { cardRoles } from '@/lib/cardIntelligence';
import { EXPERT_SETS, STANDARD_SETS } from '@/lib/scenario';

import type { BuilderCard } from '@/lib/builder-data';
import type { Role } from '@/lib/cardIntelligence';

const CORE = ['damage', 'thwart', 'defense'] as const;

type Deck = { cards: BuilderCard[]; id: string };

export const EMPTY_RECOMMENDATIONS: RecommendationData = {
  preferences: {},
  sets: {},
  villains: [],
};

type Encounter = {
  damage: number;
  defense: number;
  minions: number;
  name: string;
  stalwart: boolean;
  thwart: number;
};

export type Feedback = Record<string, number>;

type Priority = { role: Role; weight: number };

export type RecommendationData = {
  preferences: Record<string, number>;
  sets: Record<string, Encounter>;
  villains: { code: string; name: string }[];
};

// Approximate coverage per card, not minimum deck-building requirements.
const TARGETS = { damage: 0.15, defense: 0.1, thwart: 0.1 };

function coverage({ cards, id }: Deck) {
  const totals = { damage: 0, defense: 0, thwart: 0 };
  for (const card of cards) {
    const scores = cardRoles(card);
    for (const role of CORE) totals[role] += scores[role];
  }
  for (const role of CORE) totals[role] /= Math.max(1, cards.length) * TARGETS[role];
  return { id, totals };
}

function label(role: Role) {
  return role === 'minions' ? 'minion control' : role;
}

function match(priorities: Priority[], scores: Record<Role, number>) {
  let best: Priority | undefined;
  for (const { role, weight } of priorities) {
    const value = scores[role] * weight;
    if (value > (best?.weight ?? 0)) best = { role, weight: value };
  }
  return best;
}

export function recommendationContext(
  data: RecommendationData,
  decks: Deck[],
  villain: string | null,
  modules: string[]
) {
  const insights: string[] = [];
  const selected = [...new Set(villain ? [villain, ...modules] : modules)]
    .filter((code) => Object.hasOwn(data.sets, code))
    .map((code) => data.sets[code]);
  const stalwart = selected.some((set) => set.stalwart);
  const expert = modules.some((code) => EXPERT_SETS.has(code));
  const names = [...new Set(modules)].flatMap((code) => {
    const name = EXPERT_SETS.get(code) ?? STANDARD_SETS.get(code);
    return !Object.hasOwn(data.sets, code) && name ? [name] : [];
  });
  const priorities: Priority[] = [];
  if (selected.length) {
    for (const role of [...CORE, 'minions'] as const) {
      const pressure = selected.reduce((sum, set) => sum + set[role], 0);
      if (!pressure) continue;
      // Fewer seats to share incoming attacks and keep threat under control.
      const cap =
        role === 'minions'
          ? 0.08
          : role === 'defense' || role === 'thwart'
            ? 0.06 + 0.015 / Math.max(1, decks.length) + (expert && role === 'defense' ? 0.015 : 0)
            : 0.06;
      priorities.push({ role, weight: (cap * pressure) / (4 + pressure) });
    }
    priorities.sort((a, b) => b.weight - a.weight);
    const focus = priorities.slice(0, 2).map(({ role }) => label(role));
    if (focus.length)
      insights.push(
        `${[...selected.map((set) => set.name), ...names].join(' + ')}: prioritize ${focus.join(' and ')}.`
      );
    if (stalwart) insights.push('A villain card has Stalwart. Stun and confuse may not work.');
  }

  const needs = teamNeeds(decks, insights);

  function adjust(seatId: string, card: BuilderCard, feedback?: Feedback) {
    const reasons: string[] = [];
    const seat = needs.get(seatId);
    let bonus = 0;
    if (
      stalwart &&
      /(?:^|[.:→])\s*(?:stun|confuse) (?:the villain|an enemy|that enemy)\b/im.test(
        (card.text ?? '').replace(/<[^>]+>/g, '')
      )
    ) {
      bonus -= 0.03;
      reasons.push('Stalwart can block this status effect');
    } else if (priorities.length || seat) {
      const scores = cardRoles(card);
      const scenario = match(priorities, scores);
      const gap = match(seat?.missing ?? [], scores);
      if (scenario) {
        bonus += scenario.weight;
        reasons.push(`Scenario priority: ${label(scenario.role)}`);
      }
      if (gap) {
        bonus += gap.weight;
        reasons.push(
          seat?.strength
            ? `Adds ${gap.role} alongside teammates’ ${seat.strength}`
            : `Team is light on ${gap.role}`
        );
      }
    }
    // Only the viewer's private ranking supplies feedback, even when it's empty.
    if (feedback && !card.heroId) {
      const preference = Math.max(0, ...card.allIds.map((id) => data.preferences[id] ?? 0));
      if (preference > 0) {
        bonus += 0.02 * preference;
        reasons.push('Used in your logged games');
      }
      const vote = feedback[card.id];
      if (Number.isSafeInteger(vote) && vote !== 0) {
        bonus += 0.025 * Math.max(-2, Math.min(2, vote));
        reasons.unshift(vote > 0 ? 'Previously accepted' : 'Previously dismissed');
      }
    }
    return { bonus: Math.max(-0.12, Math.min(0.12, bonus)), reasons };
  }

  return { adjust, insights };
}

function teamNeeds(decks: Deck[], insights: string[]) {
  const needs = new Map<string, { missing: Priority[]; strength?: Role }>();
  if (decks.length < 2) return needs;
  const team = decks.filter((deck) => deck.cards.length).map(coverage);
  if (!team.length) return needs;
  const strengths = CORE.map((role) => ({
    role,
    mean: team.reduce((sum, deck) => sum + deck.totals[role], 0) / team.length,
  })).sort((a, b) => b.mean - a.mean);
  const covered = strengths.filter(({ mean }) => mean >= 1).map(({ role }) => role);
  const gaps = strengths.filter(({ mean }) => mean < 1);
  if (covered.length) insights.push(`Team coverage: ${covered.join(', ')}.`);
  if (!gaps.length) return needs;
  insights.push(`Team looks light on ${gaps.map(({ role }) => role).join(', ')}.`);
  for (const { id } of decks) {
    const peers = team.filter((deck) => deck.id !== id);
    if (!peers.length) continue;
    const peerMean = (role: (typeof CORE)[number]) =>
      peers.reduce((sum, deck) => sum + deck.totals[role], 0) / peers.length;
    const missing = gaps.map(({ role, mean }) => ({
      role,
      weight: 0.025 * (1 - mean) + 0.015 * Math.max(0, 1 - peerMean(role)),
    }));
    needs.set(id, { missing, strength: covered.find((role) => peerMean(role) >= 1) });
  }
  return needs;
}
