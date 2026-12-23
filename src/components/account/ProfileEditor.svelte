<script lang="ts">
  import { untrack } from 'svelte';

  import { saveProfile } from '@/components/account/settings';
  import SettingsActions from '@/components/account/SettingsActions.svelte';
  import { initials, MAX_DISPLAY_NAME, validDisplayName } from '@/lib/profile';
  import { cn } from '@/lib/utils';

  import type { Profile } from '@/lib/profile';

  import { beforeNavigate } from '$app/navigation';

  let {
    initial,
    onSave = saveProfile,
    providerImage,
  }: { initial: Profile; onSave?: typeof saveProfile; providerImage: string | null } = $props();
  let nameInput: HTMLInputElement;
  let profile = $state(untrack(() => initial));
  let name = $state(untrack(() => initial.name ?? ''));
  let image = $state(untrack(() => initial.image));
  let busy = $state(false);
  let saved = $state(false);
  let error = $state<Error | null>(null);
  let invalid = $state(false);
  let imageFailed = $state(false);
  const photo = $derived(providerImage ?? profile.image);
  const dirty = $derived(name !== (profile.name ?? '') || image !== profile.image);
  beforeNavigate(({ cancel, willUnload }) => {
    if (!willUnload && (dirty || busy) && !window.confirm('Discard your unsaved changes?'))
      cancel();
  });
  function warn(event: BeforeUnloadEvent) {
    if (dirty || busy) {
      event.preventDefault();
      event.returnValue = true;
    }
  }
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!dirty || busy) return;
    if (!validDisplayName(name)) {
      invalid = true;
      nameInput?.focus();
      return;
    }
    busy = true;
    error = null;
    try {
      const next = await onSave({
        name: name.trim(),
        ...(image !== profile.image && { avatar: image ? 'provider' : 'initials' }),
      });
      profile = next;
      image = next.image;
      name = next.name;
      saved = true;
      window.dispatchEvent(new CustomEvent('mc-profile-saved', { detail: next }));
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error('Could not save your profile.');
    } finally {
      busy = false;
    }
  }
</script>

<svelte:window onbeforeunload={warn} />
<form
  class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-4 sm:gap-x-5"
  onsubmit={submit}
>
  <span
    class="relative grid size-14 place-items-center overflow-hidden rounded-full bg-secondary font-heading text-2xl font-bold text-ring ring-1 ring-border sm:mt-2 sm:size-20 sm:self-start"
  >
    {initials(name)}
    {#if image && !imageFailed}<img
        alt=""
        class="absolute inset-0 size-full object-cover"
        src={image}
        onerror={() => (imageFailed = true)}
      />{/if}
  </span>
  <div class="ob-field min-w-0">
    <label for="display-name">Display name</label>
    <input
      aria-describedby="profile-name-help"
      aria-invalid={invalid}
      autocomplete="nickname"
      class="ob-control max-w-sm"
      disabled={busy}
      id="display-name"
      maxlength={MAX_DISPLAY_NAME}
      name="name"
      oninput={(event) => {
        name = event.currentTarget.value;
        invalid = false;
        saved = false;
      }}
      bind:this={nameInput}
      required
      value={name}
    />
    <span
      aria-live="polite"
      class={cn('text-sm font-normal', invalid ? 'text-destructive' : 'text-muted-foreground')}
      id="profile-name-help"
    >
      {invalid
        ? 'Enter a name, not just spaces.'
        : 'Shown on public decks and in multiplayer sessions.'}
    </span>
  </div>
  <div
    class="col-span-full grid gap-3 sm:col-start-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between"
  >
    <fieldset class="min-w-0" disabled={busy}>
      <legend class="sr-only">Profile picture</legend>
      {#if photo}
        <div class="mc-segments max-sm:grid max-sm:grid-cols-[1.4fr_1fr] [&>label]:min-h-11">
          <label class="cursor-pointer has-focus-visible:outline-2">
            <input
              checked={!!image}
              class="sr-only"
              name="avatar"
              onchange={() => {
                image = photo;
                imageFailed = false;
                saved = false;
              }}
              type="radio"
            />Sign-in photo
          </label>
          <label class="cursor-pointer has-focus-visible:outline-2">
            <input
              checked={!image}
              class="sr-only"
              name="avatar"
              onchange={() => {
                image = null;
                saved = false;
              }}
              type="radio"
            />Initials
          </label>
        </div>
      {:else}<p class="text-sm text-muted-foreground">Using your initials</p>{/if}
    </fieldset>
    <SettingsActions
      alignEnd
      {busy}
      {dirty}
      {error}
      label="Save changes"
      onReset={() => {
        name = profile.name ?? '';
        image = profile.image;
        imageFailed = false;
        invalid = false;
        error = null;
        saved = false;
      }}
      {saved}
    />
  </div>
</form>
