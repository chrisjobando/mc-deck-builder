import { useId, useRef, useState } from 'react';

import { displayAspect, formatType } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { BuilderCard } from '@/lib/builder-data';

export default function StrategyField({
  cards,
  label,
  onChange,
  placeholder,
  value,
}: {
  cards: BuilderCard[];
  label: string;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const match = cursor === null ? null : /(?:^|[\s(*])@([^@\n[\]]*)$/.exec(value.slice(0, cursor));
  const options = match
    ? cards.filter((card) => card.name.toLowerCase().includes(match[1].toLowerCase())).slice(0, 6)
    : [];

  function insert(card: BuilderCard) {
    if (cursor === null || !match) return;
    const prefix = value.slice(0, cursor - match[1].length - 1);
    const next = `${prefix}@[${card.name}](${card.id})${value[cursor] ? '' : ' '}`;
    if (next.length + value.length - cursor > 4000) {
      input.current?.setCustomValidity('Shorten the text to make room for this card link.');
      input.current?.reportValidity();
      return;
    }
    input.current?.setCustomValidity('');
    onChange(next + value.slice(cursor));
    setCursor(null);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(next.length, next.length);
    });
  }

  return (
    <div className="ob-field">
      <label htmlFor={id}>{label}</label>
      <textarea
        aria-activedescendant={options[index] ? `${id}-${index}` : undefined}
        aria-autocomplete="list"
        aria-controls={match ? `${id}-options` : undefined}
        className="ob-control"
        id={id}
        maxLength={4000}
        onBlur={() => setCursor(null)}
        onChange={(event) => {
          event.target.setCustomValidity('');
          onChange(event.target.value);
          setCursor(event.target.selectionStart);
          setIndex(0);
        }}
        onClick={() => setCursor(null)}
        onKeyDown={(event) => {
          if (!match || event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setCursor(null);
          } else if (event.key === 'Enter' && options[index]) {
            event.preventDefault();
            insert(options[index]);
          } else if (options.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            const next =
              (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
            setIndex(next);
            document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
          } else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
            setCursor(null);
        }}
        placeholder={placeholder}
        ref={input}
        rows={3}
        value={value}
      />
      {match && (
        <div
          aria-label="Card suggestions"
          className="max-h-48 overflow-auto rounded-lg border bg-card p-1"
          id={`${id}-options`}
          role="listbox"
        >
          {options.map((card, i) => (
            <button
              aria-selected={i === index}
              className={cn(
                'flex min-h-11 w-full flex-wrap items-center justify-between gap-x-2 rounded-md px-2 text-left text-sm hover:bg-muted',
                i === index && 'bg-secondary'
              )}
              id={`${id}-${i}`}
              key={card.id}
              onClick={() => insert(card)}
              onMouseDown={(event) => event.preventDefault()}
              role="option"
              tabIndex={-1}
              type="button"
            >
              <strong>{card.name}</strong>
              <span className="text-xs text-muted-foreground">
                {displayAspect(card)} · {formatType(card.type)} · {card.id}
              </span>
            </button>
          ))}
          {!options.length && (
            <p className="p-2 text-sm text-muted-foreground">No matching cards.</p>
          )}
        </div>
      )}
    </div>
  );
}
