import { cn } from '@/lib/utils';

import type { Aspect } from '@/lib/db';

type Props = {
  /** Aspect name. `null` / `undefined` is treated as `Basic`. */
  aspect: Aspect | string | null | undefined;
  className?: string;
  /** Compact `xs` vs default `sm`. Defaults to `sm`. */
  size?: 'sm' | 'xs';
};

/**
 * Colored pill for a Marvel Champions aspect. Pulls its background color from
 * the `--color-aspect-{name}` CSS variable in `global.css` (single source of
 * truth — no JS color map). For unknown aspects, falls back to Basic.
 */
export default function AspectChip({ aspect, className, size = 'sm' }: Props) {
  const name = (aspect ?? 'Basic') as string;
  const slug = name.toLowerCase();

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-semibold tracking-wide text-white shadow-sm',
        size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs',
        className
      )}
      style={{ backgroundColor: `var(--color-aspect-${slug}, var(--color-aspect-basic))` }}
    >
      {name}
    </span>
  );
}
