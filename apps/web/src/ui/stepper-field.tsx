import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field';
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input';
import { Minus, Plus } from 'lucide-react';

interface BaseStepperFieldProps {
  label: string;
  description?: string;
  name?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  largeStep?: number;
  smallStep?: number;
  format?: Intl.NumberFormatOptions;
  suffix?: string;
  fullWidth?: boolean;
}

export interface StepperFieldProps extends BaseStepperFieldProps {
  value: number;
  onValueChange: (value: number) => void;
}

export interface OptionalStepperFieldProps extends BaseStepperFieldProps {
  value: number | null;
  onValueChange: (value: number | null, reason?: string) => void;
}

function StepperFieldView({
  label,
  description,
  name,
  placeholder,
  value,
  min = 0,
  max,
  step = 1,
  largeStep,
  smallStep,
  format,
  suffix,
  fullWidth = false,
  onRawValueChange,
}: BaseStepperFieldProps & {
  value: number | null;
  onRawValueChange: (value: number | null, reason?: string) => void;
}) {
  return (
    <Field className="flex flex-col gap-1.5">
      <FieldLabel className="text-sm font-medium text-ink">{label}</FieldLabel>
      <NumberInput
        name={name}
        value={value}
        min={min}
        max={max}
        step={step}
        largeStep={largeStep}
        smallStep={smallStep}
        format={format}
        onValueChange={(next, details) => {
          onRawValueChange(next, details.reason);
        }}
      >
        <NumberInputGroup
          className={`${fullWidth ? 'flex w-full' : 'inline-flex'} h-10 items-stretch overflow-hidden rounded-xl border border-border-strong bg-surface-elevated focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring`}
        >
          <NumberInputDecrement
            aria-label={`Disminuir ${label}`}
            className="inline-flex w-10 shrink-0 cursor-pointer items-center justify-center border-r border-border text-ink transition-colors hover:bg-surface-muted data-disabled:cursor-not-allowed data-disabled:opacity-35"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </NumberInputDecrement>
          <NumberInputControl
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholder}
            className={`${fullWidth ? 'min-w-0 flex-1 px-3 text-left' : 'w-20 px-2 text-center'} bg-transparent font-mono text-sm text-ink tabular-nums outline-none placeholder:font-sans placeholder:text-ink-muted/75`}
          />
          {suffix ? (
            <span className="inline-flex shrink-0 items-center pr-2.5 font-mono text-xs text-ink-muted select-none">
              {suffix}
            </span>
          ) : null}
          <NumberInputIncrement
            aria-label={`Aumentar ${label}`}
            className="inline-flex w-10 shrink-0 cursor-pointer items-center justify-center border-l border-border text-ink transition-colors hover:bg-surface-muted data-disabled:cursor-not-allowed data-disabled:opacity-35"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </NumberInputIncrement>
        </NumberInputGroup>
      </NumberInput>
      {description ? (
        <FieldDescription className="text-xs leading-relaxed text-ink-muted">
          {description}
        </FieldDescription>
      ) : null}
    </Field>
  );
}

export function StepperField({ value, onValueChange, min = 0, ...rest }: StepperFieldProps) {
  return (
    <StepperFieldView
      {...rest}
      min={min}
      value={value}
      onRawValueChange={(next) => {
        onValueChange(next ?? min);
      }}
    />
  );
}

export function OptionalStepperField({ value, onValueChange, ...rest }: OptionalStepperFieldProps) {
  return <StepperFieldView {...rest} value={value} onRawValueChange={onValueChange} />;
}
