import { Bookmark, Library, LogOut, Menu, Shield, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { signInWithReturn } from '@/lib/clientFetch';
import { cn } from '@/lib/utils';

import type { UserMenuUser } from './UserMenu';

type Item = {
  active?: boolean;
  href: string;
  icon?: React.ComponentType<{ className?: string }>;
  label: string;
};
type NavItem = { href: string; label: string };
type Props = {
  currentPath: string;
  navItems: NavItem[];
  user: UserMenuUser | null;
};

/**
 * Mobile hamburger menu (visible below `md`). Opens a vaul Drawer that slides
 * up from the bottom with drag-to-dismiss — same primitive Phase 2 will use
 * for the deck pane. Contains every nav link, user action, and the sign-in /
 * sign-out affordance, so it fully replaces the desktop top bar + UserMenu.
 */
export default function MobileNav({ currentPath, navItems, user }: Props) {
  const pathOnly = currentPath.split('?')[0];

  const linkItems: Item[] = navItems.map((item) => ({
    active: pathOnly === item.href || pathOnly.startsWith(item.href + '/'),
    href: item.href,
    label: item.label,
  }));

  const userItems: Item[] = user
    ? [
        { href: '/my-decks', icon: Bookmark, label: 'My decks' },
        { href: '/collection', icon: Library, label: 'Collection' },
        { href: '/sessions/new', icon: Sparkles, label: 'Start a session' },
        ...(user.isAdmin ? [{ href: '/admin', icon: Shield, label: 'Admin' }] : []),
      ]
    : [];

  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button aria-label="Open menu" size="icon" variant="ghost">
          <Menu className="size-5" />
        </Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="border-b border-border/60">
          <DrawerTitle>Menu</DrawerTitle>
        </DrawerHeader>
        <nav className="flex flex-col gap-1 p-4">
          {linkItems.map((item) => (
            <a
              className={cn(
                'rounded-md px-3 py-2 text-sm transition-colors',
                item.active
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
              href={item.href}
              key={item.href}
            >
              {item.label}
            </a>
          ))}
          {userItems.length > 0 ? (
            <div className="mt-2 flex flex-col gap-1 border-t border-border/60 pt-2">
              {userItems.map((item) => (
                <a
                  className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  href={item.href}
                  key={item.href}
                >
                  {item.icon ? <item.icon className="size-4" /> : null}
                  {item.label}
                </a>
              ))}
            </div>
          ) : null}
          <div className="mt-2 border-t border-border/60 pt-3">
            {user ? (
              <a
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                href="/api/auth/signout"
              >
                <LogOut className="size-4" />
                Sign out
              </a>
            ) : (
              <a className="block px-1" href={signInWithReturn(currentPath)}>
                <Button className="w-full" size="sm">
                  Sign in
                </Button>
              </a>
            )}
          </div>
        </nav>
      </DrawerContent>
    </Drawer>
  );
}
