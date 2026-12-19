import { cn } from '@/lib/utils';

import type { CSSProperties } from 'react';

import type { Aspect } from '@/lib/db';

type Props = {
  /** Aspect name. `null` / `undefined` is treated as `Basic`. */
  aspect: Aspect | string | null | undefined;
  className?: string;
  /** Compact `xs` vs default `sm`. Defaults to `sm`. */
  size?: 'sm' | 'xs';
};

/**
 * Outlined badge for a Marvel Champions aspect. Pulls its accent from
 * the `--color-aspect-{name}` CSS variable in `global.css` (single source of
 * truth — no JS color map). For unknown aspects, falls back to Basic.
 */
export default function AspectChip({ aspect, className, size = 'sm' }: Props) {
  const name = aspect ?? 'Basic';
  const slug = name.toLowerCase();
  const style: CSSProperties & { '--mc-aspect': string } = {
    '--mc-aspect': `var(--color-aspect-${slug}, var(--color-aspect-basic))`,
  };

  return (
    <span className={cn('mc-badge', className)} data-aspect={slug} data-size={size} style={style}>
      {name}
    </span>
  );
}
