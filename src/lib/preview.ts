import type { PreviewMode } from '@chrisjobando/obando-ui/svelte';
import type { RequestEvent } from '@sveltejs/kit';

export const PREVIEW_SEARCH = '?__mc_local_preview';

const VIEWPORTS = {
  desktop: { height: Infinity, width: 1280 },
  mobile: { height: 844, width: 390 },
  tablet: { height: 1024, width: 768 },
} satisfies Record<PreviewMode, { height: number; width: number }>;

export function isLocalHost(hostname: string) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

export function isLocalRequest({
  getClientAddress,
  url,
}: Pick<RequestEvent, 'getClientAddress' | 'url'>) {
  return (
    !import.meta.env.MC_VERCEL_BUILD &&
    isLocalHost(url.hostname) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(getClientAddress())
  );
}

export function isPreviewMode(value: string | null): value is PreviewMode {
  return value !== null && Object.hasOwn(VIEWPORTS, value);
}

export function previewSize(mode: PreviewMode, availableWidth: number, availableHeight: number) {
  const preset = VIEWPORTS[mode];
  const width = mode === 'desktop' ? Math.max(preset.width, availableWidth) : preset.width;
  const scale = availableWidth > 0 ? Math.min(1, availableWidth / width) : 1;
  // Size the actual CSS viewport before scaling it to fit a narrow preview pane.
  const height = Math.min(preset.height, Math.floor(availableHeight / scale));
  return { height, scale, width };
}
