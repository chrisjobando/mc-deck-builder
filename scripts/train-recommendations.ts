// pnpm exec tsx scripts/train-recommendations.ts
// Only the synced catalog and curated starter lists are read. The artifact contains no card data.
import { writeFile } from 'node:fs/promises';

import { format, resolveConfig } from 'prettier';

import { loadBuilderPool } from '@/lib/builder-data';
import { createFitFeatures } from '@/lib/cardIntelligence';
import { prisma } from '@/lib/db';
import {
  consolidateCards,
  getMaxCopies,
  isCardLegalForDeck,
  isDeckJson,
  isSignatureCard,
} from '@/lib/deckRules';
import { drawPile } from '@/lib/openingHand';

type Example = {
  fold: number;
  negatives: number[][];
  positive: number[];
  resource: boolean;
};

const FOLDS = 5;

function accuracy({ negatives, positive }: Example, weights: number[]) {
  const threshold = dot(positive, weights);
  let wins = 0;
  for (const negative of negatives) {
    const score = dot(negative, weights);
    wins += score < threshold ? 1 : score === threshold ? 0.5 : 0;
  }
  return wins / negatives.length;
}

function dot(values: number[], weights: number[]) {
  let score = 0;
  for (let i = 0; i < values.length; i++) score += values[i] * weights[i];
  return score;
}

function evaluate(examples: Example[]) {
  // Never split heroes from the same product across train and validation folds.
  return Array.from({ length: FOLDS }, (_, fold) => {
    const train = examples.filter((example) => example.fold !== fold);
    const test = examples.filter((example) => example.fold === fold);
    if (!train.length || !test.length) throw new Error('Empty evaluation fold.');
    const weights = fit(train);
    return test.map((example) => ({
      score: accuracy(example, weights),
      resource: example.resource,
    }));
  }).flat();
}

/** Regularized pairwise logistic loss. Give each target equal weight regardless of pool size. */
function fit(examples: Example[]) {
  const weights: number[] = Array(examples[0].positive.length).fill(0);
  const pairs = examples.flatMap(({ positive, negatives }) => {
    // Deterministic, evenly spaced sample of the sorted pool; validation uses every alternative.
    const count = Math.min(16, negatives.length);
    return Array.from({ length: count }, (_, i) => {
      const negative = negatives[Math.floor(((i + 0.5) * negatives.length) / count)];
      return { diff: positive.map((value, j) => value - negative[j]), count };
    });
  });
  for (let epoch = 0; epoch < 150; epoch++) {
    const gradient = weights.map(() => 0);
    for (const { diff, count } of pairs) {
      const scale = 1 / (count * (1 + Math.exp(dot(diff, weights))));
      for (let j = 0; j < weights.length; j++) gradient[j] += diff[j] * scale;
    }
    for (let j = 0; j < weights.length; j++) {
      weights[j] += 3 * (gradient[j] / examples.length - 0.01 * weights[j]);
    }
  }
  return weights.map(round);
}

async function main() {
  const [pool, starters] = await Promise.all([
    loadBuilderPool(),
    prisma.precon.findMany({
      orderBy: { heroId: 'asc' },
      select: { aspects: true, cards: true, heroId: true, hero: { select: { packCode: true } } },
    }),
  ]);
  const lookup = new Map(pool.flatMap((card) => card.allIds.map((id) => [id, card] as const)));
  const products = [...new Set(starters.map(({ hero }) => hero.packCode))].sort();
  if (products.length < FOLDS) throw new Error('Not enough starter products to evaluate.');

  const examples: Example[] = [];
  // Train a second model on the same comparisons without access to any deck context.
  const baseline: Example[] = [];
  const empty = createFitFeatures([], '');
  const staticFeatures = new Map(pool.map((card) => [card, Object.values(empty(card).values)]));
  let keys: string[] = [];
  for (const { heroId, hero, aspects, cards } of starters) {
    if (!isDeckJson(cards)) throw new Error('Invalid starter list.');
    const entries = consolidateCards(cards, lookup);
    const kit = pool.filter((card) => card.heroId === heroId && isSignatureCard(card));
    const pile = drawPile(entries, lookup, kit);
    if (!pile || !kit.length) throw new Error('Incomplete starter list or signature kit.');
    const selected = new Set(pile.map((card) => card.name));
    const alternatives = pool.filter(
      (card) =>
        !card.heroId &&
        !card.setType &&
        !selected.has(card.name) &&
        isCardLegalForDeck(card, { aspects, heroId })
    );
    for (const { cardId, quantity } of entries) {
      const target = lookup.get(cardId)!;
      // Hide every copy (including alternate printings) before extracting context.
      const extract = createFitFeatures(
        pile.filter((card) => card !== target),
        heroId
      );
      const { values } = extract(target);
      keys = Object.keys(values);
      const negatives = alternatives.filter(
        (card) =>
          (card.aspect ?? 'Basic') === (target.aspect ?? 'Basic') &&
          getMaxCopies(card, heroId) >= quantity
      );
      if (!negatives.length) continue;
      const group = {
        fold: products.indexOf(hero.packCode) % FOLDS,
        resource: target.type === 'resource',
      };
      examples.push({
        ...group,
        negatives: negatives.map((card) => Object.values(extract(card).values)),
        positive: Object.values(values),
      });
      baseline.push({
        ...group,
        negatives: negatives.map((card) => staticFeatures.get(card)!),
        positive: staticFeatures.get(target)!,
      });
    }
  }

  const heldOut = evaluate(examples);
  const nonResources = heldOut.filter(({ resource }) => !resource);
  console.log({
    starters: starters.length,
    products: products.length,
    targets: examples.length,
    comparisons: examples.reduce((total, example) => total + example.negatives.length, 0),
    withoutContextPairAccuracy: mean(evaluate(baseline).map(({ score }) => score)),
    heldOutPairAccuracy: mean(heldOut.map(({ score }) => score)),
    nonResourcePairAccuracy: mean(nonResources.map(({ score }) => score)),
  });

  // Refit on every starter. Center scores at the mean utility of the comparison pool.
  const weights = fit(examples);
  const center = round(
    mean(examples.map(({ negatives }) => mean(negatives.map((negative) => dot(negative, weights)))))
  );
  const model = Object.fromEntries(keys.map((key, index) => [key, weights[index]]));
  const filepath = new URL('../src/lib/recommendationModel.ts', import.meta.url);
  const code = `// Generated by pnpm exec tsx scripts/train-recommendations.ts
export const center = ${center};
export const weights = ${JSON.stringify(model)} as const;
`;
  await writeFile(
    filepath,
    await format(code, { ...(await resolveConfig(filepath)), parser: 'typescript' })
  );
}

function mean(numbers: number[]) {
  return numbers.reduce((a, b) => a + b, 0) / numbers.length;
}

function round(value: number) {
  return Number(value.toFixed(6));
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
