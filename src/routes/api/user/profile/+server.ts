import { requireAuth } from '@/lib/auth';
import { rpc } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { MAX_DISPLAY_NAME, validDisplayName } from '@/lib/profile';

import type { RequestHandler } from '@sveltejs/kit';

import type { Profile } from '@/lib/profile';

export const PUT: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });

  let body: unknown;
  try {
    body = await context.request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  if (!isRecord(body) || !validDisplayName(body.name)) {
    return Response.json(
      { error: `Enter a display name of 1–${MAX_DISPLAY_NAME} characters.` },
      { status: 400 }
    );
  }

  const { avatar } = body;
  if (avatar !== undefined && avatar !== 'provider' && avatar !== 'initials') {
    return Response.json({ error: 'Choose your sign-in photo or initials.' }, { status: 400 });
  }
  if (avatar === 'provider' && !user.image) {
    return Response.json({ error: 'Your sign-in photo is unavailable.' }, { status: 400 });
  }
  const profile = await rpc<Profile | null>('mc_update_profile', {
    p_user_id: user.id,
    p_profile: {
      name: body.name.trim(),
      ...(avatar !== undefined && { image: avatar === 'initials' ? null : user.image }),
    },
  });
  if (!profile) return new Response(null, { status: 401 });
  return Response.json(profile);
};
