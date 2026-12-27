import { reportError } from '@/lib/sentry';

import type { ClientInit, HandleClientError } from '@sveltejs/kit/hooks';

import { page } from '$app/state';

export const handleError: HandleClientError = ({ kind, error, event }) => {
  if (kind !== 'unknown') return;
  if (reportError) void reportError('client', error, event.route.id);
  else console.error(error);
};

export const init: ClientInit = () => {
  const report = reportError;
  if (!report) return;
  // Kit handles navigation failures, but not errors in event handlers or detached promises.
  window.addEventListener('error', (event) => {
    if (event.error != null) void report('window.error', event.error, page.route.id);
  });
  window.addEventListener('unhandledrejection', (event) => {
    void report('window.unhandledrejection', event.reason, page.route.id);
  });
};
