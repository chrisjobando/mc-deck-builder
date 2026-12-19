import { cn } from '@/lib/utils';

type Props = {
  action?: { href: string; label: string };
  body?: string;
  className?: string;
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
};

export default function EmptyState({ action, body, className, icon: Icon, title }: Props) {
  return (
    <div className={cn('ob-notice ob-cluster bg-card', className)} data-kind="empty">
      {Icon ? <Icon className="size-8 text-muted-foreground" /> : null}
      <div className="min-w-0 flex-1 basis-56 space-y-1" role="status">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {body ? <p className="max-w-md text-sm text-muted-foreground">{body}</p> : null}
      </div>
      {action ? (
        <a className="ob-button" href={action.href}>
          {action.label}
        </a>
      ) : null}
    </div>
  );
}
