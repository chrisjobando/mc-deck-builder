import { ApiError } from '@/lib/clientFetch';

export function useOptionalRead<T>(read: (signal: AbortSignal) => Promise<T>) {
  let request: AbortController | null = null;
  let value = $state.raw<T>();
  let error = $state<string>();
  $effect(() => () => {
    request?.abort();
    request = null;
  });

  function start() {
    if (request) return;
    const controller = new AbortController();
    request = controller;
    error = undefined;
    read(AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])).then(
      (result) => {
        if (!controller.signal.aborted) value = result;
      },
      (cause) => {
        if (controller.signal.aborted) return;
        controller.abort();
        request = null;
        error = cause instanceof ApiError ? cause.message : 'Couldn’t load suggestions.';
      }
    );
  }
  return {
    get error() {
      return error;
    },
    start,
    get value() {
      return value;
    },
  };
}
