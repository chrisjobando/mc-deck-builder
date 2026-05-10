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
