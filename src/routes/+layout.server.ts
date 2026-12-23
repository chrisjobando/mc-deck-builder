import { getUserWithAdmin } from '@/lib/auth';

import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async (event) => {
  const user = await getUserWithAdmin(event);
  return {
    currentPath: event.url.pathname + event.url.search,
    user: user && { name: user.name, email: user.email, image: user.image, isAdmin: user.isAdmin },
  };
};
