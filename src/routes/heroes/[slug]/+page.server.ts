import { error, redirect } from '@sveltejs/kit';

import { getUser } from '@/lib/auth';
import { loadBuilderHero, loadHeroCards } from '@/lib/builder-data';
import { signInWithReturn } from '@/lib/clientFetch';
import { groupHeroSets } from '@/lib/heroSets';
import { heroSlug } from '@/lib/utils';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const { slug } = event.params;
  const id = slug.split('-').pop();
  const record = id ? await loadBuilderHero(id) : null;
  if (!record) error(404, 'Page not found');
  const { identities, ...hero } = record.hero;
  const canonical = heroSlug(hero.name, hero.id);
  if (canonical !== slug) redirect(301, `/heroes/${canonical}`);
  const [user, heroCards] = await Promise.all([getUser(event), loadHeroCards(hero.id)]);
  const { extras, signature } = groupHeroSets(heroCards, hero.id);
  return {
    hero,
    identities,
    extras,
    signature,
    buildHref: user ? `/build?hero=${hero.id}` : signInWithReturn(`/build?hero=${hero.id}`),
    buildLabel: user ? 'Build a deck with this hero' : 'Sign in to build',
  };
};
