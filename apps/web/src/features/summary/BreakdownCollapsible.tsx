import type { BreakdownStepId, IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { ChevronDown, FileSpreadsheet } from 'lucide-react';
import { formatBs, formatPercent, formatUsd, formatUt } from '../../core/format';
import { AppTabsList, AppTabsPanel, AppTabsTab, Tabs } from '../../ui/tabs';

const STEP_LABELS: Record<BreakdownStepId, string> = {
  'annual-net-enrichment': 'Enriquecimiento neto anual',
  'applied-deduction': 'Desgravamen aplicado',
  'taxable-enrichment': 'Enriquecimiento neto gravable',
  'tax-per-tariff': 'Impuesto según Tarifa N° 1',
  'applied-rebates': 'Rebajas personales y familiares (Art. 61)',
  'fiscal-year-tax': 'Impuesto del ejercicio',
  'tax-credits': 'Retenciones, anticipos y créditos',
  'final-balance': 'Saldo final liquidado',
};

function StepsTable({ simulation }: { simulation: IslrSimulationOutput }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full border-collapse text-left text-xs tabular-nums">
        <thead>
          <tr className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            <th className="px-3 py-2">Paso</th>
            <th className="px-3 py-2 text-right">Bs.</th>
            <th className="px-3 py-2 text-right">UT</th>
            <th className="hidden px-3 py-2 text-right sm:table-cell">USD ref.</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {simulation.breakdown.steps.map((step) => {
            const isTotal = step.operator === 'equals';
            return (
              <tr
                key={step.id}
                className={isTotal ? 'bg-surface-muted/40 font-semibold text-ink' : 'text-ink'}
              >
                <td className="px-3 py-2.5">
                  <span className="mr-1.5 font-mono text-[11px] text-ink-muted">
                    {step.stepNumber}.
                  </span>
                  {step.isSubtraction ? '(−) ' : ''}
                  {STEP_LABELS[step.id]}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{formatBs(step.amountBs)}</td>
                <td className="px-3 py-2.5 text-right font-mono text-ink-muted">
                  {formatUt(step.amountUt)}
                </td>
                <td className="hidden px-3 py-2.5 text-right font-mono text-ink-muted sm:table-cell">
                  {formatUsd(step.amountUsd)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function BracketsTable({ simulation }: { simulation: IslrSimulationOutput }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full border-collapse text-left text-xs tabular-nums">
        <thead>
          <tr className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            <th className="px-3 py-2">Tramo (UT)</th>
            <th className="px-3 py-2 text-right">%</th>
            <th className="px-3 py-2 text-right">Sustraendo</th>
            <th className="px-3 py-2">Avance</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {simulation.breakdown.brackets.map((bracket) => {
            const rangeLabel =
              bracket.upperBoundUt === null
                ? `> ${bracket.lowerBoundUt.toLocaleString('es-VE')}`
                : `${bracket.lowerBoundUt.toLocaleString('es-VE')} – ${bracket.upperBoundUt.toLocaleString('es-VE')}`;

            return (
              <tr
                key={bracket.id}
                className={
                  bracket.isActive
                    ? 'bg-accent/10 font-semibold text-ink'
                    : bracket.status === 'passed'
                      ? 'text-ink'
                      : 'text-ink-muted'
                }
              >
                <td className="px-3 py-2 font-mono whitespace-nowrap">
                  {rangeLabel}
                  {bracket.isActive ? (
                    <span className="ml-1.5 inline-block rounded bg-accent px-1.5 py-0.5 font-sans text-[10px] font-semibold text-accent-ink">
                      Actual
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-2 text-right font-mono">{bracket.ratePercent}%</td>
                <td className="px-3 py-2 text-right font-mono">{bracket.subtrahendUt} UT</td>
                <td className="w-24 px-3 py-2">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className={`h-full rounded-full ${
                        bracket.isActive ? 'bg-accent' : 'bg-border-strong'
                      }`}
                      style={{ width: `${bracket.fillPercent}%` }}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function BreakdownCollapsible({ simulation }: { simulation: IslrSimulationOutput }) {
  const { rates } = simulation.breakdown;

  return (
    <section aria-label="Desglose técnico del cálculo">
      <Collapsible className="rounded-2xl border border-border bg-surface-elevated shadow-2xs print:hidden">
        <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left hover:bg-surface-muted/40 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-ink">Ver cómo se calculó</span>
              <span className="text-xs text-ink-muted tabular-nums">
                Liquidación en 8 pasos · Tarifa N° 1 · Tasa marginal{' '}
                {formatPercent(rates.marginalRatePercent)}
              </span>
            </div>
          </div>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-ink-muted transition-transform data-open:rotate-180"
            aria-hidden="true"
          />
        </CollapsibleTrigger>

        <CollapsiblePanel className="border-t border-border px-5 py-4">
          <Tabs defaultValue="steps">
            <AppTabsList aria-label="Vistas del desglose fiscal">
              <AppTabsTab value="steps">8 pasos</AppTabsTab>
              <AppTabsTab value="brackets">Tarifa N° 1</AppTabsTab>
              <AppTabsTab value="rates">Tasas</AppTabsTab>
            </AppTabsList>

            <AppTabsPanel value="steps">
              <StepsTable simulation={simulation} />
            </AppTabsPanel>

            <AppTabsPanel value="brackets">
              <BracketsTable simulation={simulation} />
            </AppTabsPanel>

            <AppTabsPanel value="rates">
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-surface-muted/45 p-3">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                      Tasa efectiva
                    </span>
                    <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
                      {formatPercent(rates.effectiveRatePercent)}
                    </p>
                    <p className="text-[11px] text-ink-muted">Sobre enriquecimiento neto</p>
                  </div>

                  <div className="rounded-xl border border-border bg-surface-muted/45 p-3">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                      Tasa marginal
                    </span>
                    <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
                      {formatPercent(rates.marginalRatePercent)}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {rates.activeBracketId
                        ? `Tramo #${rates.activeBracketId} Tarifa 1`
                        : 'Exento / sin base'}
                    </p>
                  </div>
                </div>

                {rates.nextBracketMargin ? (
                  <div className="rounded-xl border border-border bg-surface-muted/35 p-3 text-xs tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted">
                        Margen antes del tramo {rates.nextBracketMargin.nextBracketRatePercent}%
                      </span>
                      <span className="font-mono font-semibold text-ink">
                        {formatUt(rates.nextBracketMargin.remainingUt)}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-ink-muted">
                      {formatBs(rates.nextBracketMargin.remainingBs)}
                      {rates.nextBracketMargin.remainingUsd !== null
                        ? ` (${formatUsd(rates.nextBracketMargin.remainingUsd)})`
                        : ''}
                    </p>
                  </div>
                ) : null}
              </div>
            </AppTabsPanel>
          </Tabs>
        </CollapsiblePanel>
      </Collapsible>

      <div className="hidden flex-col gap-4 print:flex">
        <h3 className="text-sm font-semibold text-ink">Liquidación paso a paso (8 pasos)</h3>
        <StepsTable simulation={simulation} />
        <h3 className="text-sm font-semibold text-ink">Tarifa N° 1 (Art. 50 Ley de ISLR)</h3>
        <BracketsTable simulation={simulation} />
      </div>
    </section>
  );
}
