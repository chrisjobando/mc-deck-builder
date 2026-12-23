<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { Check, Save } from '@lucide/svelte';

  import ErrorAlert from '@/components/app/ErrorAlert.svelte';
  import { ApiError, signInWithReturn } from '@/lib/clientFetch';
  import { cn } from '@/lib/utils';

  let {
    alignEnd = false,
    allowInitialSave = false,
    busy,
    dirty,
    error,
    label,
    onReset,
    saved,
  }: {
    alignEnd?: boolean;
    allowInitialSave?: boolean;
    busy: boolean;
    dirty: boolean;
    error: Error | null;
    label: string;
    onReset: () => void;
    saved: boolean;
  } = $props();
</script>

{#snippet submit()}
  <Button disabled={(!dirty && !allowInitialSave) || busy} type="submit">
    <Save aria-hidden="true" class="size-4" /><span>{busy ? 'Saving…' : label}</span>
  </Button>
{/snippet}
<div class="space-y-2">
  {#if error}
    <ErrorAlert title={error.message} />
    {#if error instanceof ApiError && error.status === 401}
      <a
        class="underline"
        href={signInWithReturn(
          typeof window === 'undefined' ? '/profile' : window.location.pathname
        )}
        rel="noopener noreferrer"
        target="_blank"
      >
        Sign in
      </a>
    {/if}
  {/if}
  <div class={cn('flex flex-wrap items-center gap-x-3 gap-y-1', alignEnd && 'justify-end')}>
    {#if !alignEnd}{@render submit()}{/if}
    {#if dirty}<button class="mc-action" disabled={busy} onclick={onReset} type="button">
        Discard
      </button>{/if}
    <span
      class="inline-flex items-center gap-1 text-sm font-medium text-(--ob-success) empty:sr-only"
      role="status"
    >
      {#if saved && !dirty}<Check aria-hidden="true" class="size-4" /> Saved{/if}
    </span>
    {#if alignEnd}{@render submit()}{/if}
  </div>
</div>
