import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { ChevronDown, Sliders } from 'lucide-react';
import type { IncomeMode } from '../../core/engine';
import { formatBs } from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { Segmented } from '../../ui/segmented';
import { AppTabsList, AppTabsPanel, AppTabsTab, Tabs } from '../../ui/tabs';
import { GrossOverrideEditor, RebatesAndCreditsEditor } from '../adjustments/AdjustmentsEditor';
import { DeductionsEditor } from '../deductions/DeductionsEditor';
import { IncomeEntriesEditor } from '../income/IncomeEntriesEditor';

const MODE_OPTIONS: readonly { value: IncomeMode; label: string }[] = [
  { value: 'lump-sum', label: 'Monto anual único' },
  { value: 'entries', label: 'Varios pagos por fecha' },
];

export function CustomizeCollapsible({ simulation }: { simulation: IslrSimulationOutput }) {
  const dependentCount = useCalculatorStore((state) => state.draft.dependentCount);
  const incomeMode = useCalculatorStore((state) => state.draft.incomeMode);
  const setIncomeMode = useCalculatorStore((state) => state.setIncomeMode);

  const summaryBits: string[] = [
    dependentCount === 0
      ? '0 cargas'
      : dependentCount === 1
        ? '1 carga'
        : `${dependentCount} cargas`,
    simulation.comparison.activeRegime === 'itemized'
      ? 'Desgravamen detallado'
      : 'Desgravamen único',
    simulation.credits.totalBs > 0
      ? `Créditos: ${formatBs(simulation.credits.totalBs)}`
      : 'Sin retenciones',
  ];

  return (
    <section aria-label="Ajustes opcionales del cálculo" className="print:hidden">
      <Collapsible className="rounded-2xl border border-border bg-surface-elevated shadow-2xs">
        <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left hover:bg-surface-muted/40 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink">
              <Sliders className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-ink">
                Personalizar y reducir impuesto
              </span>
              <span className="text-xs text-ink-muted tabular-nums">{summaryBits.join(' · ')}</span>
            </div>
          </div>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-ink-muted transition-transform data-open:rotate-180"
            aria-hidden="true"
          />
        </CollapsibleTrigger>

        <CollapsiblePanel className="border-t border-border px-5 py-4">
          <Tabs defaultValue="credits">
            <AppTabsList aria-label="Opciones para personalizar el cálculo">
              <AppTabsTab value="credits">Cargas y créditos</AppTabsTab>
              <AppTabsTab value="deductions">Desgravámenes</AppTabsTab>
              <AppTabsTab value="advanced">Avanzado</AppTabsTab>
            </AppTabsList>

            <AppTabsPanel value="credits">
              <RebatesAndCreditsEditor simulation={simulation} />
            </AppTabsPanel>

            <AppTabsPanel value="deductions">
              <DeductionsEditor simulation={simulation} />
            </AppTabsPanel>

            <AppTabsPanel value="advanced">
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-ink">Registro de ingresos</span>
                    <span className="text-xs text-ink-muted">
                      Útil si percibiste pagos en distintas fechas con tasas BCV diferentes.
                    </span>
                  </div>
                  <Segmented
                    ariaLabel="Modo de registro de ingresos"
                    size="sm"
                    value={incomeMode}
                    onValueChange={setIncomeMode}
                    options={MODE_OPTIONS}
                  />
                </div>

                {incomeMode === 'entries' ? <IncomeEntriesEditor simulation={simulation} /> : null}

                <div className="border-t border-border pt-4">
                  <GrossOverrideEditor simulation={simulation} />
                </div>
              </div>
            </AppTabsPanel>
          </Tabs>
        </CollapsiblePanel>
      </Collapsible>
    </section>
  );
}
