import { ChevronDown, CircleHelp, X } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { SELECTABLE_ASPECTS } from '@/lib/deckRules';

export default function ComponentsShowcase() {
  const [name, setName] = useState('Black Panther deck');
  const [aspect, setAspect] = useState('Leadership');
  const [owned, setOwned] = useState(true);
  const [notice, setNotice] = useState('These examples do not change your saved decks.');
  const [target, setTarget] = useState('Deck');
  const valid = name.trim().length > 0;

  return (
    <div className="ob-surface mc-panel grid gap-6">
      <h3 className="text-xl font-semibold">Deck controls</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="ob-field">
          <label htmlFor="ds-name">Deck name</label>
          <input
            aria-describedby={!valid ? 'ds-name-error' : undefined}
            aria-invalid={!valid}
            className="ob-control"
            id="ds-name"
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
          {!valid && (
            <small className="ob-error" id="ds-name-error">
              Enter a deck name.
            </small>
          )}
        </div>
        <div className="ob-field self-start">
          <label htmlFor="ds-aspect">Aspect</label>
          <select
            className="ob-control"
            id="ds-aspect"
            onChange={(event) => setAspect(event.target.value)}
            value={aspect}
          >
            {SELECTABLE_ASPECTS.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </div>
        <div className="ob-field sm:col-span-2">
          <label htmlFor="ds-notes">Deck notes</label>
          <textarea className="ob-control" id="ds-notes" placeholder="Mulligan strategy" rows={2} />
        </div>
      </div>
      <div className="ob-cluster">
        <div aria-label="Add cards to" className="mc-segments" role="group">
          {['Deck', 'Sideboard'].map((value) => (
            <button
              aria-pressed={target === value}
              key={value}
              onClick={() => setTarget(value)}
              type="button"
            >
              {value}
            </button>
          ))}
        </div>
        <label className="ob-choice">
          <input
            checked={owned}
            onChange={(event) => setOwned(event.target.checked)}
            role="switch"
            type="checkbox"
          />
          Owned only
        </label>
        <label className="ob-choice">
          <input type="checkbox" />
          Include Basic cards
        </label>
      </div>
      <div className="ob-cluster">
        <Dialog>
          <DialogTrigger asChild>
            <Button disabled={!valid}>Preview deck</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>{name}</DialogTitle>
            <DialogDescription>
              {aspect} · {owned ? 'Owned cards' : 'All cards'}
            </DialogDescription>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">Back to controls</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Drawer>
          <DrawerTrigger asChild>
            <Button variant="secondary">Open drawer</Button>
          </DrawerTrigger>
          <DrawerContent aria-describedby={undefined} className="mx-auto max-w-lg">
            <DrawerHeader>
              <DrawerTitle>{target}</DrawerTitle>
              <DrawerClose asChild>
                <Button aria-label="Close drawer" size="icon" variant="secondary">
                  <X className="size-4" />
                </Button>
              </DrawerClose>
            </DrawerHeader>
            <p className="p-5">
              {target === 'Deck'
                ? 'Chosen cards count toward your deck size.'
                : 'Sideboard cards do not count toward your deck size.'}
            </p>
          </DrawerContent>
        </Drawer>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="secondary">Filters</Button>
          </PopoverTrigger>
          <PopoverContent aria-label="Filters">
            <label className="ob-choice">
              <input
                checked={owned}
                onChange={(event) => setOwned(event.target.checked)}
                type="checkbox"
              />
              Owned cards only
            </label>
          </PopoverContent>
        </Popover>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary">
              Actions <ChevronDown className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => setName('Black Panther deck')}>
              Reset name
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!valid}
              onSelect={() => setNotice('Save simulated. No deck was written.')}
            >
              Simulate save
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button aria-label="Help" size="icon" variant="secondary">
                <CircleHelp className="size-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Use Escape to dismiss an overlay.</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      <p className="ob-notice" role="status">
        {notice}
      </p>
    </div>
  );
}
