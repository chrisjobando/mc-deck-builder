export function cardPreviewPosition(
  trigger: Pick<DOMRect, 'bottom' | 'left' | 'right' | 'top'>,
  box: Pick<DOMRect, 'height' | 'width'>,
  viewport: { height: number; width: number },
  preferLeft: boolean
) {
  const edge = 8;
  const gap = 12;
  const maxLeft = viewport.width - box.width - edge;
  const maxTop = viewport.height - box.height - edge;
  if (maxLeft < edge || maxTop < edge) return null;

  const left = trigger.left - box.width - gap;
  const right = trigger.right + gap;
  if (left >= edge || right <= maxLeft) {
    return {
      left: left >= edge && (preferLeft || right > maxLeft) ? left : right,
      top: Math.max(edge, Math.min(trigger.top, maxTop)),
    };
  }

  // A hoverable box must never cover the button that opens card details.
  const below = trigger.bottom + gap;
  const above = trigger.top - gap - box.height;
  if (below > maxTop && above < edge) return null;
  return {
    left: Math.max(edge, Math.min(trigger.left, maxLeft)),
    top: below <= maxTop ? below : above,
  };
}

/** Owns only preview timers; DOM engagement and visibility remain with CardTile. */
export function createCardPreviewLifecycle({
  canShow,
  engaged,
  isVisible,
  setVisible,
}: {
  canShow: () => boolean;
  engaged: () => boolean;
  isVisible: () => boolean;
  setVisible: (visible: boolean) => void;
}) {
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let destroyed = false;
  let openTimer: ReturnType<typeof setTimeout> | undefined;

  function cancelClose() {
    clearTimeout(closeTimer);
    closeTimer = undefined;
  }

  function cancelOpen() {
    clearTimeout(openTimer);
    openTimer = undefined;
  }

  function destroy() {
    destroyed = true;
    cancelOpen();
    cancelClose();
  }

  function hide() {
    cancelOpen();
    cancelClose();
    if (!destroyed) setVisible(false);
  }

  function leave() {
    if (destroyed || engaged()) return;
    cancelOpen();
    cancelClose();
    if (!isVisible()) return;
    // The tile and portalled rules have a 12px gap, traversable in either direction.
    closeTimer = setTimeout(() => {
      closeTimer = undefined;
      if (!engaged()) hide();
    }, 180);
  }

  function show() {
    cancelClose();
    if (destroyed || !canShow() || isVisible() || openTimer !== undefined) return;
    openTimer = setTimeout(() => {
      openTimer = undefined;
      if (canShow() && engaged()) setVisible(true);
    }, 250);
  }

  return { cancelClose, destroy, hide, leave, show };
}
