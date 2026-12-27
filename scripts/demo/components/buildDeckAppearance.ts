export type BuildDeckAppearance = 'primary' | 'text';

// Keep the choice made in an existing preview tab, without a live comparison control.
export function readBuildDeckAppearance(): BuildDeckAppearance {
  try {
    return window.sessionStorage.getItem('mc-demo-build-deck-appearance') === 'text'
      ? 'text'
      : 'primary';
  } catch (error) {
    console.warn('Could not restore the Build deck shortcut for this tab.', error);
    return 'primary';
  }
}
