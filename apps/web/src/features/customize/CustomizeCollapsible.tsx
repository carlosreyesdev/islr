import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { ArrowUpRight, ChevronDown, Sliders } from 'lucide-react';
import type { IncomeMode } from '../../core/engine';
import { formatBs } from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { AppButton } from '../../ui/button';
import { Segmented } from '../../ui/segmented';
import { AppTabsList, AppTabsPanel, AppTabsTab, Tabs } from '../../ui/tabs';
import { GrossOverrideEditor, RebatesAndCreditsEditor } from '../adjustments/AdjustmentsEditor';
import { DeductionsEditor } from '../deductions/DeductionsEditor';
import { isPlaceholderOnlyIncomeEntries } from '../income/IncomeEntriesEditor';

const MODE_OPTIONS: readonly { value: IncomeMode; label: string }[] = [
  { value: 'lump-sum', label: 'Monto anual único' },
  { value: 'entries', label: 'Varios pagos por fecha' },
];

export function CustomizeCollapsible({ simulation }: { simulation: IslrSimulationOutput }) {
  const dependentCount = useCalculatorStore((state) => state.draft.dependentCount);
  const incomeMode = useCalculatorStore((state) => state.draft.incomeMode);
  const incomeEntries = useCalculatorStore((state) => state.draft.incomeEntries);
  const setIncomeMode = useCalculatorStore((state) => state.setIncomeMode);
  const registeredEntriesCount = isPlaceholderOnlyIncomeEntries(incomeEntries)
    ? 0
    : incomeEntries.length;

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

  const savingsBadge =
    simulation.comparison.activeRegime === 'itemized' &&
    simulation.comparison.savingsBs > 0 &&
    !simulation.comparison.isSuboptimalManualSelection
      ? `Detallado ahorra ${formatBs(simulation.comparison.savingsBs)}`
      : null;

  return (
    <section aria-label="Ajustes opcionales del cálculo" className="print:hidden">
      <Collapsible className="rounded-2xl border border-border bg-surface-elevated">
        <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left transition-colors hover:bg-surface-subtle cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink">
              <Sliders className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink">
                  Personalizar y reducir impuesto
                </span>
                {savingsBadge ? (
                  <span className="rounded-full bg-credit-soft px-2 py-0.5 font-mono text-xs font-medium text-credit">
                    {savingsBadge}
                  </span>
                ) : null}
              </div>
              <span className="text-xs text-ink-muted tabular-nums">{summaryBits.join(' · ')}</span>
            </div>
          </div>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 group-data-open:rotate-180"
            aria-hidden="true"
          />
        </CollapsibleTrigger>

        <CollapsiblePanel>
          <div className="border-t border-border px-5 py-4">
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
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-ink">Registro de ingresos</span>
                      <span className="text-xs leading-relaxed text-ink-muted">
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

                  {incomeMode === 'entries' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle px-3.5 py-3 text-xs text-ink-muted">
                      <span>
                        Modo por percepciones activo ({registeredEntriesCount}{' '}
                        {registeredEntriesCount === 1 ? 'registro' : 'registros'}). Edítalos
                        directamente en la tarjeta superior de ingresos.
                      </span>
                      <AppButton
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2.5 text-xs text-ink"
                        onClick={() => {
                          document
                            .getElementById('income-section')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                      >
                        Ir a ingresos
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </AppButton>
                    </div>
                  ) : null}

                  <div className="border-t border-border pt-4">
                    <GrossOverrideEditor simulation={simulation} />
                  </div>
                </div>
              </AppTabsPanel>
            </Tabs>
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </section>
  );
}
