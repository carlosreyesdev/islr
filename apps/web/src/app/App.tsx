import { ArrowUp, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBcvRates } from '../core/bcv-query';
import { evaluateDraft } from '../core/engine';
import { formatBs, formatUsd } from '../core/format';
import { useCalculatorStore } from '../core/store';
import { CustomizeCollapsible } from '../features/customize/CustomizeCollapsible';
import { IncomeHero } from '../features/income/IncomeHero';
import { HeaderToolbar } from '../features/scenarios/HeaderToolbar';
import { BreakdownCollapsible } from '../features/summary/BreakdownCollapsible';
import { EmptyResultPreview, ResultCard } from '../features/summary/ResultCard';
import { AppButton } from '../ui/button';
import { AppToastRegion } from '../ui/toast';

export function App() {
  const draft = useCalculatorStore((state) => state.draft);
  const sharedBannerActive = useCalculatorStore((state) => state.sharedBannerActive);
  const dismissSharedBanner = useCalculatorStore((state) => state.dismissSharedBanner);

  const { data: bcvData, isFetching: bcvFetching, refetch: refetchBcv } = useBcvRates();
  const bcvRates = bcvData?.rates ?? [];

  const simulation = useMemo(() => evaluateDraft(draft, bcvRates), [draft, bcvRates]);

  const hasResult =
    simulation.income.totalBs > 0 ||
    simulation.labor.hasEnteredAmount ||
    simulation.credits.totalBs > 0 ||
    simulation.warnings.length > 0;

  const resultContainerRef = useRef<HTMLDivElement | null>(null);
  const [showMobileDock, setShowMobileDock] = useState(false);

  useEffect(() => {
    if (!hasResult || typeof IntersectionObserver === 'undefined') {
      setShowMobileDock(false);
      return;
    }
    const target = resultContainerRef.current;
    if (!target) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setShowMobileDock(!entry.isIntersecting);
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasResult]);

  const dockAmountBs =
    simulation.result.outcome === 'tax-payable'
      ? simulation.result.taxPayableBs
      : simulation.result.outcome === 'tax-credit'
        ? simulation.result.taxCreditBs
        : 0;
  const dockAmountUsd =
    simulation.result.outcome === 'tax-payable'
      ? simulation.result.taxPayableUsd
      : simulation.result.outcome === 'tax-credit'
        ? simulation.result.taxCreditUsd
        : null;
  const dockLabel =
    simulation.result.outcome === 'tax-payable'
      ? 'A pagar'
      : simulation.result.outcome === 'tax-credit'
        ? 'Crédito a favor'
        : 'Sin impuesto';

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-ink focus:outline-2 focus:outline-offset-2 focus:outline-ring print:hidden"
      >
        Saltar al contenido principal
      </a>

      <HeaderToolbar
        simulation={simulation}
        bcvRates={bcvRates}
        bcvSource={bcvData?.source ?? 'empty'}
        bcvFetching={bcvFetching}
        onRefreshBcv={() => {
          void refetchBcv();
        }}
      />

      {sharedBannerActive ? (
        <div className="border-b border-credit-border bg-credit-soft print:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 text-xs text-credit sm:px-6">
            <span>Simulación cargada desde un enlace compartido.</span>
            <AppButton
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-credit hover:bg-credit/10"
              aria-label="Cerrar aviso de enlace compartido"
              onClick={dismissSharedBanner}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </AppButton>
          </div>
        </div>
      ) : null}

      <main
        id="main-content"
        className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 content-start gap-5 px-4 py-6 sm:px-6 sm:py-8 lg:grid-cols-[minmax(0,1.22fr)_minmax(0,0.95fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-6"
      >
        <div className="order-1 min-w-0 lg:col-start-1 lg:row-start-1">
          <IncomeHero simulation={simulation} />
        </div>

        <aside
          aria-label="Resumen y desglose fiscal"
          className="order-2 flex min-w-0 flex-col gap-5 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 print:static"
        >
          {hasResult ? (
            <>
              <div ref={resultContainerRef}>
                <ResultCard simulation={simulation} />
              </div>
              <BreakdownCollapsible simulation={simulation} />
            </>
          ) : (
            <EmptyResultPreview simulation={simulation} />
          )}
        </aside>

        <div className="order-3 min-w-0 lg:col-start-1 lg:row-start-2">
          <CustomizeCollapsible simulation={simulation} />
        </div>
      </main>

      {hasResult && showMobileDock ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface-elevated/95 px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden print:hidden">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
            <div className="min-w-0 tabular-nums">
              <span className="block text-xs text-ink-muted">{dockLabel}</span>
              <span className="block truncate font-mono text-sm font-bold text-ink">
                {formatBs(dockAmountBs)}
                {dockAmountUsd !== null ? ` · ${formatUsd(dockAmountUsd)}` : ''}
              </span>
            </div>
            <AppButton
              variant="secondary"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              onClick={() => {
                document
                  .getElementById('result-summary')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Ver resumen
            </AppButton>
          </div>
        </div>
      ) : null}

      <footer
        className={`mx-auto w-full max-w-6xl px-4 py-6 text-center text-xs text-ink-muted sm:px-6 ${
          hasResult && showMobileDock ? 'pb-24 lg:pb-6' : ''
        }`}
      >
        <p>
          Simulador informativo · Ley de ISLR Venezuela (Tarifa N°&nbsp;1, ejercicio{' '}
          {simulation.fiscalParameters.fiscalYear}). Todo el cálculo ocurre en tu navegador.
        </p>
        <p className="mt-1.5 print:hidden">
          Hecho por{' '}
          <a
            href="https://carlosreyes.me"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-border-strong underline-offset-3 transition-colors hover:text-ink"
          >
            Carlos Reyes
          </a>{' '}
          ·{' '}
          <a
            href="https://github.com/carlosreyesdev/islr"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-border-strong underline-offset-3 transition-colors hover:text-ink"
          >
            Código abierto en GitHub
          </a>
        </p>
      </footer>

      <AppToastRegion />
    </div>
  );
}
