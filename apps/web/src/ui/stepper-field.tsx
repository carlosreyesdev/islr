import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field';
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input';
import { Minus, Plus } from 'lucide-react';

export interface StepperFieldProps {
  label: string;
  description?: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}

export function StepperField({
  label,
  description,
  value,
  onValueChange,
  min = 0,
  max,
  step = 1,
  suffix,
}: StepperFieldProps) {
  return (
    <Field className="flex flex-col gap-1.5">
      <FieldLabel className="text-sm font-medium text-ink">{label}</FieldLabel>
      <NumberInput
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => {
          onValueChange(next ?? min);
        }}
      >
        <NumberInputGroup className="inline-flex h-9 items-stretch overflow-hidden rounded-lg border border-border-strong bg-surface-elevated focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring">
          <NumberInputDecrement
            aria-label={`Disminuir ${label}`}
            className="inline-flex w-9 items-center justify-center border-r border-border text-ink hover:bg-surface-muted data-disabled:opacity-35 data-disabled:cursor-not-allowed cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </NumberInputDecrement>
          <NumberInputControl className="w-20 bg-transparent px-2 text-center font-mono text-sm text-ink tabular-nums outline-none" />
          {suffix ? (
            <span className="inline-flex items-center pr-2.5 text-xs text-ink-muted select-none">
              {suffix}
            </span>
          ) : null}
          <NumberInputIncrement
            aria-label={`Aumentar ${label}`}
            className="inline-flex w-9 items-center justify-center border-l border-border text-ink hover:bg-surface-muted data-disabled:opacity-35 data-disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </NumberInputIncrement>
        </NumberInputGroup>
      </NumberInput>
      {description ? (
        <FieldDescription className="text-xs text-ink-muted">{description}</FieldDescription>
      ) : null}
    </Field>
  );
}
