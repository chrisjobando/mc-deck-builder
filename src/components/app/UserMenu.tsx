import { Library, LogOut, Shield } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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

export default function UserMenu({ currentPath, user }: Props) {
  if (!user) {
    return (
      <a className="ob-button px-5" href={signInWithReturn(currentPath)}>
        <span>Sign in</span>
      </a>
    );
  }

  const fallbackChar = (user.name ?? user.email ?? '?').slice(0, 1).toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label="Open user menu"
          className="ob-button mc-icon rounded-full"
          data-variant="secondary"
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
          <a href="/decks">
            <Library className="size-4" />
            My decks
          </a>
        </DropdownMenuItem>
        {user.isAdmin ? (
          <>
            <DropdownMenuItem asChild>
              <a href="/admin/design">
                <Shield className="size-4" />
                Admin
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem asChild>
          <a href="/api/auth/signout">
            <LogOut className="size-4" />
            Sign out
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
