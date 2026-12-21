import { Auth } from '@auth/core';

import { authConfig } from '@/lib/authConfig';
import { prisma } from '@/lib/db';
import { activePacks } from '@/lib/packs';

import type { Session } from '@auth/core/types';
import type { APIContext } from 'astro';

export function getUser({ request }: APIContext) {
  let pending = sessions.get(request);
  if (!pending) {
    pending = readSession(request);
    sessions.set(request, pending);
  }
  return pending;
}

export async function getUserCollection(context: APIContext) {
  const profile = await getUserWithAdmin(context);
  if (!profile) return null;
  const { collectionTracking, ownedPacks } = profile;
  return { collectionTracking, ownedPacks };
}

export async function getUserOwnedPacks(context: APIContext): Promise<string[]> {
  return activePacks(await getUserCollection(context));
}

export function getUserWithAdmin(context: APIContext) {
  let pending = profiles.get(context.request);
  if (!pending) {
    pending = readProfile(context);
    profiles.set(context.request, pending);
  }
  return pending;
}

// Share in-flight work between the page and its header, never between requests.
const profiles = new WeakMap<Request, ReturnType<typeof readProfile>>();

async function readProfile(context: APIContext) {
  const user = await getUser(context);
  if (!user?.id) return null;
  return prisma.user.findUnique({
    where: { id: user.id },
    select: {
      email: true,
      name: true,
      image: true,
      isAdmin: true,
      collectionTracking: true,
      ownedPacks: true,
    },
  });
}

async function readSession(request: Request) {
  const url = new URL(`${authConfig.basePath}/session`, request.url);
  const headers = { cookie: request.headers.get('cookie') ?? '' };
  const response = await Auth(new Request(url, { headers }), authConfig);
  if (!response.ok) throw new Error(`Auth.js session lookup failed: HTTP ${response.status}`);

  const session: Session | null = await response.json();
  return session?.user ?? null;
}

export async function requireAdmin(context: APIContext) {
  const profile = await getUserWithAdmin(context);
  return profile?.isAdmin ? getUser(context) : null;
}

export async function requireAuth(context: APIContext) {
  const user = await getUser(context);
  if (!user) {
    return context.redirect(`${authConfig.basePath}/signin`);
  }
  return user;
}

const sessions = new WeakMap<Request, ReturnType<typeof readSession>>();
