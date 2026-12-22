import type { BcvRatePoint, IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Toolbar } from '@ui-sdk/react/toolbar';
import { Bookmark, Moon, RotateCcw, Sun, SunMoon, Trash2 } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { evaluateDraft } from '../../core/engine';
import { formatBs, formatIsoDate, formatRate, formatUsd } from '../../core/format';
import {
  isDraftPristine,
  type SavedScenario,
  type ThemePreference,
  useCalculatorStore,
} from '../../core/store';
import { AppButton } from '../../ui/button';
import { ConfirmDialog } from '../../ui/dialog';
import { SideDrawer } from '../../ui/drawer';
import { appToast } from '../../ui/toast';
import { FiscalParamsDrawer } from '../fiscal-params/FiscalParamsDrawer';

export interface HeaderToolbarProps {
  simulation: IslrSimulationOutput;
  bcvRates: readonly BcvRatePoint[];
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
  system: 'Tema automático del sistema (cambiar a oscuro)',
  dark: 'Tema oscuro (cambiar a claro)',
  light: 'Tema claro (cambiar a automático)',
};

function BrandEmblem() {
  return (
    <span
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink"
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M8 9.5h8M8 13h5M8 16.5h3.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="15.75" cy="15.75" r="1.5" fill="currentColor" />
      </svg>
    </span>
  );
}

function getScenarioNetBalanceBs(output: IslrSimulationOutput): number {
  if (output.result.outcome === 'tax-payable') {
    return output.result.taxPayableBs;
  }
  if (output.result.outcome === 'tax-credit') {
    return -output.result.taxCreditBs;
  }
  return 0;
}

