<script lang="ts">
  import { Button, FeedbackCaption, Notice, TextField } from '@chrisjobando/obando-ui/svelte';
  import { tick } from 'svelte';

  import { signInWithReturn } from '@/lib/clientFetch';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const {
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
    error,
    notice,
    email,
    siteKey,
    authPath,
    minPasswordLength,
    maxDisplayName,
    providers,
    message,
  } = $derived(data);

  function focusPlayer(event?: MouseEvent) {
    const frame = window.frameElement;
    if (!frame?.matches('iframe[data-preview-frame]')) return;
    const player = frame.ownerDocument.querySelector<HTMLSelectElement>(
      '[data-preview-tools] #preview-player'
    );
    if (!player) return;
    event?.preventDefault();
    player.focus();
  }

  const href = (page: string) => `/account/${page}?${new URLSearchParams({ callbackUrl })}`;
  let pending = $state('');
  const pendingLabel = $derived(
    signingIn
      ? 'Signing in…'
      : verify
        ? 'Verifying…'
        : create
          ? 'Creating account…'
          : action === 'forgot-password'
            ? 'Sending…'
            : 'Saving…'
  );
  const screenTitle = $derived(
    import.meta.env.DEV && data.preview && !signingIn && action !== 'signout'
      ? 'Sample account'
      : title
  );
</script>

<svelte:window onpageshow={() => (pending = '')} />

