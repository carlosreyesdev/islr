import type { BreakdownStepId, IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { ChevronDown, FileSpreadsheet } from 'lucide-react';
import { formatBs, formatPercent, formatRate, formatUsd, formatUt } from '../../core/format';
import { AppMeter } from '../../ui/meter';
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
          <tr className="border-b border-border bg-surface-subtle text-xs font-semibold text-ink-muted">
            <th scope="col" className="px-3 py-2.5">
              Paso
            </th>
            <th scope="col" className="px-3 py-2.5 text-right">
              Bs.
            </th>
            <th scope="col" className="px-3 py-2.5 text-right">
              UT
            </th>
            <th scope="col" className="hidden px-3 py-2.5 text-right sm:table-cell">
              USD ref.
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {simulation.breakdown.steps.map((step) => {
            const isTotal = step.operator === 'equals';
            return (
              <tr
                key={step.id}
                className={isTotal ? 'bg-surface-subtle font-semibold text-ink' : 'text-ink'}
              >
                <td className="px-3 py-2.5">
                  <span className="mr-1.5 font-mono text-xs text-ink-muted">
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
          <tr className="border-b border-border bg-surface-subtle text-xs font-semibold text-ink-muted">
            <th scope="col" className="px-3 py-2.5">
              Tramo (UT)
            </th>
            <th scope="col" className="px-3 py-2.5 text-right">
              %
            </th>
            <th scope="col" className="px-3 py-2.5 text-right">
              Sustraendo
            </th>
            <th scope="col" className="px-3 py-2.5">
              Avance
            </th>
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
                    ? 'bg-accent-soft font-semibold text-ink'
                    : bracket.status === 'passed'
                      ? 'text-ink'
                      : 'text-ink-muted'
                }
              >
                <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                  {rangeLabel}
                  {bracket.isActive ? (
                    <span className="ml-1.5 inline-block rounded-md bg-accent px-1.5 py-0.5 font-sans text-xs font-semibold text-accent-ink">
                      Actual
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{bracket.ratePercent}%</td>
                <td className="px-3 py-2.5 text-right font-mono">{bracket.subtrahendUt} UT</td>
                <td className="w-24 px-3 py-2.5">
                  <AppMeter
                    compact
                    label={`Avance en tramo ${rangeLabel} UT`}
                    value={bracket.fillPercent}
                    tone={bracket.isActive ? 'accent' : 'muted'}
                  />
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
      <Collapsible className="rounded-2xl border border-border bg-surface-elevated print:hidden">
        <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left transition-colors hover:bg-surface-subtle cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-ink">Ver cómo se calculó</span>
              <span className="text-xs text-ink-muted tabular-nums">
                Liquidación en 8 pasos · Tarifa N°&nbsp;1 · Marginal{' '}
                {formatPercent(rates.marginalRatePercent)}
              </span>
            </div>
          </div>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 group-data-open:rotate-180"
            aria-hidden="true"
          />
        </CollapsibleTrigger>

        <CollapsiblePanel>
          <div className="border-t border-border px-5 py-4">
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
                    <div className="rounded-xl border border-border bg-surface-subtle p-3.5">
                      <span className="text-xs font-medium text-ink-muted">Tasa efectiva</span>
                      <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
                        {formatPercent(rates.effectiveRatePercent)}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">Sobre enriquecimiento neto</p>
                    </div>

                    <div className="rounded-xl border border-border bg-surface-subtle p-3.5">
                      <span className="text-xs font-medium text-ink-muted">Tasa marginal</span>
                      <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
                        {formatPercent(rates.marginalRatePercent)}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {rates.activeBracketId
                          ? `Tramo #${rates.activeBracketId} Tarifa 1`
                          : 'Exento / sin base'}
                      </p>
                    </div>
                  </div>

                  {rates.nextBracketMargin ? (
                    <div className="rounded-xl border border-border bg-surface-subtle p-3.5 text-xs tabular-nums">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-ink-muted">
                          Margen antes del tramo {rates.nextBracketMargin.nextBracketRatePercent}%
                        </span>
                        <span className="font-mono font-semibold text-ink">
                          {formatUt(rates.nextBracketMargin.remainingUt)}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-ink-muted">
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
          </div>
        </CollapsiblePanel>
      </Collapsible>

      <div className="hidden flex-col gap-4 print:flex">
        <div className="border-b border-border pb-2 text-xs text-ink-muted tabular-nums">
          Ejercicio fiscal {simulation.fiscalParameters.fiscalYear} · UT Bs.&nbsp;
          {simulation.fiscalParameters.utValueBs} · Tasa ref.{' '}
          {formatRate(simulation.referenceRate.rateBs)}
        </div>
        <h3 className="text-sm font-semibold text-ink">Liquidación paso a paso (8 pasos)</h3>
        <StepsTable simulation={simulation} />
        <h3 className="text-sm font-semibold text-ink">Tarifa N° 1 (Art. 50 Ley de ISLR)</h3>
        <BracketsTable simulation={simulation} />
      </div>
    </section>
  );
}
