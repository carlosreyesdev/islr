import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from '@ui-sdk/react/meter';

export interface AppMeterProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  valueText?: string;
  tone?: 'accent' | 'warning' | 'muted';
  compact?: boolean;
}

const TONE_INDICATOR: Record<NonNullable<AppMeterProps['tone']>, string> = {
  accent: 'bg-accent',
  warning: 'bg-warning',
  muted: 'bg-border-strong',
};

export function AppMeter({
  label,
  value,
  min = 0,
  max = 100,
  valueText,
  tone = 'accent',
  compact = false,
}: AppMeterProps) {
  return (
    <Meter
      value={value}
      min={min}
      max={max}
      format={valueText ? () => valueText : undefined}
      className={compact ? 'flex w-full items-center' : 'flex w-full flex-col gap-1.5'}
    >
      {compact ? (
        <MeterLabel className="sr-only">{label}</MeterLabel>
      ) : (
        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
          <MeterLabel className="text-ink-muted">{label}</MeterLabel>
          <MeterValue className="font-mono font-medium text-ink" />
        </div>
      )}
      <MeterTrack className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
        <MeterIndicator
          className={`h-full rounded-full transition-[width] duration-200 ${TONE_INDICATOR[tone]}`}
        />
      </MeterTrack>
    </Meter>
  );
}
