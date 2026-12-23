<script lang="ts">
  import { cn } from '@/lib/utils';

  import type { Component } from 'svelte';

  let {
    action,
    body,
    class: className,
    icon: Icon,
    title,
  }: {
    action?: { href: string; label: string };
    body?: string;
    class?: string;
    icon?: Component<{ class?: string }>;
    title: string;
  } = $props();
</script>

<div class={cn('ob-notice ob-cluster bg-card', className)} data-kind="empty">
  {#if Icon}<Icon class="size-8 text-muted-foreground" />{/if}
  <div class="min-w-0 flex-1 basis-56 space-y-1" role="status">
    <h3 class="text-base font-semibold text-foreground">{title}</h3>
    {#if body}<p class="max-w-md text-sm text-muted-foreground">{body}</p>{/if}
  </div>
  {#if action}<a class="ob-button" href={action.href}>{action.label}</a>{/if}
</div>
