import { Button as SdkButton } from '@ui-sdk/react/button';
import type { ComponentProps } from 'react';
import { cn } from './cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'chip' | 'danger';
type ButtonSize = 'sm' | 'md' | 'icon';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-ink border border-accent hover:bg-accent-hover data-pressed:opacity-90',
  secondary:
    'bg-surface-elevated text-ink border border-border-strong hover:bg-surface-muted data-pressed:bg-surface-muted',
  ghost:
    'bg-transparent text-ink border border-transparent hover:bg-surface-muted hover:border-border',
  chip: 'bg-surface-subtle text-ink border border-border hover:border-border-strong hover:bg-surface-muted',
  danger: 'bg-danger-soft text-danger border border-danger/40 hover:border-danger',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-xs/none gap-1.5',
  md: 'h-10 px-4 text-sm/none gap-2',
  icon: 'h-9 w-9 p-0 justify-center',
};

export interface AppButtonProps extends ComponentProps<typeof SdkButton> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function AppButton({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: AppButtonProps) {
  return (
    <SdkButton
      {...props}
      className={cn(
        'inline-flex items-center justify-center rounded-xl font-medium transition-colors cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-disabled:opacity-45 data-disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
    />
  );
}
