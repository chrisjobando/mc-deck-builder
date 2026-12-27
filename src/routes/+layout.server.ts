import { getUserWithAdmin } from '@/lib/auth';

import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async (event) => {
  // The frame owns account and sample data, even when the shell hosts the demo controls.
  const shell = event.route.id === '/preview';
  const user = shell ? null : await getUserWithAdmin(event);
  return {
    currentPath: event.url.pathname + event.url.search,
    ...(!shell && event.locals.preview && { preview: event.locals.preview }),
    user: user && { name: user.name, email: user.email, image: user.image, isAdmin: user.isAdmin },
  };
};
