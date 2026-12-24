<style>
  :global(.ob-dialog:has([data-builder-overlay])) {
    position: fixed;
    width: min(32rem, calc(100vw - 2rem));
    max-width: calc(100vw - 2rem);
    max-height: 90dvh;
    margin: auto;
    padding: 1.5rem;
  }

  :global(.ob-dialog:has([data-builder-overlay]) > .ob-dialog-heading) {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    z-index: 1;
    margin: 0;
  }

  :global(.ob-dialog:has([data-builder-overlay]) > .ob-dialog-heading h2) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  :global([data-builder-overlay] > h2:first-child),
  :global([data-builder-overlay] > div:first-child > h2:first-child) {
    min-height: 2.75rem;
    padding-right: 4.5rem;
  }

  :global(.ob-dialog:has([data-builder-overlay='identity'])) {
    width: min(48rem, calc(100vw - 2rem));
  }

  :global(.ob-dialog:has([data-builder-overlay='card'])),
  :global(.ob-dialog:has([data-builder-overlay='suggestions'])),
  :global(.ob-dialog:has([data-builder-overlay='strategy'])) {
    width: min(42rem, calc(100vw - 2rem));
  }

  :global(.ob-dialog:has([data-builder-overlay='analysis'])) {
    width: min(48rem, calc(100vw - 2rem));
  }

  :global([data-builder-overlay] > [role='tabpanel']:not([hidden])) {
    display: flex;
    min-height: 0;
    flex-direction: column;
    gap: var(--ob-gap);
  }

  :global(.ob-dialog:has([data-builder-overlay='strategy'])),
  :global(.ob-dialog:has([data-builder-overlay='suggestions'])),
  :global(.ob-dialog:has([data-builder-overlay='analysis'])) {
    overflow: hidden;
    padding: 0;
  }

  :global(.ob-dialog[data-placement='end']:has([data-builder-overlay])) {
    inset: auto 0 0;
    width: 100%;
    max-width: 100%;
    height: auto;
    margin: 0;
    padding: 0;
    border-radius: 0.75rem 0.75rem 0 0;
    transform: none;
  }

  :global(.ob-dialog[data-placement='end']:has([data-builder-overlay]) > .ob-dialog-heading) {
    display: none;
  }

  :global(.ob-dialog[data-placement='end']:has([data-builder-overlay]) header) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem;
  }

  :global(.ob-dialog:has([data-builder-overlay='deck'])) {
    height: 100dvh;
    max-height: 100dvh;
    border-radius: 0;
  }

  :global([data-builder-overlay='deck']),
  :global([data-builder-overlay='card-drawer']) {
    display: flex;
    max-height: inherit;
    flex-direction: column;
  }

  @starting-style {
    :global(.ob-dialog[open][data-placement='end']:has([data-builder-overlay])) {
      transform: translateY(100%);
    }
  }
</style>
