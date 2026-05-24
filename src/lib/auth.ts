import { getSession } from 'auth-astro/server';

import { prisma } from './db';

import type { APIContext } from 'astro';

export async function getUser(context: APIContext) {
  const session = await getSession(context.request);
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
    return context.redirect('/api/auth/signin');
  }
  return user;
}
