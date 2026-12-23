import { getUser, resolveAccount } from '@/lib/auth';
import {
  AUTH_PATH,
  authClient,
  callbackPath,
  cookieName,
  cookieOptions,
  formToken,
  PROVIDERS,
} from '@/lib/authConfig';
import { EMAIL_ACTIONS, emailAuth } from '@/lib/emailAuth';

import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async (context) => {
  const { cookies, params, url } = context;
  const action = params.auth;
  if (action === 'session') {
    const user = await getUser(context);
    return Response.json(user ? { user } : null);
  }
  if (action === 'csrf') return Response.json({ csrfToken: formToken(context) });
  if (action === 'providers') {
    const base = `${url.origin}${AUTH_PATH}`;
    return Response.json(
      Object.fromEntries(
        PROVIDERS.map(({ id, name }) => [
          id,
          {
            id,
            name,
            type: 'oauth',
            signinUrl: `${base}/signin/${id}`,
            callbackUrl: `${base}/callback/${id}`,
          },
        ])
      )
    );
  }
  if (action === 'signin' || action === 'signout' || action === 'error') {
    const query = new URLSearchParams({
      callbackUrl: callbackPath(url.searchParams.get('callbackUrl'), url),
    });
    if (url.searchParams.has('error')) query.set('error', 'SignIn');
    return redirect(`/account/${action}?${query}`);
  }

  const provider = PROVIDERS.find(({ id }) => action === `callback/${id}`);
  if (!provider) return new Response(null, { status: 404 });
  const key = cookieName(url, 'return');
  const flow = cookies.get(key);
  if (!flow?.startsWith(`${provider.id}:`)) return redirect('/account/error');
  cookies.delete(key, cookieOptions(url));
  const destination = callbackPath(flow.slice(provider.id.length + 1), url);
  const failure = `/account/error?${new URLSearchParams({ callbackUrl: destination })}`;
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.has('error')) return redirect(failure);

  const auth = authClient(context);
  const { error } = await auth.exchangeCodeForSession(code);
  if (error) return redirect(failure);
  if (!(await resolveAccount(auth, provider.id))) {
    await auth.signOut({ scope: 'local' });
    return redirect(`${failure}&error=Review`);
  }
  cookies.delete(cookieName(url, 'email'), cookieOptions(url));
  return redirect(destination);
};

export const POST: RequestHandler = async (context) => {
  const { cookies, params, request, url } = context;
  const provider = PROVIDERS.find(({ id }) => params.auth === `signin/${id}`);
  const emailAction = EMAIL_ACTIONS.find((action) => action === params.auth);
  if (!provider && !emailAction && params.auth !== 'signout')
    return new Response(null, { status: 404 });
  if (request.headers.get('origin') !== url.origin) return new Response(null, { status: 403 });
  const form = await request.formData().catch(() => null);
  const token = cookies.get(cookieName(url, 'csrf'));
  if (!form || !token || token !== form.get('csrfToken'))
    return new Response(null, { status: 403 });

  const destination = callbackPath(form.get('callbackUrl'), url);
  if (emailAction) return emailAuth(context, emailAction, form, destination);
  const key = cookieName(url, 'return');
  const auth = authClient(context);
  if (!provider) {
    cookies.delete(key, cookieOptions(url));
    cookies.delete(cookieName(url, 'email'), cookieOptions(url));
    const { error } = await auth.signOut({ scope: 'local' });
    if (error) return redirect('/account/signout?error=SignOut');
    return redirect(new URL(destination, url.origin).href);
  }

  const { data, error } = await auth.signInWithOAuth({
    provider: provider.id,
    options: {
      redirectTo: `${url.origin}${AUTH_PATH}/callback/${provider.id}`,
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) return redirect('/account/error');
  cookies.set(key, `${provider.id}:${destination}`, { ...cookieOptions(url), maxAge: 600 });
  return redirect(data.url);
};

function redirect(location: string, status = 302) {
  return new Response(null, { status, headers: { Location: location } });
}
