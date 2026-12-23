import { CARD_MENTION } from '@/lib/deckStrategy';

export type StrategyMention = { id: string; label: string } | string;
export type StrategyPart = { emphasis: 'strong' | 'em' | null; mentions: StrategyMention[] };

export function strategyParts(text: string): StrategyPart[] {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((part, index) => {
    const emphasis = index % 2 === 0 ? null : part.startsWith('**') ? 'strong' : 'em';
    const content =
      emphasis === 'strong' ? part.slice(2, -2) : emphasis === 'em' ? part.slice(1, -1) : part;
    const mentions: StrategyMention[] = [];
    let offset = 0;
    for (const match of content.matchAll(CARD_MENTION)) {
      mentions.push(content.slice(offset, match.index), { id: match[2], label: match[1] });
      offset = match.index + match[0].length;
    }
    mentions.push(content.slice(offset));
    return { emphasis, mentions };
  });
}
