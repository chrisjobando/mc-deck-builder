<script lang="ts">
  import { valueMotion } from '@chrisjobando/obando-ui/refined';
  import { fromAction } from 'svelte/attachments';

  import type { HTMLAttributes } from 'svelte/elements';

  let {
    class: className,
    value,
    ...rest
  }: HTMLAttributes<HTMLSpanElement> & { value: number | string } = $props();
</script>

<span {...rest} class={['ob-value', className]} {@attach fromAction(valueMotion, () => value)}>
  <span>{value}</span>
</span>
