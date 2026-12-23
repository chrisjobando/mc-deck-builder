import { createClient } from '@supabase/supabase-js';

import { resolveAccount } from '@/lib/auth';
import { authClient, cookieName, cookieOptions, MIN_PASSWORD_LENGTH } from '@/lib/authConfig';
import { validDisplayName } from '@/lib/profile';

import type { RequestEvent } from '@sveltejs/kit';

export const EMAIL_ACTIONS = [
  'signin/email',
  'signup',
  'verify',
  'resend',
  'forgot-password',
  'reset-password',
  'change-password',
] as const;

type EmailAction = (typeof EMAIL_ACTIONS)[number];

export async function emailAuth(
  context: RequestEvent,
  action: EmailAction,
  form: FormData,
  destination: string
) {
  const { cookies, url } = context;
  const page = action === 'signin/email' ? 'signin' : action === 'resend' ? 'verify' : action;
  const address = cookieName(url, 'email');
  const value = (key: string) => {
    const entry = form.get(key);
    return typeof entry === 'string' ? entry : '';
  };
  const email = value('email').trim().toLowerCase();
  const password = value('password');
  const code = value('code').trim();
  const captchaToken = value('cf-turnstile-response') || undefined;
  const options = { captchaToken };
  function go(next: string, state: { error?: string; notice?: string } = {}) {
    const query = new URLSearchParams({ callbackUrl: destination, ...state });
    return new Response(null, { status: 303, headers: { Location: `/account/${next}?${query}` } });
  }
  function failed(error: { code?: string; status?: number }, fallback: string) {
    if (error.status === 429 || error.code?.startsWith('over_'))
      return go(page, { error: 'limit' });
    if (error.code === 'captcha_failed') return go(page, { error: 'captcha' });
    if (error.code === 'weak_password' || error.code === 'same_password')
      return go(page, { error: 'weak' });
    if (!error.status || error.status >= 500) return go(page, { error: 'unavailable' });
    return go(page, { error: fallback });
  }
  if (action !== 'change-password') {
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return go(page, { error: 'email' });
    cookies.set(address, email, { ...cookieOptions(url), maxAge: 900 });
  }
  if (import.meta.env.PUBLIC_TURNSTILE_SITE_KEY && !captchaToken)
    return go(page, { error: 'captcha' });
  if (action === 'signup' || action === 'reset-password' || action === 'change-password') {
    if (
      Array.from(password).length < MIN_PASSWORD_LENGTH ||
      new TextEncoder().encode(password).length > 72
    )
      return go(page, { error: 'password' });
    if (password !== value('confirm')) return go(page, { error: 'match' });
  }
  if ((action === 'verify' || action === 'reset-password') && !/^\d{6,10}$/.test(code))
    return go(page, { error: 'code' });

  if (action === 'change-password') {
    const auth = authClient(context);
    const current = value('current');
    if (!current) return go(page, { error: 'current' });
    const {
      data: { user },
      error,
    } = await auth.getUser();
    if (error || !user?.email_confirmed_at || !user.email)
      return go('signin', { error: 'expired' });
    const check = await auth.signInWithPassword({ email: user.email, password: current, options });
    if (check.error) return failed(check.error, 'current');
    if (check.data.user.id !== user.id) {
      await auth.signOut({ scope: 'local' });
      return go('signin', { error: 'expired' });
    }
    const update = await auth.updateUser({ password, current_password: current });
    if (update.error) return failed(update.error, 'update');
    return new Response(null, { status: 303, headers: { Location: '/profile?password=changed' } });
  }

  if (action === 'signin/email' || action === 'verify') {
    const auth = authClient(context);
    if (action === 'signin/email' && !password) return go(page, { error: 'credentials' });
    const result =
      action === 'verify'
        ? await auth.verifyOtp({ type: 'signup', email, token: code, options })
        : await auth.signInWithPassword({ email, password, options });
    if (result.error?.code === 'email_not_confirmed') return go('verify', { notice: 'pending' });
    if (result.error) return failed(result.error, action === 'verify' ? 'code' : 'credentials');
    if (
      !result.data.session ||
      !(await resolveAccount(auth, action === 'verify' ? 'email' : undefined))
    ) {
      await auth.signOut({ scope: 'local' });
      return go('error', { error: 'Review' });
    }
    cookies.delete(address, cookieOptions(url));
    return new Response(null, { status: 303, headers: { Location: destination } });
  }

  // Signup and recovery must not replace an existing browser session. Email
  // codes are verified directly, so no OAuth verifier cookie is required here.
  const { auth } = createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
  );
  if (action === 'reset-password') {
    const result = await auth.verifyOtp({ email, token: code, type: 'recovery', options });
    if (result.error) return failed(result.error, 'code');
    if (!result.data.session) return go(page, { error: 'code' });
    try {
      if (result.data.user?.email?.toLowerCase() !== email) return go(page, { error: 'code' });
      const update = await auth.updateUser({ password });
      if (update.error) return go('forgot-password', { error: 'reset' });
      cookies.delete(address, cookieOptions(url));
      return go('signin', { notice: 'changed' });
    } finally {
      const { error } = await auth.signOut({ scope: 'local' });
      if (error) console.error('Could not end temporary recovery session.', error.status);
    }
  }
  if (action === 'forgot-password') {
    const { error } = await auth.resetPasswordForEmail(email, options);
    if (error && error.code !== 'user_not_found') return failed(error, 'unavailable');
    return go('reset-password', { notice: 'sent' });
  }
  const name = value('name').trim();
  if (action === 'signup' && !validDisplayName(name)) return go(page, { error: 'name' });
  const { error } =
    action === 'resend'
      ? await auth.resend({ type: 'signup', email, options })
      : await auth.signUp({
          email,
          password,
          options: { ...options, data: { display_name: name } },
        });
  if (
    error &&
    !['user_already_exists', 'email_exists', 'user_not_found', 'email_already_confirmed'].includes(
      error.code ?? ''
    )
  )
    return failed(error, 'signup');
  return go('verify', { notice: 'sent' });
}
