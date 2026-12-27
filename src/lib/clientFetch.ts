export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function needsSignIn(response: Response) {
  return (
    response.type === 'opaqueredirect' ||
    response.redirected ||
    response.status === 302 ||
    response.status === 401
  );
}

/**
 * Build the sign-in URL with a `callbackUrl` round-trip.
 * Use on public pages so write-CTAs deep-link the user back after sign-in.
 *
 * Example: `<a href={signInWithReturn('/build?hero=02001')}>Sign in to build</a>`
 */
export function signInWithReturn(returnTo: string): string {
  const params = new URLSearchParams({ callbackUrl: returnTo });
  return `/api/auth/signin?${params.toString()}`;
}
