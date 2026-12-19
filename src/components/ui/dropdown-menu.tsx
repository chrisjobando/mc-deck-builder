import { DropdownMenu as Menu } from 'radix-ui';

import { cn } from '@/lib/utils';

import type { ComponentProps } from 'react';

export const DropdownMenu = Menu.Root;

export function DropdownMenuContent({ className, ...props }: ComponentProps<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content
        className={cn(
          'mc-menu max-h-(--radix-dropdown-menu-content-available-height) min-w-44 p-1.5 outline-none',
          className
        )}
        collisionPadding={12}
        sideOffset={6}
        {...props}
      />
    </Menu.Portal>
  );
}

export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof Menu.Item>) {
  return (
    <Menu.Item
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-medium outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-60 data-[highlighted]:bg-secondary data-[highlighted]:text-ring',
        className
      )}
      {...props}
    />
  );
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof Menu.Label>) {
  return (
    <Menu.Label
      className={cn('px-3 py-2 text-sm font-semibold [overflow-wrap:anywhere]', className)}
      {...props}
    />
  );
}

export function DropdownMenuSeparator(props: ComponentProps<typeof Menu.Separator>) {
  return <Menu.Separator className="my-1 h-px bg-border" {...props} />;
}

export const DropdownMenuTrigger = Menu.Trigger;
