import { cn } from '@/lib/utils';

import type { ComponentProps } from 'react';

export function Button({ className, size, type = 'button', variant, ...props }: Props) {
  return (
    <button
      className={cn('ob-button', size === 'icon' && 'mc-icon', className)}
      data-variant={variant}
      type={type}
      {...props}
    />
  );
}

type Props = ComponentProps<'button'> & {
  size?: 'icon';
  variant?: 'primary' | 'secondary';
};
