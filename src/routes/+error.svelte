<script lang="ts">
  import { page } from '$app/state';

  const notFound = $derived(page.status === 404);
</script>

<svelte:head>
  <title>{notFound ? 'Not found' : 'Unable to open page'} · MC Deckbuilder</title>
</svelte:head>

<div class="mx-auto grid min-h-[65dvh] max-w-lg content-center">
  <section class="ob-surface ob-stack mc-panel">
    <p class="font-mono text-sm font-semibold text-ring">{page.status}</p>
    <h1 class="ob-title">{notFound ? 'Page not found' : 'Unable to open page'}</h1>
    <p class="text-muted-foreground">
      {notFound
        ? 'The page you are looking for does not exist, or you do not have access to it.'
        : (page.error?.message ?? 'The page could not be loaded. Please try again.')}
    </p>
    <div class="ob-cluster mt-2">
      <a class="ob-button" href="/">Back to home</a>
      <a class="ob-button" data-variant="secondary" href="/browse">Browse cards</a>
    </div>
  </section>
</div>
