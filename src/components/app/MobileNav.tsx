import { Check, LogOut, Menu, Shield, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { signInWithReturn } from '@/lib/clientFetch';

import type { UserMenuUser } from '@/components/app/UserMenu';

type NavItem = { href: string; label: string };
type Props = {
  currentPath: string;
  navItems: NavItem[];
  user: UserMenuUser | null;
};

export default function MobileNav({ currentPath, navItems, user }: Props) {
  const pathOnly = currentPath.split('?')[0];

  const accountItems = user
    ? [
        { href: '/collection', label: 'My collection' },
        { href: '/profile', label: 'Profile & settings' },
      ]
    : [];
  const linkItems = [...navItems, ...accountItems].map((item) => ({
    active: pathOnly === item.href || pathOnly.startsWith(item.href + '/'),
    href: item.href,
    label: item.label,
  }));

  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button aria-label="Open menu" size="icon" variant="secondary">
          <Menu className="size-5" />
        </Button>
      </DrawerTrigger>
      <DrawerContent aria-describedby={undefined} className="shadow-[0_-6px_0_-1px_var(--ob-lift)]">
        <DrawerHeader>
          <DrawerTitle>Menu</DrawerTitle>
          <DrawerClose
            aria-label="Close menu"
            className="ob-button mc-icon"
            data-variant="secondary"
          >
            <X className="size-5" />
          </DrawerClose>
        </DrawerHeader>
        <nav
          aria-label="Main"
          className="flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          {linkItems.map((item) => (
            <a
              aria-current={item.active ? 'page' : undefined}
              className="mc-nav-link justify-between"
              href={item.href}
              key={item.href}
            >
              {item.label}
              {item.active && <Check aria-hidden className="size-4" />}
            </a>
          ))}
          {user?.isAdmin && (
            <a className="mc-action px-3" href="/admin/design">
              <Shield className="size-4" /> Admin
            </a>
          )}
          <div className="mt-2 border-t border-border/60 pt-3">
            {user ? (
              <a className="ob-button w-full" data-variant="secondary" href="/api/auth/signout">
                <LogOut className="size-4" />
                Sign out
              </a>
            ) : (
              <a className="ob-button w-full" href={signInWithReturn(currentPath)}>
                <span>Sign in</span>
              </a>
            )}
          </div>
        </nav>
      </DrawerContent>
    </Drawer>
  );
}
