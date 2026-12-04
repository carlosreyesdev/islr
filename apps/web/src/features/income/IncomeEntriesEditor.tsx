import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Plus, Trash2 } from 'lucide-react';
import { useCalculatorStore } from '../../core/store';
import { AppButton } from '../../ui/button';
import { MoneyField } from '../../ui/money-field';

export function IncomeEntriesEditor({ simulation }: { simulation: IslrSimulationOutput }) {
  const incomeEntries = useCalculatorStore((state) => state.draft.incomeEntries);
  const addIncomeEntry = useCalculatorStore((state) => state.addIncomeEntry);
  const updateIncomeEntry = useCalculatorStore((state) => state.updateIncomeEntry);
  const removeIncomeEntry = useCalculatorStore((state) => state.removeIncomeEntry);

  return (
    <div className="flex flex-col gap-4">
      {incomeEntries.map((entry, index) => {
        const resolved = simulation.income.entries.find((item) => item.id === entry.id);
        if (!resolved) {
          return null;
        }
        return (
          <div
            key={entry.id}
            className={`flex flex-col gap-3 ${index > 0 ? 'border-t border-border pt-4' : ''}`}
          >
            <div className="flex items-end gap-2">
              <Field className="flex flex-1 flex-col gap-1">
                <FieldLabel className="text-xs font-medium text-ink-muted">
                  Concepto de ingreso #{index + 1}
                </FieldLabel>
                <Input
                  name={`income-desc-${entry.id}`}
                  autoComplete="off"
                  placeholder="Ej. Salario enero, honorarios…"
                  value={entry.description}
                  onValueChange={(description) => updateIncomeEntry(entry.id, { description })}
                  className="h-10 rounded-xl border border-border-strong bg-surface-elevated px-3 text-sm text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                />
              </Field>
              <AppButton
                variant="ghost"
                size="icon"
                aria-label={`Eliminar ingreso #${index + 1}`}
                disabled={incomeEntries.length <= 1}
                onClick={() => removeIncomeEntry(entry.id)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </AppButton>
            </div>

            <MoneyField
              dated
              label={`Ingreso #${index + 1}`}
              draft={entry}
              resolved={resolved}
              onChange={(patch) => updateIncomeEntry(entry.id, patch)}
            />
          </div>
        );
      })}

      <div>
        <AppButton variant="secondary" size="sm" onClick={addIncomeEntry}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Agregar otro ingreso
        </AppButton>
      </div>
    </div>
  );
}
