<script lang="ts">
  import { AlertCircle } from '@lucide/svelte';

  import { cn } from '@/lib/utils';

  import type { Component, Snippet } from 'svelte';

  let {
    class: className,
    description,
    icon: Icon = AlertCircle,
    title,
  }: {
    class?: string;
    description?: string | Snippet;
    icon?: Component<{ class?: string }>;
    title: string;
  } = $props();
</script>

<div
  class={cn('ob-notice flex items-start gap-3 bg-card', className)}
  data-kind="error"
  role="alert"
>
  <Icon class="mt-0.5 size-5 shrink-0" />
  <div>
    <strong>{title}</strong>
    {#if description}<div>
        {#if typeof description === 'string'}{description}{:else}{@render description()}{/if}
      </div>{/if}
  </div>
</div>
