import Discord from '@auth/core/providers/discord';
import Google from '@auth/core/providers/google';

import { prisma } from '@/lib/db';

import type { AuthConfig } from '@auth/core';

declare module '@auth/core/jwt' {
  interface JWT {
    dbUserId?: string;
  }
}

export const authConfig = {
  basePath: '/api/auth',
  pages: { signIn: '/account/signin', signOut: '/account/signout', error: '/account/error' },
  secret: import.meta.env.AUTH_SECRET,
  trustHost:
    import.meta.env.AUTH_TRUST_HOST === undefined
      ? import.meta.env.DEV || Boolean(import.meta.env.VERCEL)
      : import.meta.env.AUTH_TRUST_HOST === 'true',
  providers: [
    Google({
      clientId: import.meta.env.AUTH_GOOGLE_ID,
      clientSecret: import.meta.env.AUTH_GOOGLE_SECRET,
    }),
    Discord({
      clientId: import.meta.env.AUTH_DISCORD_ID,
      clientSecret: import.meta.env.AUTH_DISCORD_SECRET,
    }),
  ],
  callbacks: {
    jwt: async ({ token, user }) => {
      if (user) {
        if (user.image) token.picture = user.image;
        if (user.name) token.name = user.name;
        const email = token.email;
        if (email) {
          const dbUser = await prisma.user.upsert({
            where: { email },
            // Provider details seed new accounts; returning players own their profile.
            update: {},
            create: {
              email,
              name: user.name ?? null,
              image: user.image ?? null,
            },
            select: { id: true },
          });
          token.dbUserId = dbUser.id;
        }
      }
      return token;
    },
    session: ({ session, token }) => ({
      ...session,
      user: {
        ...session.user,
        id: token.dbUserId ?? token.sub,
        image: token.picture ?? session.user?.image ?? null,
        name: token.name ?? session.user?.name ?? null,
      },
    }),
  },
} satisfies AuthConfig;
