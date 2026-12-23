<script lang="ts">
  import { formatType } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  let {
    class: className,
    size = 'sm',
    type,
  }: {
    class?: string;
    size?: 'sm' | 'xs';
    type: string;
  } = $props();
</script>

<span class={cn('mc-badge', className)} data-size={size}>{formatType(type)}</span>
