import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  ariaLabel?: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
}

export function Segmented<T extends string>({
  value,
  onValueChange,
  options,
  ariaLabel,
  size = 'md',
  fullWidth = false,
}: SegmentedProps<T>) {
  const itemSizing = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3.5 text-xs sm:text-sm';

  return (
    <SegmentedControl
      aria-label={ariaLabel}
      value={value}
      onValueChange={(next) => {
        if (next !== null) {
          onValueChange(next as T);
        }
      }}
      className={`rounded-xl border border-border bg-surface-muted p-0.5 ${fullWidth ? 'flex w-full' : 'inline-flex'}`}
    >
      <SegmentedControlIndicator className="rounded-[10px] bg-accent" />
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          className={`inline-flex items-center justify-center rounded-[10px] font-medium transition-colors cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring text-ink-muted hover:text-ink data-checked:text-accent-ink ${itemSizing} ${fullWidth ? 'flex-1' : ''}`}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
