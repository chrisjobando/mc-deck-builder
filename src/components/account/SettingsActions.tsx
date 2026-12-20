import { Check, Save } from 'lucide-react';

import ErrorAlert from '@/components/app/ErrorAlert';
import { Button } from '@/components/ui/button';
import { ApiError, signInWithReturn } from '@/lib/clientFetch';
import { cn } from '@/lib/utils';

type Props = {
  alignEnd?: boolean;
  allowInitialSave?: boolean;
  busy: boolean;
  dirty: boolean;
  error: Error | null;
  label: string;
  onReset: () => void;
  saved: boolean;
};

export default function SettingsActions({
  alignEnd,
  allowInitialSave,
  busy,
  dirty,
  error,
  label,
  onReset,
  saved,
}: Props) {
  const submit = (
    <Button disabled={(!dirty && !allowInitialSave) || busy} type="submit">
      <Save aria-hidden className="size-4" />
      <span>{busy ? 'Saving…' : label}</span>
    </Button>
  );
  return (
    <div className="space-y-2">
      {error && (
        <ErrorAlert
          description={
            error instanceof ApiError &&
            error.status === 401 && (
              <a
                className="underline"
                href={signInWithReturn(window.location.pathname)}
                rel="noopener noreferrer"
                target="_blank"
              >
                Sign in
              </a>
            )
          }
          title={error.message}
        />
      )}
      <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', alignEnd && 'justify-end')}>
        {!alignEnd && submit}
        {dirty && (
          <button className="mc-action" disabled={busy} onClick={onReset} type="button">
            Discard
          </button>
        )}
        <span
          className="inline-flex items-center gap-1 text-sm font-medium text-(--ob-success) empty:sr-only"
          role="status"
        >
          {saved && !dirty && (
            <>
              <Check aria-hidden className="size-4" /> Saved
            </>
          )}
        </span>
        {alignEnd && submit}
      </div>
    </div>
  );
}
