/**
 * Browser-side fetch helper. Throws `ApiError` on non-2xx responses so callers
 * can `try/catch` instead of inspecting `res.ok` everywhere.
 *
 * - 204 returns `undefined as T`.
 * - JSON responses are parsed.
 * - Plain-text errors are surfaced in `ApiError.message`.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function safeFetch<T = unknown>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(input, init);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApiError(res.status, text || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) return (await res.json()) as T;
  return (await res.text()) as unknown as T;
}

/**
 * Build the auth-astro sign-in URL with a `callbackUrl` round-trip.
 * Use on public pages so write-CTAs deep-link the user back after sign-in.
 *
 * Example: `<a href={signInWithReturn('/build?hero=02001')}>Sign in to build</a>`
 */
export function signInWithReturn(returnTo: string): string {
  const params = new URLSearchParams({ callbackUrl: returnTo });
  return `/api/auth/signin?${params.toString()}`;
}
