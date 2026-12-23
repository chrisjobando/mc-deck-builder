import { AUTH_PATH, authClient, hasSession, PROVIDERS } from '@/lib/authConfig';
import { rpc } from '@/lib/db';
import { activePacks } from '@/lib/packs';
import { validDisplayName } from '@/lib/profile';

import type { RequestEvent } from '@sveltejs/kit';

import type { CollectionSettings } from '@/lib/packs';
import type { Profile } from '@/lib/profile';

type Account = CollectionSettings & Profile & { email: string; id: string; isAdmin: boolean };

// Share in-flight verification between the page and header, never across requests.
const accounts = new WeakMap<Request, ReturnType<typeof resolveAccount>>();

function getAccount(context: RequestEvent) {
  if (!hasSession(context)) return null;
  let pending = accounts.get(context.request);
  if (!pending) {
    pending = resolveAccount(authClient(context));
    accounts.set(context.request, pending);
  }
  return pending;
}

export async function getUser(context: RequestEvent) {
  return (await getAccount(context))?.user ?? null;
}

export async function getUserCollection(context: RequestEvent) {
  const profile = await getUserWithAdmin(context);
  if (!profile) return null;
  const { collectionTracking, ownedPacks } = profile;
  return { collectionTracking, ownedPacks };
}

export async function getUserOwnedPacks(context: RequestEvent): Promise<string[]> {
  return activePacks(await getUserCollection(context));
}

export async function getUserWithAdmin(context: RequestEvent) {
  return (await getAccount(context))?.profile ?? null;
}

export async function requireAdmin(context: RequestEvent) {
  const account = await getAccount(context);
  return account?.profile.isAdmin ? account.user : null;
}

export async function requireAuth(context: RequestEvent) {
  return (
    (await getUser(context)) ??
    new Response(null, {
      status: 302,
      headers: { Location: `${AUTH_PATH}/signin` },
    })
  );
}

export async function resolveAccount(
  auth: ReturnType<typeof authClient>,
  linkProvider?: (typeof PROVIDERS)[number]['id'] | 'email'
) {
  const { data, error } = await auth.getUser();
  if (error && (!error.status || error.status >= 500)) throw new Error('Sign-in unavailable.');
  const user = data.user;
  if (error || user?.is_anonymous || !user?.email_confirmed_at || !user.email) return null;

  const identities = user.identities ?? [];
  const social = identities
    .filter(({ provider }) => PROVIDERS.some(({ id }) => id === provider))
    .sort((a, b) => (b.last_sign_in_at ?? '').localeCompare(a.last_sign_in_at ?? ''))[0];
  const identity = linkProvider
    ? identities.find(({ provider }) => provider === linkProvider)
    : (social ?? identities.find(({ provider }) => provider === 'email'));
  if (!identity) return null;
  const details = identity?.identity_data;
  const email = user.email.trim().toLowerCase();
  const verified =
    (identity?.provider === 'email' || details?.email_verified === true) &&
    typeof details?.email === 'string' &&
    details.email.trim().toLowerCase() === email;
  // Editable metadata can seed a display name only, never identity or privileges.
  const displayName =
    identity?.provider === 'email'
      ? user.user_metadata?.display_name
      : (details?.full_name ?? details?.name);
  const name = validDisplayName(displayName) ? displayName.trim() : null;
  const providerData = linkProvider && linkProvider !== 'email' ? details : social?.identity_data;
  const photo = providerData?.avatar_url ?? providerData?.picture;
  const image = typeof photo === 'string' && /^https:\/\//i.test(photo) ? photo : null;
  const profile = await rpc<Account | null>('mc_resolve_account', {
    p_auth_user_id: user.id,
    p_email: linkProvider && verified ? email : null,
    p_image: image,
    p_name: name,
  });
  if (!profile) return null;
  return { profile, user: { id: profile.id, email: user.email, name, image } };
}
