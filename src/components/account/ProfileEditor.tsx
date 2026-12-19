import { useState } from 'react';

import { saveProfile, useUnsavedSettings } from '@/components/account/settings';
import SettingsActions from '@/components/account/SettingsActions';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { initials, MAX_DISPLAY_NAME, validDisplayName } from '@/lib/profile';
import { cn } from '@/lib/utils';

import type { FormEvent } from 'react';

import type { Profile } from '@/lib/profile';

export default function ProfileEditor({ initial, onSave = saveProfile, providerImage }: Props) {
  const [profile, setProfile] = useState(initial);
  const [name, setName] = useState(initial.name ?? '');
  const [image, setImage] = useState(initial.image);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [invalid, setInvalid] = useState(false);
  const photo = providerImage ?? profile.image;
  const dirty = name !== (profile.name ?? '') || image !== profile.image;
  useUnsavedSettings(dirty || busy);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || busy) return;
    if (!validDisplayName(name)) {
      setInvalid(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await onSave({
        name: name.trim(),
        ...(image !== profile.image && { avatar: image ? 'provider' : 'initials' }),
      });
      setProfile(next);
      setImage(next.image);
      setName(next.name);
      setSaved(true);
      window.dispatchEvent(new CustomEvent('mc-profile-saved', { detail: next }));
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ob-surface mc-panel space-y-5 p-5 sm:p-6" onSubmit={submit}>
      <fieldset className="min-w-0 space-y-5" disabled={busy}>
        <legend className="mb-3 text-xl font-semibold">Player profile</legend>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar className="size-20 ring-1 ring-border">
            {image && <AvatarImage alt="" src={image} />}
            <AvatarFallback className="bg-secondary font-heading text-2xl font-bold text-ring">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          <fieldset className="min-w-0">
            <legend className="sr-only">Profile picture</legend>
            {photo ? (
              <div className="mc-segments">
                <label className="cursor-pointer has-focus-visible:outline-2">
                  <input
                    checked={!!image}
                    className="sr-only"
                    name="avatar"
                    onChange={() => setImage(photo)}
                    type="radio"
                  />
                  Sign-in photo
                </label>
                <label className="cursor-pointer has-focus-visible:outline-2">
                  <input
                    checked={!image}
                    className="sr-only"
                    name="avatar"
                    onChange={() => setImage(null)}
                    type="radio"
                  />
                  Initials
                </label>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Using your initials</p>
            )}
          </fieldset>
        </div>
        <div className="ob-field">
          <label htmlFor="display-name">Display name</label>
          <input
            aria-describedby="profile-name-help"
            aria-invalid={invalid}
            autoComplete="nickname"
            className="ob-control"
            id="display-name"
            maxLength={MAX_DISPLAY_NAME}
            onChange={(event) => {
              setName(event.target.value);
              setInvalid(false);
            }}
            required
            value={name}
          />
          <span
            className={cn(
              'text-sm font-normal',
              invalid ? 'text-destructive' : 'text-muted-foreground'
            )}
            id="profile-name-help"
          >
            {invalid
              ? 'Enter a name, not just spaces.'
              : 'This name appears on your public decks and in multiplayer sessions.'}
          </span>
        </div>
      </fieldset>
      <SettingsActions
        busy={busy}
        dirty={dirty}
        error={error}
        label="Save profile"
        onReset={() => {
          setName(profile.name ?? '');
          setImage(profile.image);
          setInvalid(false);
          setError(null);
          setSaved(false);
        }}
        saved={saved}
      />
    </form>
  );
}

type Props = {
  initial: Profile;
  onSave?: typeof saveProfile;
  providerImage: string | null;
};
