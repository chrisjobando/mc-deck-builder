export function guardDialog(isBusy: () => boolean, onOpenChange: (open: boolean) => void) {
  return {
    // Escape and backdrop gestures request cancellation before the native dialog closes.
    oncancel(event: Event) {
      if (isBusy()) event.preventDefault();
    },
    // Obando UI's Close button writes the binding directly, without a cancel event.
    setOpen(open: boolean) {
      if (!isBusy()) onOpenChange(open);
    },
  };
}
