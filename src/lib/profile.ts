export const MAX_DISPLAY_NAME = 50;

export type Profile = {
  image: string | null;
  name: string | null;
};

export type ProfileEdit = {
  avatar?: 'initials' | 'provider';
  name: string;
};

declare global {
  interface WindowEventMap {
    'mc-profile-saved': CustomEvent<Profile>;
  }
}

export function feedbackKey(viewerId: string) {
  return `mc:suggestions:${viewerId}`;
}

export function initials(name: string | null) {
  const parts = name?.trim().split(/\s+/);
  if (!parts?.[0]) return '?';
  const words = parts.length === 1 ? parts : [parts[0], parts[parts.length - 1]];
  return words
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();
}

export function validDisplayName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    !!value.trim() &&
    value.trim().length <= MAX_DISPLAY_NAME &&
    !/\p{Cc}/u.test(value)
  );
}
