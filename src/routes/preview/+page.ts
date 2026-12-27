import { error } from '@sveltejs/kit';

import type { PageLoad } from './$types';

export const load: PageLoad = async ({ data }) => {
  // Local production builds also serve pnpm preview. Do not bundle the shell on Vercel.
  if (!import.meta.env.MC_VERCEL_BUILD) {
    const { isPreviewView, PreviewShell } = await import('@chrisjobando/obando-ui/preview');
    return { ...data, isPreviewView, PreviewShell };
  }
  error(404, 'Page not found');
};
