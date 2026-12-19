import { AlertCircle } from 'lucide-react';

import { cn } from '@/lib/utils';

type Props = {
  className?: string;
  description?: React.ReactNode;
  /** Override the default destructive `AlertCircle`. */
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
};

export default function ErrorAlert({
  className,
  description,
  icon: Icon = AlertCircle,
  title,
}: Props) {
  return (
    <div
      className={cn('ob-notice flex items-start gap-3 bg-card', className)}
      data-kind="error"
      role="alert"
    >
      <Icon className="mt-0.5 size-5 shrink-0" />
      <div>
        <strong>{title}</strong>
        {description && <div>{description}</div>}
      </div>
    </div>
  );
}
