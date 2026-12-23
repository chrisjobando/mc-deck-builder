<script lang="ts">
  import { onMount } from 'svelte';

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
  const href = (page: string) => `/account/${page}?${new URLSearchParams({ callbackUrl })}`;
  onMount(() => {
    const forms = [...document.querySelectorAll<HTMLFormElement>('main form')];
    function submit(event: SubmitEvent) {
      for (const button of document.querySelectorAll<HTMLButtonElement>('main form button')) {
        button.disabled = true;
        if (button === event.submitter) {
          button.dataset.label = button.textContent ?? '';
          button.textContent = button.dataset.pending ?? 'Working...';
        }
      }
    }
    function restore() {
      for (const button of document.querySelectorAll<HTMLButtonElement>('main form button')) {
        button.disabled = false;
        if (button.dataset.label) button.textContent = button.dataset.label;
      }
    }
    forms.forEach((form) => form.addEventListener('submit', submit));
    window.addEventListener('pageshow', restore);
    return () => {
      forms.forEach((form) => form.removeEventListener('submit', submit));
      window.removeEventListener('pageshow', restore);
    };
  });
</script>

<svelte:head>
  <title>{`${title} · MC Deckbuilder`}</title>{#if siteKey}<script
      async
      src="https://challenges.cloudflare.com/turnstile/v0/api.js"
    ></script>{/if}
</svelte:head>
<main class="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-4 py-8" data-sveltekit-reload>
  <a class="justify-self-center font-heading text-xl font-bold tracking-tight" href="/">
    MC Deckbuilder
  </a>
  <section class="ob-surface mc-panel grid gap-5">
    <h1 class="ob-title">{title}</h1>
    {#if action === 'error'}
      <p class="ob-notice" data-kind="error" role="alert">
        {#if error === 'Review'}We couldn’t safely match your account. Ask an administrator to
          review the link before signing in again.{:else}We couldn’t sign you in. Try again or
          choose another provider.{/if}
      </p>
      <a class="ob-button" href={signInWithReturn(callbackUrl)}>Try again</a>
    {:else}{#if action === 'signout'}
        <p class="text-muted-foreground">Sign out of MC Deckbuilder on this device?</p>
        {#if error}<p class="ob-notice" data-kind="error" role="alert">
            Sign-out failed. Please try again.
          </p>{/if}
        <form action={`${authPath}/signout`} method="post">
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <input name="callbackUrl" type="hidden" value={callbackUrl} />
          <button class="ob-button w-full" data-pending="Signing out…" type="submit">
            <span>Sign out</span>
          </button>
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
        {#if signingIn && notice === 'changed'}<p class="ob-notice" role="status">
            Password reset. Sign in with your new password.
          </p>{/if}
        {#if error}<p class="ob-notice" data-kind="error" role="alert">
            {message}
          </p>{/if}
        <form
          action={`${authPath}/${signingIn ? 'signin/email' : action}`}
          class="grid min-w-0 gap-4"
          method="post"
        >
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <input name="callbackUrl" type="hidden" value={callbackUrl} />
          {#if create}<label class="ob-field">
              <span>Display name</span>
              <input
                autocomplete="nickname"
                class="ob-control"
                maxlength={maxDisplayName}
                name="name"
                required
              />
              <span class="text-sm font-normal text-muted-foreground">
                Shown on public decks and in multiplayer.
              </span>
            </label>{/if}
          <label class="ob-field min-w-0">
            <span>Email address</span>
            <input
              autocomplete="username"
              class="ob-control"
              maxlength="254"
              name="email"
              readonly={changing}
              required
              type="email"
              value={email}
            />
          </label>
          {#if verify || reset}<label class="ob-field">
              <span>
                {#if verify}Verification code{:else}Reset code{/if}
              </span>
              <input
                autocomplete="one-time-code"
                class="ob-control tracking-widest tabular-nums"
                inputmode="numeric"
                maxlength="10"
                name="code"
                pattern={'[0-9]{6,10}'}
                required
                type="text"
              />
            </label>{/if}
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
            <label class="ob-field">
              <span>
                {#if create}Password{:else}New password{/if}
              </span>
              <input
                aria-describedby="password-hint"
                autocomplete="new-password"
                class="ob-control"
                minlength={minPasswordLength}
                name="password"
                required
                type="password"
              />
              <span class="text-sm font-normal text-muted-foreground" id="password-hint">
                Use at least {minPasswordLength} characters.
              </span>
            </label>
            <label class="ob-field">
              <span>
                Confirm {#if create}password{:else}new password{/if}
              </span>
              <input
                autocomplete="new-password"
                class="ob-control"
                minlength={minPasswordLength}
                name="confirm"
                required
                type="password"
              />
            </label>
          {/if}
          {#if siteKey}
            <div class="cf-turnstile" data-sitekey={siteKey} data-size="flexible"></div>

            <noscript>Enable JavaScript to complete the security check.</noscript>
          {/if}
          <button
            class="ob-button w-full"
            data-pending={signingIn
              ? 'Signing in…'
              : verify
                ? 'Verifying…'
                : create
                  ? 'Creating account…'
                  : action === 'forgot-password'
                    ? 'Sending…'
                    : 'Saving…'}
            type="submit"
          >
            <span>{submitLabel}</span>
          </button>
          {#if verify}<button
              class="mc-action justify-self-center"
              data-pending="Sending…"
              formaction={`${authPath}/resend`}
              formnovalidate
              type="submit"
            >
              Resend code
            </button>{/if}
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
              >
                <input name="csrfToken" type="hidden" value={csrfToken} />
                <input name="callbackUrl" type="hidden" value={callbackUrl} />
                <button
                  class="ob-button w-full"
                  data-pending="Signing in…"
                  data-variant="secondary"
                  type="submit"
                >
                  <span>Sign in with {provider.name}</span>
                </button>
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
    {#if signingIn || action === 'error' || action === 'signout'}<a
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