export function HeaderToolbar({
  simulation,
  bcvRates,
  bcvSource,
  bcvFetching,
  onRefreshBcv,
}: HeaderToolbarProps) {
  const draft = useCalculatorStore((state) => state.draft);
  const scenarios = useCalculatorStore((state) => state.scenarios);
  const theme = useCalculatorStore((state) => state.theme);
  const saveScenario = useCalculatorStore((state) => state.saveScenario);
  const loadScenario = useCalculatorStore((state) => state.loadScenario);
  const deleteScenario = useCalculatorStore((state) => state.deleteScenario);
  const restoreScenario = useCalculatorStore((state) => state.restoreScenario);
  const resetDraft = useCalculatorStore((state) => state.resetDraft);
  const setTheme = useCalculatorStore((state) => state.setTheme);

  const [scenarioName, setScenarioName] = useState('');
  const [scenariosOpen, setScenariosOpen] = useState(false);

  const canReset = !isDraftPristine(draft);

  const evaluatedScenarios = useMemo(() => {
    if (!scenariosOpen) {
      return new Map<string, IslrSimulationOutput>();
    }
    const map = new Map<string, IslrSimulationOutput>();
    for (const scenario of scenarios) {
      map.set(scenario.id, evaluateDraft(scenario.draft, bcvRates));
    }
    return map;
  }, [scenariosOpen, scenarios, bcvRates]);

  const currentNetBalanceBs = getScenarioNetBalanceBs(simulation);

  const handleSaveScenario = (event?: FormEvent) => {
    event?.preventDefault();
    const saved = saveScenario(scenarioName);
    setScenarioName('');
    appToast('Escenario guardado', {
      description: `Se guardó “${saved.name}” en este navegador.`,
    });
  };

  const handleDeleteScenario = (scenario: SavedScenario) => {
    deleteScenario(scenario.id);
    appToast('Escenario eliminado', {
      description: scenario.name,
      action: {
        label: 'Deshacer',
        onAction: () => {
          restoreScenario(scenario);
        },
      },
    });
  };

  const handleResetDraft = () => {
    resetDraft();
    appToast('Simulación reiniciada', {
      description: 'Se limpiaron los montos del borrador actual.',
    });
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface-elevated/92 backdrop-blur-sm print:static print:bg-surface-elevated print:backdrop-blur-none">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandEmblem />
          <div className="flex min-w-0 flex-col">
            <h1 className="truncate text-base font-bold tracking-tight text-ink sm:text-lg">
              Calculadora ISLR
            </h1>
            <p className="truncate font-mono text-xs text-ink-muted tabular-nums">
              <span className="sm:hidden">
                UT {Math.round(simulation.fiscalParameters.utValueBs).toLocaleString('es-VE')} · USD{' '}
                {simulation.referenceRate.rateBs !== null
                  ? Math.round(simulation.referenceRate.rateBs).toLocaleString('es-VE')
                  : '—'}
              </span>
              <span className="hidden sm:inline">
                UT Bs.{' '}
                {simulation.fiscalParameters.utValueBs.toLocaleString('es-VE', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{' '}
                · BCV {formatRate(simulation.referenceRate.rateBs)}
              </span>
            </p>
          </div>
        </div>

        <Toolbar
          aria-label="Acciones de la calculadora"
          className="flex shrink-0 items-center gap-1.5 print:hidden"
        >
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
                <Bookmark className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                  Escenarios{scenarios.length > 0 ? ` (${scenarios.length})` : ''}
                </span>
                {scenarios.length > 0 ? (
                  <span className="font-mono text-xs font-semibold sm:hidden">
                    {scenarios.length}
                  </span>
                ) : null}
              </>
            }
            triggerLabel="Escenarios guardados"
            triggerTitle="Escenarios guardados"
            triggerClassName="min-w-9 px-2 sm:w-auto sm:px-3"
            title="Escenarios guardados"
            description="Guarda simulaciones localmente para compararlas al instante con tu borrador actual."
          >
            <div className="flex flex-col gap-5">
              <form onSubmit={handleSaveScenario} className="flex items-end gap-2">
                <Field className="flex flex-1 flex-col gap-1">
                  <FieldLabel className="text-xs font-medium text-ink">
                    Nombre del escenario
                  </FieldLabel>
                  <Input
                    name="scenario-name"
                    autoComplete="off"
                    placeholder="Ej. Con alquiler y gastos médicos…"
                    value={scenarioName}
                    onValueChange={setScenarioName}
                    className="h-10 rounded-xl border border-border-strong bg-surface-elevated px-3 text-sm text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                  />
                </Field>
                <AppButton type="submit" variant="primary" size="md">
                  Guardar
                </AppButton>
              </form>

              {scenarios.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-5 text-center text-xs leading-relaxed text-ink-muted">
                  Aún no has guardado escenarios. Guarda el estado actual para comparar
                  desgravámenes detallados o niveles de ingreso lado a lado.
                </p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {scenarios.map((scenario) => {
                    const evalOutput = evaluatedScenarios.get(scenario.id);
                    const scenarioBalanceBs = evalOutput ? getScenarioNetBalanceBs(evalOutput) : 0;
                    const deltaBs = scenarioBalanceBs - currentNetBalanceBs;
                    const hasCurrentComparison =
                      simulation.income.totalBs > 0 && evalOutput !== undefined;

                    return (
                      <li
                        key={scenario.id}
                        className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface-subtle p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">
                              {scenario.name}
                            </p>
                            <p className="text-xs text-ink-muted">
                              Guardado el {formatIsoDate(scenario.savedAt.slice(0, 10))}
                              {evalOutput
                                ? ` · ${evalOutput.result.deductionRegime === 'itemized' ? 'Detallado' : 'Único'}`
                                : ''}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <AppButton
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                loadScenario(scenario.id);
                                setScenariosOpen(false);
                                appToast('Escenario cargado', {
                                  description: scenario.name,
                                });
                              }}
                            >
                              Cargar
                            </AppButton>
                            <AppButton
                              variant="ghost"
                              size="icon"
                              aria-label={`Eliminar escenario ${scenario.name}`}
                              onClick={() => handleDeleteScenario(scenario)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </AppButton>
                          </div>
                        </div>

                        {evalOutput ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-2.5 text-xs tabular-nums">
                            <div className="flex items-baseline gap-2">
                              <span className="text-ink-muted">
                                {evalOutput.result.outcome === 'tax-payable'
                                  ? 'A pagar:'
                                  : evalOutput.result.outcome === 'tax-credit'
                                    ? 'Crédito:'
                                    : 'Saldo:'}
                              </span>
                              <strong className="font-mono font-semibold text-ink">
                                {formatBs(Math.abs(scenarioBalanceBs))}
                              </strong>
                              {evalOutput.result.outcome === 'tax-payable' &&
                              evalOutput.result.taxPayableUsd !== null ? (
                                <span className="font-mono text-ink-muted">
                                  ({formatUsd(evalOutput.result.taxPayableUsd)})
                                </span>
                              ) : null}
                            </div>

                            {hasCurrentComparison && Math.abs(deltaBs) >= 0.01 ? (
                              <span
                                className={`rounded-full px-2 py-0.5 font-mono text-xs font-medium ${
                                  deltaBs < 0
                                    ? 'bg-credit-soft text-credit'
                                    : 'bg-payable-soft text-payable'
                                }`}
                              >
                                {deltaBs < 0 ? '−' : '+'}
                                {formatBs(Math.abs(deltaBs))} vs. actual
                              </span>
                            ) : hasCurrentComparison ? (
                              <span className="text-ink-muted">Igual al actual</span>
                            ) : null}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </SideDrawer>

          <ConfirmDialog
            trigger={<RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />}
            triggerLabel="Reiniciar calculadora"
            triggerTitle={
              canReset ? 'Reiniciar calculadora' : 'No hay datos ingresados para reiniciar'
            }
            triggerDisabled={!canReset}
            triggerClassName="w-9 px-0"
            title="¿Reiniciar la simulación?"
            description="Se limpiarán todos los ingresos, desgravámenes y créditos del borrador actual. Los escenarios guardados no se borran."
            confirmLabel="Sí, reiniciar todo"
            agentConfirmReason="Limpia todos los montos y parámetros del borrador actual"
            onConfirm={handleResetDraft}
          />

          <AppButton
            variant="secondary"
            size="icon"
            aria-label={THEME_LABEL[theme]}
            title={THEME_LABEL[theme]}
            onClick={() => setTheme(NEXT_THEME[theme])}
          >
            {theme === 'system' ? (
              <SunMoon className="h-4 w-4" aria-hidden="true" />
            ) : theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </AppButton>
        </Toolbar>
      </div>
    </header>
  );
}
