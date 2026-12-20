import { useRef, useState } from 'react';

import { saveProfile, useUnsavedSettings } from '@/components/account/settings';
import SettingsActions from '@/components/account/SettingsActions';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { initials, MAX_DISPLAY_NAME, validDisplayName } from '@/lib/profile';
import { cn } from '@/lib/utils';

import type { FormEvent } from 'react';

import type { Profile } from '@/lib/profile';

export default function ProfileEditor({ initial, onSave = saveProfile, providerImage }: Props) {
  const nameInput = useRef<HTMLInputElement>(null);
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
      nameInput.current?.focus();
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
    <form
      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-4 sm:gap-x-5"
      onSubmit={submit}
    >
      <Avatar className="size-14 ring-1 ring-border sm:mt-2 sm:size-20 sm:self-start">
        {image && <AvatarImage alt="" src={image} />}
        <AvatarFallback className="bg-secondary font-heading text-2xl font-bold text-ring">
          {initials(name)}
        </AvatarFallback>
      </Avatar>
      <div className="ob-field min-w-0">
        <label htmlFor="display-name">Display name</label>
        <input
          aria-describedby="profile-name-help"
          aria-invalid={invalid}
          autoComplete="nickname"
          className="ob-control max-w-sm"
          disabled={busy}
          id="display-name"
          maxLength={MAX_DISPLAY_NAME}
          name="name"
          onChange={(event) => {
            setName(event.target.value);
            setInvalid(false);
            setSaved(false);
          }}
          ref={nameInput}
          required
          value={name}
        />
        <span
          aria-live="polite"
          className={cn(
            'text-sm font-normal',
            invalid ? 'text-destructive' : 'text-muted-foreground'
          )}
          id="profile-name-help"
        >
          {invalid
            ? 'Enter a name, not just spaces.'
            : 'Shown on public decks and in multiplayer sessions.'}
        </span>
      </div>
      <div className="col-span-full grid gap-3 sm:col-start-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
        <fieldset className="min-w-0" disabled={busy}>
          <legend className="sr-only">Profile picture</legend>
          {photo ? (
            <div className="mc-segments max-sm:grid max-sm:grid-cols-[1.4fr_1fr] [&>label]:min-h-11">
              <label className="cursor-pointer has-focus-visible:outline-2">
                <input
                  checked={!!image}
                  className="sr-only"
                  name="avatar"
                  onChange={() => {
                    setImage(photo);
                    setSaved(false);
                  }}
                  type="radio"
                />
                Sign-in photo
              </label>
              <label className="cursor-pointer has-focus-visible:outline-2">
                <input
                  checked={!image}
                  className="sr-only"
                  name="avatar"
                  onChange={() => {
                    setImage(null);
                    setSaved(false);
                  }}
                  type="radio"
                />
                Initials
              </label>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Using your initials</p>
          )}
        </fieldset>
        <SettingsActions
          alignEnd
          busy={busy}
          dirty={dirty}
          error={error}
          label="Save changes"
          onReset={() => {
            setName(profile.name ?? '');
            setImage(profile.image);
            setInvalid(false);
            setError(null);
            setSaved(false);
          }}
          saved={saved}
        />
      </div>
    </form>
  );
}

type Props = {
  initial: Profile;
  onSave?: typeof saveProfile;
  providerImage: string | null;
};
