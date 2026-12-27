<script lang="ts">
  import { Link } from '@chrisjobando/obando-ui/svelte';

  import ErrorAlert from '@/components/app/ErrorAlert.svelte';
  import { ApiError, signInWithReturn } from '@/lib/clientFetch';

  import { resolve } from '$app/paths';
  let { error }: { error: Error } = $props();
</script>

<ErrorAlert title={error.message}>
  {#snippet description()}
    {#if error instanceof ApiError && error.status === 401}
      <Link
        href={resolve(
          `/api/auth/[...auth]?${signInWithReturn(location.pathname + location.search).split('?')[1]}`,
          { auth: 'signin' }
        )}
        rel="noopener noreferrer"
        target="_blank"
      >
        Sign in (new tab)
      </Link>, then retry here.
    {/if}
  {/snippet}
</ErrorAlert>
