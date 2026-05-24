import { Bookmark, Library, LogOut, Shield, Sparkles } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { signInWithReturn } from '@/lib/clientFetch';

export type UserMenuUser = {
  email?: string | null;
  id: string;
  image?: string | null;
  isAdmin: boolean;
  name?: string | null;
};

type Props = {
  /** Path to round-trip back to after sign-in. Uses pathname + search. */
  currentPath: string;
  user: UserMenuUser | null;
};

/**
 * Desktop user-menu island. When signed out, renders a Sign-in button that
 * preserves the current path via `signInWithReturn`. When signed in, renders
 * an avatar that opens a dropdown with My decks / Collection / Start session /
 * Admin (if applicable) / Sign out.
 *
 * The mobile equivalent lives in `MobileNav.tsx`.
 */
export default function UserMenu({ currentPath, user }: Props) {
  if (!user) {
    return (
      <a href={signInWithReturn(currentPath)}>
        <Button size="sm">Sign in</Button>
      </a>
    );
  }

  const fallbackChar = (user.name ?? user.email ?? '?').slice(0, 1).toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label="Open user menu"
          className="flex size-9 items-center justify-center rounded-full ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          type="button"
        >
          <Avatar className="size-8">
            {user.image ? <AvatarImage alt={user.name ?? ''} src={user.image} /> : null}
            <AvatarFallback>{fallbackChar}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="text-sm font-medium">{user.name ?? 'Anonymous'}</div>
          {user.email ? <div className="text-xs text-muted-foreground">{user.email}</div> : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href="/my-decks">
            <Bookmark className="mr-2 size-4" />
            My decks
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/collection">
            <Library className="mr-2 size-4" />
            Collection
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/sessions/new">
            <Sparkles className="mr-2 size-4" />
            Start a session
          </a>
        </DropdownMenuItem>
        {user.isAdmin ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <a href="/admin">
                <Shield className="mr-2 size-4" />
                Admin
              </a>
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href="/api/auth/signout">
            <LogOut className="mr-2 size-4" />
            Sign out
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
