<script lang="ts">
  import { Button, TextField } from '@chrisjobando/obando-ui/svelte';
  import { Copy, Link2 } from '@lucide/svelte';

  let { code }: { code: string } = $props();

  let copied = $state('');
  let manual = $state('');
  async function copy(link: boolean) {
    const value = link
      ? new URL(`/games?join=${encodeURIComponent(code)}`, location.origin).href
      : code;
    copied = '';
    manual = '';
    try {
      await navigator.clipboard.writeText(value);
      copied = link ? 'Invite link copied' : 'Code copied';
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      manual = value;
    }
  }
</script>

<div class="min-w-0">
  <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
    <span class="text-sm font-semibold text-muted-foreground">Invite code</span>
    <button
      aria-label={`Copy invite code ${code}`}
      class="flex min-h-11 items-center gap-2 font-mono text-2xl font-bold tracking-widest text-ring"
      onclick={() => void copy(false)}
      type="button"
    >
      {code}
      <Copy aria-hidden="true" class="size-4" />
    </button>
    <Button class="sm:ml-auto" onclick={() => void copy(true)} variant="secondary">
      <Link2 aria-hidden="true" class="size-4" />
      Copy invite link
    </Button>
  </div>
  <span class="text-sm text-(--ob-success)" role="status">
    {copied}
  </span>
  {#if manual}<TextField
      label="Copy manually"
      onfocus={(e) => e.currentTarget.select()}
      readonly
      value={manual}
    />{/if}
</div>
