import { X } from 'lucide-react';
import { useMemo } from 'react';
import { useBcvRates } from '../core/bcv-query';
import { evaluateDraft } from '../core/engine';
import { useCalculatorStore } from '../core/store';
import { CustomizeCollapsible } from '../features/customize/CustomizeCollapsible';
import { IncomeHero } from '../features/income/IncomeHero';
import { HeaderToolbar } from '../features/scenarios/HeaderToolbar';
import { BreakdownCollapsible } from '../features/summary/BreakdownCollapsible';
import { ResultCard } from '../features/summary/ResultCard';
import { AppButton } from '../ui/button';

export function App() {
  const draft = useCalculatorStore((state) => state.draft);
  const sharedBannerActive = useCalculatorStore((state) => state.sharedBannerActive);
  const dismissSharedBanner = useCalculatorStore((state) => state.dismissSharedBanner);

  const { data: bcvData, isFetching: bcvFetching, refetch: refetchBcv } = useBcvRates();

  const simulation = useMemo(
    () => evaluateDraft(draft, bcvData?.rates ?? []),
    [draft, bcvData?.rates],
  );

  const hasResult =
    simulation.income.totalBs > 0 ||
    simulation.credits.totalBs > 0 ||
    simulation.warnings.length > 0;

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      <HeaderToolbar
        simulation={simulation}
        bcvSource={bcvData?.source ?? 'empty'}
        bcvFetching={bcvFetching}
        onRefreshBcv={() => {
          void refetchBcv();
        }}
      />

      {sharedBannerActive ? (
        <div className="border-b border-border bg-credit-soft/60 print:hidden">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-2 text-xs text-credit sm:px-6">
            <span>Simulación cargada desde un enlace compartido.</span>
            <AppButton
              variant="ghost"
              size="icon"
              aria-label="Cerrar aviso de enlace compartido"
              onClick={dismissSharedBanner}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </AppButton>
          </div>
        </div>
      ) : null}

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-8 sm:px-6 sm:py-10">
        <IncomeHero simulation={simulation} />

        {hasResult ? <ResultCard simulation={simulation} /> : null}

        <CustomizeCollapsible simulation={simulation} />

        {hasResult ? <BreakdownCollapsible simulation={simulation} /> : null}
      </main>

      <footer className="mx-auto w-full max-w-2xl px-4 py-6 text-center text-[11px] text-ink-muted sm:px-6">
        <p>
          Simulador informativo · Ley de ISLR Venezuela (Tarifa N° 1, ejercicio{' '}
          {simulation.fiscalParameters.fiscalYear}). Todo el cálculo ocurre en tu navegador.
        </p>
      </footer>
    </div>
  );
}
