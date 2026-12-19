import { useEffect } from 'react';

import { ApiError } from '@/lib/clientFetch';
import { isRecord } from '@/lib/deckInput';

import type { CollectionSettings } from '@/lib/packs';
import type { ProfileEdit } from '@/lib/profile';

export async function saveCollection(settings: CollectionSettings) {
  const result = await update('/api/user/collection', settings);
  if (
    result.collectionTracking !== settings.collectionTracking ||
    !Array.isArray(result.ownedPacks) ||
    !result.ownedPacks.every((code) => typeof code === 'string')
  ) {
    throw new Error('The server did not confirm the saved collection.');
  }
  return { collectionTracking: result.collectionTracking, ownedPacks: result.ownedPacks };
}

export async function saveProfile(edit: ProfileEdit) {
  const { name, image } = await update('/api/user/profile', edit);
  if (typeof name !== 'string' || (image !== null && typeof image !== 'string')) {
    throw new Error('The server did not confirm the saved profile.');
  }
  return { name, image };
}

async function update(url: string, data: ProfileEdit | CollectionSettings) {
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    redirect: 'manual',
  });
  if (
    response.type === 'opaqueredirect' ||
    response.redirected ||
    response.status === 302 ||
    response.status === 401
  ) {
    throw new ApiError(401, 'Your session expired. Sign in in another tab and retry here.');
  }
  const result: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  if (!response.ok || !isRecord(result)) {
    throw new ApiError(
      response.status,
      isRecord(result) && typeof result.error === 'string'
        ? result.error
        : 'Your changes were not confirmed. Please try again.'
    );
  }
  return result;
}

export function useUnsavedSettings(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
