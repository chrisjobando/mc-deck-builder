import { setTimeout as delay } from 'node:timers/promises';

export const MARVELCDB_BASE = 'https://marvelcdb.com';
const MAX_FETCH_ATTEMPTS = 4;

export class MarvelCDBHttpError extends Error {
  constructor(
    url: string,
    readonly status: number
  ) {
    super(`Failed to fetch ${url}: HTTP ${status}`);
  }
}

export async function fetchJson<T>(url: string): Promise<T> {
  console.log(`Fetching ${url}...`);
  for (let attempt = 1; ; attempt++) {
    let waitMs = 1000 * 2 ** (attempt - 1);
    let reason: string;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) return await res.json();

      await res.body?.cancel();
      if (res.status !== 408 && res.status !== 429 && res.status < 500) {
        throw new MarvelCDBHttpError(url, res.status);
      }
      reason = `HTTP ${res.status}`;
      const retryAfter = res.headers.get('retry-after');
      if (retryAfter) {
        const ms = /^\d+$/.test(retryAfter)
          ? Number(retryAfter) * 1000
          : Date.parse(retryAfter) - Date.now();
        if (ms > 60_000) throw new Error(`${url}: ${reason}, retry after ${retryAfter}`);
        if (ms > waitMs) waitMs = ms;
      }
    } catch (error) {
      if (!(
        error instanceof TypeError ||
        (error instanceof Error && error.name === 'TimeoutError')
      )) {
        throw error;
      }
      reason = error.cause instanceof Error ? error.cause.message : error.message;
    }

    if (attempt === MAX_FETCH_ATTEMPTS) {
      throw new Error(`Failed to fetch ${url} after ${attempt} attempts: ${reason}`);
    }
    console.warn(
      `${url}: ${reason}. Retrying in ${waitMs}ms (${attempt + 1}/${MAX_FETCH_ATTEMPTS})`
    );
    await delay(waitMs);
  }
}
