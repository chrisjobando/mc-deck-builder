<script lang="ts">
  import { RadioGroup } from '@chrisjobando/obando-ui/svelte';
  import { Check, Monitor, Moon, Sun } from '@lucide/svelte';
  import { onMount } from 'svelte';

  let { showLabels = false }: { showLabels?: boolean } = $props();
  let selected = $state('system');

  function syncPreference() {
    selected = document.documentElement.dataset.theme ?? 'system';
  }

  onMount(syncPreference);
</script>

<svelte:window onstorage={syncPreference} />

{#snippet choice(Icon: typeof Monitor, value: string, label: string)}
  {#if showLabels}
    <span class="pointer-events-none relative block w-full min-w-0 py-1.5">
      <span
        aria-hidden="true"
        class="relative block h-12 overflow-hidden rounded-md border sm:h-14"
      >
        {#each value === 'system' ? ['light', 'dark'] : [value] as mode (mode)}
          <span
            class={['preview', value === 'system' && mode === 'dark' && 'split']}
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
      <span class="mt-1.5 flex items-center justify-center gap-1 sm:gap-2">
        <Icon aria-hidden="true" class="size-4 shrink-0" />{label}
      </span>
      {#if selected === value}
        <span
          class="absolute top-0 -right-1 grid size-5 place-items-center rounded-full bg-ring text-card"
        >
          <Check aria-hidden="true" class="size-3.5" strokeWidth={3} />
        </span>
      {/if}
    </span>
  {:else}
    <Icon aria-hidden="true" class="size-4" />
  {/if}
{/snippet}

{#snippet system()}{@render choice(Monitor, 'system', 'System')}{/snippet}
{#snippet light()}{@render choice(Sun, 'light', 'Light')}{/snippet}
{#snippet dark()}{@render choice(Moon, 'dark', 'Dark')}{/snippet}

<RadioGroup
  data-theme-choice
  label="Color theme"
  name={showLabels ? 'profile-theme' : 'mc-theme'}
  class={[
    'shrink-0 [&>legend]:sr-only',
    showLabels
      ? '[--ob-space-3:6px] [&>div]:grid [&_label>span]:w-full'
      : '[--ob-space-3:10px] pointer-coarse:[--ob-space-3:14px]',
  ]}
  segmented
  bind:value={selected}
  options={[
    { value: 'system', label: 'System', content: system },
    { value: 'light', label: 'Light', content: light },
    { value: 'dark', label: 'Dark', content: dark },
  ]}
/>

<style>
  .preview {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    color-scheme: light;
    background: var(--ob-bg);
    color: var(--ob-text);
  }
  .preview[data-mode='dark'] {
    color-scheme: dark;
  }
  .split {
    clip-path: polygon(54% 0, 100% 0, 100% 100%, 46% 100%);
  }
</style>
