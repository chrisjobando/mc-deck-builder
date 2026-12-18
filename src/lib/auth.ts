import { Auth } from '@auth/core';

import { authConfig } from '@/lib/authConfig';
import { prisma } from '@/lib/db';

import type { Session } from '@auth/core/types';
import type { APIContext } from 'astro';

export async function getUser({ request }: APIContext) {
  const url = new URL(`${authConfig.basePath}/session`, request.url);
  const headers = { cookie: request.headers.get('cookie') ?? '' };
  const response = await Auth(new Request(url, { headers }), authConfig);
  if (!response.ok) throw new Error(`Auth.js session lookup failed: HTTP ${response.status}`);

  const session: Session | null = await response.json();
  return session?.user ?? null;
}

export async function getUserOwnedPacks(userId: string): Promise<string[]> {
  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { ownedPacks: true },
  });
  return dbUser?.ownedPacks ?? [];
}

/**
 * Session user enriched with `isAdmin` from the DB. Returns null for anonymous.
 * Used by `<AppHeader />` to decide whether to render the Admin link.
 */
export async function getUserWithAdmin(context: APIContext) {
  const sessionUser = await getUser(context);
  if (!sessionUser?.id) return null;
  const dbUser = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: { isAdmin: true },
  });
  return { ...sessionUser, isAdmin: dbUser?.isAdmin ?? false };
}

export async function requireAdmin(context: APIContext) {
  const user = await getUser(context);
  if (!user?.id) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { isAdmin: true },
  });

  return dbUser?.isAdmin ? user : null;
}

export async function requireAuth(context: APIContext) {
  const user = await getUser(context);
  if (!user) {
    return context.redirect(`${authConfig.basePath}/signin`);
  }
  return user;
}
