import { AlertCircle } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

type Props = {
  className?: string;
  description?: React.ReactNode;
  /** Override the default destructive `AlertCircle`. */
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
};

/**
 * Thin wrapper around shadcn `Alert` with the destructive variant locked in,
 * a default icon, and consistent title/description slots. Use for inline
 * write-failure or load-failure messages; use `toast.error()` from sonner for
 * ephemeral failures.
 */
export default function ErrorAlert({
  className,
  description,
  icon: Icon = AlertCircle,
  title,
}: Props) {
  return (
    <Alert className={className} variant="destructive">
      <Icon />
      <AlertTitle>{title}</AlertTitle>
      {description ? <AlertDescription>{description}</AlertDescription> : null}
    </Alert>
  );
}
