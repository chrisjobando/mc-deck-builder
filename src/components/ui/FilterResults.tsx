import { Component, isValidElement } from 'react';

import type { ReactNode } from 'react';

type Bounds = Map<HTMLElement, DOMRect>;

// Measure keyed children just before React changes the list, without deferring the filter itself.
export default class FilterResults extends Component<Props, unknown, Bounds | null> {
  private list: HTMLElement | null = null;
  private stop?: () => void;

  getSnapshotBeforeUpdate(previous: Props) {
    if (
      previous.results === this.props.results ||
      !Element.prototype.animate ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      sameVisibleKeys(previous.children, this.props.children)
    )
      return null;
    return visibleBounds(this.list);
  }

  componentDidUpdate(_previous: Props, _state: unknown, before: Bounds | null) {
    if (!before) return;
    this.stop?.();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) return;
    const after = visibleBounds(this.list);
    const animations: Animation[] = [];
    const exits = document.createElement(this.props.as ?? 'div');
    exits.inert = true;
    exits.setAttribute('aria-hidden', 'true');
    exits.className = 'pointer-events-none fixed inset-0 z-1 overflow-clip';
    for (const [element, rect] of before) {
      if (element.isConnected) continue;
      const copy = element.cloneNode(true);
      if (!(copy instanceof HTMLElement)) continue;
      // Preserve the row's container-query layout outside its original card pool.
      if (this.props.as === 'ul') copy.style.containerType = 'inline-size';
      Object.assign(copy.style, {
        position: 'absolute',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
      exits.append(copy);
    }
    if (exits.childElementCount) {
      document.body.append(exits);
      animations.push(
        exits.animate({ opacity: [1, 0] }, { duration: 90, easing: 'ease-out', fill: 'forwards' })
      );
    }

    for (const [element, rect] of after) {
      const from = before.get(element);
      if (from && from.left === rect.left && from.top === rect.top) continue;
      const dx = from ? from.left - rect.left : 0;
      const dy = from ? from.top - rect.top : 0;
      // Long jumps across the grid should not sweep over unrelated cards.
      const distance = Math.hypot(dx, dy);
      const scale = distance > 48 ? 48 / distance : 1;
      const frames = {
        ...(from && { translate: [`${dx * scale}px ${dy * scale}px`, '0 0'] }),
        ...((!from || scale < 1) && { opacity: [0, 1] }),
      };
      animations.push(
        element.animate(frames, { duration: 150, easing: 'cubic-bezier(.2,.7,.2,1)' })
      );
    }
    if (!animations.length) return;

    const controller = new AbortController();
    const { signal } = controller;
    const stop = () => {
      if (signal.aborted) return;
      controller.abort();
      this.stop = undefined;
      exits.remove();
      for (const animation of animations) animation.cancel();
    };
    this.stop = stop;
    reduced.addEventListener('change', stop, { signal });
    window.addEventListener('pointerdown', stop, { capture: true, signal });
    window.addEventListener('keydown', stop, { capture: true, signal });
    window.addEventListener('resize', stop, { signal });
    window.addEventListener('scroll', stop, { capture: true, signal });
    Promise.allSettled(animations.map((animation) => animation.finished)).then(stop);
  }

  componentWillUnmount() {
    this.stop?.();
  }

  private setList = (element: HTMLElement | null) => {
    this.list = element;
  };

  render() {
    const { as: List = 'div', children, className, label, results } = this.props;
    if (!results.length) return null;
    return (
      <List aria-label={label} className={className} ref={this.setList}>
        {children}
      </List>
    );
  }
}

type Props = {
  as?: 'div' | 'ul';
  children: ReactNode;
  className: string;
  label?: string;
  results: readonly unknown[];
};

function sameVisibleKeys(before: ReactNode, after: ReactNode) {
  if (!Array.isArray(before) || !Array.isArray(after) || before.length !== after.length)
    return false;
  return before.every((child, index) => {
    const next = after[index];
    return (
      isValidElement(child) &&
      isValidElement(next) &&
      child.key !== null &&
      child.key === next.key &&
      child.type === next.type
    );
  });
}

function visibleBounds(list: HTMLElement | null) {
  const bounds: Bounds = new Map();
  if (!list) return bounds;
  for (const element of list.children) {
    if (!(element instanceof HTMLElement)) continue;
    const rect = element.getBoundingClientRect();
    if (rect.top >= window.innerHeight) break;
    if (rect.bottom > 0 && rect.width && rect.height) bounds.set(element, rect);
  }
  return bounds;
}
