import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Bookmark, Moon, RotateCcw, Sun, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatIsoDate, formatRate } from '../../core/format';
import { type ThemePreference, useCalculatorStore } from '../../core/store';
import { AppButton } from '../../ui/button';
import { ConfirmDialog } from '../../ui/dialog';
import { SideDrawer } from '../../ui/drawer';
import { FiscalParamsDrawer } from '../fiscal-params/FiscalParamsDrawer';

export interface HeaderToolbarProps {
  simulation: IslrSimulationOutput;
  bcvSource: 'live' | 'snapshot' | 'empty';
  bcvFetching: boolean;
  onRefreshBcv: () => void;
}

const NEXT_THEME: Record<ThemePreference, ThemePreference> = {
  system: 'dark',
  dark: 'light',
  light: 'system',
};

const THEME_LABEL: Record<ThemePreference, string> = {
  system: 'Tema automático (cambiar a oscuro)',
  dark: 'Tema oscuro (cambiar a claro)',
  light: 'Tema claro (cambiar a automático)',
};

export function HeaderToolbar({
  simulation,
  bcvSource,
  bcvFetching,
  onRefreshBcv,
}: HeaderToolbarProps) {
  const scenarios = useCalculatorStore((state) => state.scenarios);
  const theme = useCalculatorStore((state) => state.theme);
  const saveScenario = useCalculatorStore((state) => state.saveScenario);
  const loadScenario = useCalculatorStore((state) => state.loadScenario);
  const deleteScenario = useCalculatorStore((state) => state.deleteScenario);
  const resetDraft = useCalculatorStore((state) => state.resetDraft);
  const setTheme = useCalculatorStore((state) => state.setTheme);

  const [scenarioName, setScenarioName] = useState('');
  const [scenariosOpen, setScenariosOpen] = useState(false);

  const handleSaveScenario = () => {
    saveScenario(scenarioName);
    setScenarioName('');
  };

  return (
    <header className="border-b border-border/80 bg-surface-elevated/85 backdrop-blur-xs">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex flex-col">
          <h1 className="text-base font-semibold tracking-tight text-ink sm:text-lg">
            Calculadora ISLR
          </h1>
          <p className="font-mono text-[11px] text-ink-muted tabular-nums">
            UT Bs. {simulation.fiscalParameters.utValueBs} · BCV{' '}
            {formatRate(simulation.referenceRate.rateBs)}
          </p>
        </div>

        <div className="flex items-center gap-1.5 print:hidden">
          <FiscalParamsDrawer
            simulation={simulation}
            bcvSource={bcvSource}
            bcvFetching={bcvFetching}
            onRefreshBcv={onRefreshBcv}
          />

          <SideDrawer
            open={scenariosOpen}
            onOpenChange={setScenariosOpen}
            trigger={
              <>
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">
                  Escenarios{scenarios.length > 0 ? ` (${scenarios.length})` : ''}
                </span>
              </>
            }
            triggerLabel="Escenarios guardados"
            title="Escenarios guardados"
            description="Se almacenan localmente en tu navegador para comparar alternativas."
          >
            <div className="flex flex-col gap-5">
              <div className="flex items-end gap-2">
                <Field className="flex flex-1 flex-col gap-1">
                  <FieldLabel className="text-xs font-medium text-ink">
                    Nombre del escenario
                  </FieldLabel>
                  <Input
                    placeholder="Ej. Con alquiler + 2 cargas"
                    value={scenarioName}
                    onValueChange={setScenarioName}
                    className="h-9 rounded-lg border border-border-strong bg-surface-elevated px-3 text-sm text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                  />
                </Field>
                <AppButton variant="primary" size="md" onClick={handleSaveScenario}>
                  Guardar
                </AppButton>
              </div>

              {scenarios.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-ink-muted">
                  Aún no has guardado escenarios. Guarda el estado actual para comparar deducciones
                  o niveles de ingreso.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {scenarios.map((scenario) => (
                    <li
                      key={scenario.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{scenario.name}</p>
                        <p className="text-[11px] text-ink-muted">
                          {formatIsoDate(scenario.savedAt.slice(0, 10))}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <AppButton
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            loadScenario(scenario.id);
                            setScenariosOpen(false);
                          }}
                        >
                          Cargar
                        </AppButton>
                        <AppButton
                          variant="ghost"
                          size="icon"
                          aria-label={`Eliminar escenario ${scenario.name}`}
                          onClick={() => deleteScenario(scenario.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </AppButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </SideDrawer>

          <ConfirmDialog
            trigger={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            triggerLabel="Reiniciar calculadora"
            triggerClassName="w-8 px-0"
            title="¿Reiniciar la simulación?"
            description="Se limpiarán todos los ingresos, desgravámenes y créditos del borrador actual. Los escenarios guardados no se borran."
            confirmLabel="Sí, reiniciar todo"
            agentConfirmReason="Limpia todos los montos y parámetros del borrador actual"
            onConfirm={resetDraft}
          />

          <AppButton
            variant="ghost"
            size="icon"
            aria-label={THEME_LABEL[theme]}
            onClick={() => setTheme(NEXT_THEME[theme])}
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </AppButton>
        </div>
      </div>
    </header>
  );
}
