import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';

export interface SwitchFieldProps {
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export function SwitchField({ label, description, checked, onCheckedChange }: SwitchFieldProps) {
  return (
    <Field className="flex items-start justify-between gap-4 rounded-xl border border-border bg-surface-subtle px-4 py-3.5">
      <div className="flex min-w-0 flex-col gap-0.5">
        <FieldLabel className="text-sm font-medium text-ink cursor-pointer">{label}</FieldLabel>
        {description ? (
          <FieldDescription className="text-xs leading-relaxed text-ink-muted">
            {description}
          </FieldDescription>
        ) : null}
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-border-strong bg-surface-elevated p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-checked:border-accent data-checked:bg-accent"
      >
        <SwitchThumb className="block h-4.5 w-4.5 rounded-full bg-ink-muted transition-transform data-checked:translate-x-5 data-checked:bg-accent-ink" />
      </Switch>
    </Field>
  );
}
