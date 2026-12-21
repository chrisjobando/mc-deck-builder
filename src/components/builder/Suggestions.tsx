import { Lightbulb } from 'lucide-react';
import { Component, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';

import { readInputs } from '@/components/builder/suggestionInputs';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ApiError } from '@/lib/clientFetch';

import type { ReactNode } from 'react';

import type { BuilderCard } from '@/lib/builder-data';
import type { RecommendationData } from '@/lib/recommendationContext';
import type { PlanningSeat } from '@/lib/teamOptimizer';
import type { DeckJson } from '@/lib/types';

function SuggestionDialog(props: SuggestionsProps) {
  const [open, setOpen] = useState(false);
  const hover = useRef<number | undefined>(undefined);
  const team = !!props.onReserve;
  const title = team ? 'Team & suggestions' : 'Suggestions';
  const seat = props.seats.find((s) => s.id === props.me);
  const panel = useOptionalRead(async (signal) => {
    const [{ default: Panel }, data] = await Promise.all([
      import('@/components/builder/SuggestionPanel'),
      props.data ?? readInputs(props.viewerId, signal, team ? 'team' : 'all'),
    ]);
    return { Panel, data };
  });
  const privatePicks = useOptionalRead((signal) =>
    readInputs(props.viewerId, signal, 'preferences')
  );
  const data = useMemo(() => {
    const base = props.data ?? panel.value?.data;
    return base && privatePicks.value
      ? { ...base, preferences: privatePicks.value.preferences }
      : base;
  }, [props.data, panel.value, privatePicks.value]);
  const Panel = panel.value?.Panel;

  function warm() {
    window.clearTimeout(hover.current);
    if (!props.disabled && !panel.error) panel.start();
  }

  function toggle(next: boolean) {
    if (next) warm();
    setOpen(next);
  }

  const openTeamPlan = useEffectEvent(() => {
    if (team && new URLSearchParams(window.location.search).get('teamPlan') === '1') {
      panel.start();
      setOpen(true);
    }
  });
  useEffect(() => {
    openTeamPlan();
    return () => window.clearTimeout(hover.current);
  }, []);

  return (
    <Dialog onOpenChange={toggle} open={open}>
      <DialogTrigger asChild>
        <Button
          className="gap-2 px-3 max-sm:px-2"
          disabled={props.disabled}
          onFocus={warm}
          onPointerDown={warm}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse') hover.current = window.setTimeout(warm, 150);
          }}
          onPointerLeave={() => window.clearTimeout(hover.current)}
          variant="secondary"
        >
          <Lightbulb aria-hidden className="size-4 max-sm:hidden" />
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-3 p-4 sm:max-w-2xl sm:p-6">
        <div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {props.onReserve
              ? `Editing ${seat?.name ?? 'your deck'}. Changes only apply to this main deck.`
              : 'Preview changes to your main deck before applying them.'}
          </DialogDescription>
        </div>
        <SuggestionsBoundary>
          {panel.error ? (
            <div className="space-y-3">
              <p role="alert">{panel.error} Your draft hasn’t changed.</p>
              <Button onClick={panel.start} variant="secondary">
                Retry
              </Button>
            </div>
          ) : Panel && data ? (
            <Panel
              {...props}
              data={data}
              personal={team && !props.data ? privatePicks : undefined}
            />
          ) : (
            <p role="status">Checking your deck…</p>
          )}
        </SuggestionsBoundary>
      </DialogContent>
    </Dialog>
  );
}

export default function Suggestions(props: SuggestionsProps) {
  return <SuggestionDialog key={`${props.viewerId}:${props.me}`} {...props} />;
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
  data?: RecommendationData;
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

// One attempt per mounted viewer and seat, including hover → focus → open and reopen.
function useOptionalRead<T>(read: (signal: AbortSignal) => Promise<T>) {
  const request = useRef<AbortController | null>(null);
  const [value, setValue] = useState<T>();
  const [error, setError] = useState<string>();
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    []
  );

  function start() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError(undefined);
    read(AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])).then(
      (result) => {
        if (!controller.signal.aborted) setValue(result);
      },
      (cause) => {
        if (controller.signal.aborted) return;
        controller.abort();
        request.current = null;
        setError(cause instanceof ApiError ? cause.message : 'Couldn’t load suggestions.');
      }
    );
  }
  return { error, start, value };
}
