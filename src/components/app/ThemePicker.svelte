<script lang="ts">
  import { Check, Monitor, Moon, Sun } from '@lucide/svelte';
  import { onMount } from 'svelte';

  let { showLabels }: { showLabels?: boolean } = $props();
  const themes = [
    { Icon: Monitor, label: 'System', value: 'system' },
    { Icon: Sun, label: 'Light', value: 'light' },
    { Icon: Moon, label: 'Dark', value: 'dark' },
  ];
  let selected = $state('system');
  onMount(() => {
    selected = document.documentElement.dataset.theme ?? 'system';
    const observer = new MutationObserver(
      () => (selected = document.documentElement.dataset.theme ?? 'system')
    );
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  });
</script>

<fieldset
  class={showLabels
    ? 'grid min-w-0 grid-cols-3 gap-2 sm:gap-4'
    : 'mc-segments flex-nowrap gap-0 bg-background p-0.5'}
>
  <legend class="sr-only">Color theme</legend>
  {#each themes as { Icon, label, value } (value)}
    <label
      class={`cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring ${
        showLabels
          ? 'group relative rounded-lg border p-1 text-sm font-semibold hover:border-ring has-checked:border-ring has-checked:bg-secondary has-checked:ring-1 has-checked:ring-ring sm:p-1.5'
          : 'size-9 min-h-9 px-0'
      }`}
      title={`${label} theme`}
    >
      <input
        aria-label={label}
        class="sr-only"
        data-theme-choice
        name={showLabels ? 'profile-theme' : 'mc-theme'}
        type="radio"
        {value}
        checked={selected === value}
        onchange={() => (selected = value)}
      />
      {#if showLabels}
        <span
          aria-hidden="true"
          class="relative block h-12 overflow-hidden rounded-md border sm:h-14"
        >
          {#each value === 'system' ? ['light', 'dark'] : [value] as mode (mode)}
            <span
              class={`preview ${value === 'system' && mode === 'dark' ? 'split' : ''}`}
              data-mode={mode}
            >
              <span class="flex items-center gap-1 border-b border-current/10 px-2 py-1">
                <span class="size-1.5 rounded-xs bg-primary"></span><span
                  class="h-1 w-1/4 rounded-full bg-current/70"
                ></span><span class="ml-auto size-1.5 rounded-full bg-current/30"></span>
              </span>
              <span class="flex min-h-0 flex-1 items-center gap-2 px-2 py-1 sm:px-3 sm:py-2">
                <span
                  class="aspect-[5/7] h-full -rotate-6 rounded-xs bg-primary shadow-[3px_1px_currentColor]"
                ></span>
                <span class="grid flex-1 gap-1">
                  <span class="h-1 w-3/4 rounded-full bg-current/60"></span><span
                    class="h-1 rounded-full bg-current/20"
                  ></span><span class="h-1 w-1/2 rounded-full bg-current/20"></span>
                </span>
              </span>
            </span>
          {/each}
        </span>
        <span class="flex items-center justify-center gap-1 pt-2 pb-1 sm:gap-2">
          <Icon aria-hidden="true" class="size-4" />
          {label}
        </span>
        <span
          class="absolute -top-1.5 -right-1.5 hidden size-5 place-items-center rounded-full bg-ring text-card group-has-checked:grid"
        >
          <Check aria-hidden="true" class="size-3.5" strokeWidth={3} />
        </span>
      {:else}<Icon aria-hidden="true" class="size-4" />{/if}
    </label>
  {/each}
</fieldset>

<style>
  .preview {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: #f6f6f3;
    color: #191b23;
  }
  .preview[data-mode='dark'] {
    background: #20232d;
    color: #f7f8fd;
  }
  .split {
    clip-path: polygon(54% 0, 100% 0, 100% 100%, 46% 100%);
  }
</style>
