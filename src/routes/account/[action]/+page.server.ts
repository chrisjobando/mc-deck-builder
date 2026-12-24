import { error, redirect } from '@sveltejs/kit';

import { getUser } from '@/lib/auth';
import {
  AUTH_PATH,
  callbackPath,
  cookieName,
  formToken,
  MIN_PASSWORD_LENGTH,
  PROVIDERS,
} from '@/lib/authConfig';
import { signInWithReturn } from '@/lib/clientFetch';
import { MAX_DISPLAY_NAME } from '@/lib/profile';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const { action } = event.params;
  const pages: Record<string, [string, string]> = {
    signin: ['Sign in', 'Sign in'],
    signup: ['Create an account', 'Create account'],
    verify: ['Verify your email', 'Verify and sign in'],
    'forgot-password': ['Forgot your password?', 'Send reset code'],
    'reset-password': ['Reset your password', 'Reset password'],
    'change-password': ['Change password', 'Save new password'],
    signout: ['Sign out', 'Sign out'],
    error: ['Sign-in problem', 'Try again'],
  };
  if (!Object.hasOwn(pages, action)) error(404, 'Page not found');
  event.setHeaders({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'same-origin' });
  const [title, submitLabel] = pages[action];
  const signingIn = action === 'signin';
  const changing = action === 'change-password';
  const reset = action === 'reset-password';
  const create = action === 'signup';
  const verify = action === 'verify';
  const viewer = changing ? await getUser(event) : null;
  if (changing && !viewer) redirect(302, signInWithReturn('/account/change-password'));
  const callbackUrl = callbackPath(event.url.searchParams.get('callbackUrl'), event.url);
  const demo = import.meta.env.DEV && !!event.locals.preview;
  const csrfToken = demo || action === 'error' ? undefined : formToken(event);
  const issue = event.url.searchParams.get('error');
  const notice = event.url.searchParams.get('notice');
  const email = demo
    ? ''
    : (viewer?.email ?? event.cookies.get(cookieName(event.url, 'email')) ?? '');
  const messages: Record<string, string> = {
    captcha: 'Complete the security check and try again.',
    code: 'That code is invalid or expired. Check the latest email or request a new code.',
    credentials: 'Email or password not recognized. Try again or reset your password.',
    current: 'Check your current password, or request a reset code by email.',
    email: 'Enter a valid email address.',
    expired: 'Sign in again to change your password.',
    limit: 'Too many requests. Wait a few minutes before trying again.',
    match: 'The passwords do not match. Enter both again.',
    name: `Enter a display name of 1-${MAX_DISPLAY_NAME} characters.`,
    password: `Use at least ${MIN_PASSWORD_LENGTH} characters and no more than 72 bytes.`,
    reset: 'Your password was not changed. Request a fresh code and choose a different password.',
    signup: 'Could not create the account. Check your details and try again.',
    unavailable: 'Account services are unavailable. Please try again later.',
    update: 'Your password was not changed. Please try again.',
    weak: 'Choose a stronger password you have not used here before.',
  };
  return {
    action,
    title,
    submitLabel,
    signingIn,
    changing,
    reset,
    create,
    verify,
    callbackUrl,
    csrfToken,
    error: issue,
    notice,
    email,
    siteKey: demo ? undefined : import.meta.env.PUBLIC_TURNSTILE_SITE_KEY,
    authPath: AUTH_PATH,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxDisplayName: MAX_DISPLAY_NAME,
    providers: demo ? [] : PROVIDERS,
    message: issue ? (messages[issue] ?? 'Sign-in failed. Please try again.') : null,
  };
};
