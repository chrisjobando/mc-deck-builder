<script lang="ts">
  let { aspect, compact }: { aspect: string; compact?: boolean } = $props();
</script>

<svg
  aria-hidden="true"
  class={`mc-aspect-mark shrink-0 overflow-visible ${compact ? 'size-2.5' : 'size-3'}`}
  style:color={`var(--color-aspect-${aspect.toLowerCase()})`}
  viewBox="0 0 16 16"
>
  <circle cx="8" cy="8" fill="currentColor" r={compact ? 6.4 : 8} />
  <path
    d="M0 8.5 5.5 14 16 2"
    fill="none"
    pathLength="1"
    stroke="currentColor"
    stroke-dasharray="1 2"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="3.5"
  />
</svg>
