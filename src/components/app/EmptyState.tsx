import { cn } from '@/lib/utils';

type Props = {
  action?: { href: string; label: string };
  body?: string;
  className?: string;
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
};

/**
 * Standard empty-state block for "no results", "no decks yet", etc.
 * Render inside a parent that has its own padding; this component is
 * unpadded so it can be slotted anywhere.
 */
export default function EmptyState({ action, body, className, icon: Icon, title }: Props) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border/60 bg-card/40 p-10 text-center',
        className
      )}
    >
      {Icon ? <Icon className="size-8 text-muted-foreground" /> : null}
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {body ? <p className="max-w-md text-sm text-muted-foreground">{body}</p> : null}
      </div>
      {action ? (
        <a
          className="mt-2 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          href={action.href}
        >
          {action.label}
        </a>
      ) : null}
    </div>
  );
}
