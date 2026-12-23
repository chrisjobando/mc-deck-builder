import { dialogInteractions } from '@/components/ui/dialogInteractions';

export function guardDialog(node: HTMLElement, busy: boolean) {
  const dialog = node.closest('dialog');
  const stopInteractions = dialogInteractions(node);
  function cancel(event: Event) {
    if (busy) event.preventDefault();
  }
  function click(event: MouseEvent) {
    if (
      busy &&
      event.target instanceof Element &&
      event.target.closest('.ob-dialog-heading button')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  dialog?.addEventListener('cancel', cancel);
  dialog?.addEventListener('click', click, true);
  return {
    destroy() {
      stopInteractions?.();
      dialog?.removeEventListener('cancel', cancel);
      dialog?.removeEventListener('click', click, true);
    },
    update(value: boolean) {
      busy = value;
    },
  };
}
