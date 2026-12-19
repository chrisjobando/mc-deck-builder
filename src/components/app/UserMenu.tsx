import { Boxes, Library, LogOut, Settings, Shield } from 'lucide-react';
import { useEffect, useState } from 'react';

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
import { initials } from '@/lib/profile';

import type { Profile } from '@/lib/profile';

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
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => {
    if (!user) return;
    function refresh(event: CustomEvent<Profile>) {
      setProfile(event.detail);
    }
    window.addEventListener('mc-profile-saved', refresh);
    return () => window.removeEventListener('mc-profile-saved', refresh);
  }, [user]);
  if (!user) {
    return (
      <a className="ob-button px-5" href={signInWithReturn(currentPath)}>
        <span>Sign in</span>
      </a>
    );
  }
  const { image, name } = profile ?? user;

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
            {image && <AvatarImage alt="" src={image} />}
            <AvatarFallback>{initials(name ?? null)}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="text-sm font-medium">{name ?? 'Anonymous'}</div>
          {user.email ? <div className="text-xs text-muted-foreground">{user.email}</div> : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href="/decks">
            <Library className="size-4" />
            My decks
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/collection">
            <Boxes className="size-4" />
            My collection
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/profile">
            <Settings className="size-4" />
            Profile & settings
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