<svelte:head>
  <title>{`${screenTitle} · MC Deckbuilder`}</title>{#if siteKey}<script
      async
      src="https://challenges.cloudflare.com/turnstile/v0/api.js"
    ></script>{/if}
</svelte:head>
<main
  class="mx-auto grid w-full max-w-md grow content-center gap-6 px-4 py-8"
  data-sveltekit-reload
>
  <a class="justify-self-center font-heading text-xl font-bold tracking-tight" href="/">
    MC Deckbuilder
  </a>
  <section class="ob-surface mc-panel grid gap-5">
    <h1 class="ob-title">{screenTitle}</h1>
    {#if import.meta.env.DEV && data.preview}
      {#if action === 'signout'}
        <p class="text-muted-foreground">Sign out of this preview and browse as Guest?</p>
        <form action="/_preview/player" data-sveltekit-reload method="post">
          <input name="player" type="hidden" value="guest" />
          <input name="returnTo" type="hidden" value="/" />
          <Button class="w-full" type="submit">Sign out</Button>
        </form>
      {:else}
        <p class="text-sm text-muted-foreground">
          Choose a sample player under
          <a
            class="font-semibold text-ring underline"
            href="#preview-player"
            onclick={focusPlayer}
            {@attach (link) => {
              // A click before hydration sets the fragment before the shell controls mount.
              if (location.hash === link.hash) void tick().then(() => focusPlayer());
            }}
          >
            Browse as
          </a>
          instead of signing in. This preview doesn’t send emails or change passwords.
        </p>
      {/if}
    {:else if action === 'error'}
      <Notice kind="error">
        {#if error === 'Review'}We couldn’t safely match your account. Ask an administrator to
          review the link before signing in again.{:else}We couldn’t sign you in. Try again or
          choose another provider.{/if}
      </Notice>
      <a class="ob-button" href={signInWithReturn(callbackUrl)}>Try again</a>
    {:else}{#if action === 'signout'}
        <p class="text-muted-foreground">Sign out of MC Deckbuilder on this device?</p>
        {#if error}<Notice kind="error">Sign-out failed. Please try again.</Notice>{/if}
        <form action={`${authPath}/signout`} method="post" onsubmit={() => (pending = 'signout')}>
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <input name="callbackUrl" type="hidden" value={callbackUrl} />
          <Button class="w-full" busy={!!pending} type="submit">
            <FeedbackCaption
              phase={pending ? 'sending' : 'idle'}
              label={pending ? 'Signing out…' : 'Sign out'}
            />
          </Button>
        </form>
      {:else}
        {#if create}<p class="text-sm text-muted-foreground">
            Save your decks and join multiplayer sessions. We’ll email you a verification code.
          </p>{/if}
        {#if changing}<p class="text-sm text-muted-foreground">
            If you sign in with Google or Discord and don’t have a password yet, use <a
              class="font-semibold text-ring underline"
              href={href('forgot-password')}
            >
              a reset code
            </a> to set one.
          </p>{/if}
        {#if action === 'forgot-password'}<p class="text-sm text-muted-foreground">
            Enter your account email to request a one-time code.
          </p>{/if}
        {#if verify}<p class="text-sm text-muted-foreground" role="status">
            {#if notice === 'sent'}If your address needs verification, we’ve sent a code.
            {/if}
            Enter the code from your email. Already registered? Sign in or
            <a class="font-semibold text-ring underline" href={href('forgot-password')}>
              reset your password
            </a>.
          </p>{/if}
        {#if reset}<p class="text-sm text-muted-foreground" role="status">
            {#if notice === 'sent'}If an account matches, we’ve sent a reset code.
            {/if}
            Enter the code and choose a new password.
          </p>{/if}
        {#if signingIn && notice === 'changed'}<Notice kind="success">
            Password reset. Sign in with your new password.
          </Notice>{/if}
        {#if error}<Notice kind="error">{message}</Notice>{/if}
        <form
          action={`${authPath}/${signingIn ? 'signin/email' : action}`}
          class="grid min-w-0 gap-4"
          method="post"
          onsubmit={({ submitter }) =>
            (pending = submitter?.hasAttribute('formaction') ? 'resend' : 'email')}
        >
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <input name="callbackUrl" type="hidden" value={callbackUrl} />
          {#if create}<TextField
              label="Display name"
              autocomplete="nickname"
              maxlength={maxDisplayName}
              name="name"
              hint="Shown on public decks and in multiplayer."
              required
            />{/if}
          <TextField
            label="Email address"
            autocomplete="username"
            maxlength={254}
            name="email"
            readonly={changing}
            required
            type="email"
            value={email}
          />
          {#if verify || reset}<TextField
              label={verify ? 'Verification code' : 'Reset code'}
              autocomplete="one-time-code"
              class="tracking-widest tabular-nums"
              inputmode="numeric"
              maxlength={10}
              name="code"
              pattern={'[0-9]{6,10}'}
              required
              type="text"
            />{/if}
          {#if signingIn || changing}<div class="grid gap-1.5">
              <div class="-my-2 flex flex-wrap items-center justify-between gap-x-2 text-sm">
                <label for="current">
                  {#if changing}Current password{:else}Password{/if}
                </label>
                <a class="mc-action" href={href('forgot-password')}>Forgot password?</a>
              </div>
              <input
                autocomplete="current-password"
                class="ob-control"
                id="current"
                name={changing ? 'current' : 'password'}
                required
                type="password"
              />
            </div>{/if}
          {#if create || reset || changing}
            <TextField
              label={create ? 'Password' : 'New password'}
              hint={`Use at least ${minPasswordLength} characters.`}
              autocomplete="new-password"
              minlength={minPasswordLength}
              name="password"
              required
              type="password"
            />
            <TextField
              label={create ? 'Confirm password' : 'Confirm new password'}
              autocomplete="new-password"
              minlength={minPasswordLength}
              name="confirm"
              required
              type="password"
            />
          {/if}
          {#if siteKey}
            <div class="cf-turnstile" data-sitekey={siteKey} data-size="flexible"></div>

            <noscript>Enable JavaScript to complete the security check.</noscript>
          {/if}
          <Button class="w-full" type="submit" busy={pending === 'email'} disabled={!!pending}>
            <FeedbackCaption
              phase={pending === 'email' ? 'sending' : 'idle'}
              label={pending === 'email' ? pendingLabel : submitLabel}
            />
          </Button>
          {#if verify}<Button
              class="justify-self-center"
              variant="secondary"
              busy={pending === 'resend'}
              disabled={!!pending}
              formaction={`${authPath}/resend`}
              formnovalidate
              type="submit"
            >
              <FeedbackCaption
                phase={pending === 'resend' ? 'sending' : 'idle'}
                label={pending === 'resend' ? 'Sending…' : 'Resend code'}
              />
            </Button>{/if}
        </form>
        {#if signingIn}
          <p class="-my-3 flex flex-wrap items-center justify-center gap-x-2 text-sm">
            New here? <a class="mc-action" href={href('signup')}>Create an account</a>
          </p>
          <div class="flex items-center gap-3 text-sm text-muted-foreground">
            <hr class="grow" />
            or
            <hr class="grow" />
          </div>
          <div class="grid gap-2">
            {#each providers as provider (provider.id)}<form
                action={`${authPath}/signin/${provider.id}`}
                method="post"
                target="_top"
                onsubmit={() => (pending = provider.id)}
              >
                <input name="csrfToken" type="hidden" value={csrfToken} />
                <input name="callbackUrl" type="hidden" value={callbackUrl} />
                <Button
                  class="w-full"
                  busy={pending === provider.id}
                  disabled={!!pending}
                  variant="secondary"
                  type="submit"
                >
                  <FeedbackCaption
                    phase={pending === provider.id ? 'sending' : 'idle'}
                    label={pending === provider.id
                      ? 'Signing in…'
                      : `Sign in with ${provider.name}`}
                  />
                </Button>
              </form>{/each}
          </div>
        {/if}
        {#if !signingIn}<div
            class="flex flex-wrap items-center justify-center gap-x-5 border-t pt-2 text-sm"
          >
            {#if changing}<a class="mc-action" href="/profile">Back to profile</a>{:else}<a
                class="mc-action"
                href={href('signin')}
              >
                {#if create}Already have an account? Sign in{:else}Back to sign in{/if}
              </a>{/if}
            {#if reset}<a class="mc-action" href={href('forgot-password')}>
                Request a new code
              </a>{/if}
            {#if action === 'forgot-password'}<a class="mc-action" href={href('reset-password')}>
                I have a code
              </a>{/if}
            {#if create}<a class="mc-action" href={href('verify')}>
                I have a verification code
              </a>{/if}
          </div>{/if}
      {/if}{/if}
    {#if (import.meta.env.DEV && data.preview) || signingIn || action === 'error' || action === 'signout'}<a
        class="mc-action justify-self-center"
        href="/"
      >
        Back to home
      </a>{/if}
  </section>
  <div class="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
    <a class="mc-action" href="/privacy">Privacy policy</a>
    <a class="mc-action" href="/terms">Terms of use</a>
  </div>
</main>
