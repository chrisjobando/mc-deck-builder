import { Lightbulb } from 'lucide-react';
import { Component, lazy, Suspense } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import type { ReactNode } from 'react';

import type { BuilderCard } from '@/lib/builder-data';
import type { RecommendationData } from '@/lib/recommendationContext';
import type { PlanningSeat } from '@/lib/teamOptimizer';
import type { DeckJson } from '@/lib/types';

const SuggestionPanel = lazy(() => import('@/components/builder/SuggestionPanel'));

export default function Suggestions(props: SuggestionsProps) {
  const title = props.onReserve ? 'Team & suggestions' : 'Suggestions';
  const seat = props.seats.find((s) => s.id === props.me);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="gap-2 px-3 max-sm:px-2" disabled={props.disabled} variant="secondary">
          <Lightbulb aria-hidden className="size-4 max-sm:hidden" />
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-3 overflow-hidden p-4 sm:max-w-2xl sm:p-6">
        <div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {props.onReserve
              ? `Editing ${seat?.name ?? 'your deck'}. Changes only apply to this main deck.`
              : 'Preview changes to your main deck before applying them.'}
          </DialogDescription>
        </div>
        <SuggestionsBoundary>
          <Suspense fallback={<p role="status">Checking your deck…</p>}>
            <SuggestionPanel key={`${props.viewerId}:${props.me}`} {...props} />
          </Suspense>
        </SuggestionsBoundary>
      </DialogContent>
    </Dialog>
  );
}

class SuggestionsBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? (
      <p className="ob-notice" data-kind="error" role="alert">
        Suggestions are unavailable. Save your deck and reload to try again.
      </p>
    ) : (
      this.props.children
    );
  }
}

export type SuggestionsProps = {
  data: RecommendationData;
  disabled: boolean;
  me: string;
  modules: string[];
  onChange: (cards: DeckJson) => void;
  onReserve?: (ids: string[]) => Promise<void>;
  pool: BuilderCard[];
  products: Record<string, number> | null;
  seats: PlanningSeat[];
  viewerId: string;
  villain: string | null;
};
