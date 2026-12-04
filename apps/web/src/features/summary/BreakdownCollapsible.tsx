import type {
  BreakdownStep,
  BreakdownStepId,
  IslrSimulationOutput,
} from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { ChevronDown, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { formatBs, formatPercent, formatRate, formatUsd, formatUt } from '../../core/format';
import { AppMeter } from '../../ui/meter';
import { Segmented, type SegmentedOption } from '../../ui/segmented';
import { AppTabsList, AppTabsPanel, AppTabsTab, Tabs } from '../../ui/tabs';

type BreakdownUnit = 'bs' | 'ut' | 'usd';

const PRINT_STEP_LABELS: Record<BreakdownStepId, string> = {
  'annual-net-enrichment': 'Enriquecimiento neto anual',
  'applied-deduction': 'Desgravamen aplicado',
  'taxable-enrichment': 'Enriquecimiento neto gravable',
  'tax-per-tariff': 'Impuesto según Tarifa N° 1',
  'applied-rebates': 'Rebajas personales y familiares (Art. 61)',
  'fiscal-year-tax': 'Impuesto del ejercicio',
  'tax-credits': 'Retenciones, anticipos y créditos',
  'final-balance': 'Saldo final liquidado',
};

interface ReceiptRow {
  id: string;
  label: string;
  step: BreakdownStep;
  kind: 'item' | 'deduction' | 'subtotal' | 'final';
  sectionBreak?: boolean;
}

function formatStepValue(step: BreakdownStep, unit: BreakdownUnit, isDeduction: boolean): string {
  const formatted =
    unit === 'bs'
      ? formatBs(step.amountBs)
      : unit === 'ut'
        ? formatUt(step.amountUt)
        : formatUsd(step.amountUsd);

  if (!isDeduction || step.amountBs <= 0 || formatted === '—') {
    return formatted;
  }

  return `−\u00A0${formatted}`;
}

function buildReceiptRows(simulation: IslrSimulationOutput): ReceiptRow[] {
  const stepsById = new Map<BreakdownStepId, BreakdownStep>(
    simulation.breakdown.steps.map((step) => [step.id, step]),
  );

  const getStep = (id: BreakdownStepId): BreakdownStep => {
    const step = stepsById.get(id);
    if (!step) {
      throw new Error(`Missing breakdown step: ${id}`);
    }
    return step;
  };

  const incomeStep = getStep('annual-net-enrichment');
  const deductionStep = getStep('applied-deduction');
  const taxableStep = getStep('taxable-enrichment');
  const tariffStep = getStep('tax-per-tariff');
  const rebatesStep = getStep('applied-rebates');
  const fiscalTaxStep = getStep('fiscal-year-tax');
  const creditsStep = getStep('tax-credits');
  const finalStep = getStep('final-balance');

  const { result, breakdown } = simulation;
  const activeBracket = breakdown.brackets.find((bracket) => bracket.isActive);

  const deductionLabel =
    result.deductionRegime === 'itemized' ? 'Desgravamen detallado' : 'Desgravamen único';

  const tariffLabel = activeBracket
    ? `Impuesto Tarifa N° 1 (${activeBracket.ratePercent}%)`
    : 'Impuesto Tarifa N° 1';

  const finalLabel =
    result.outcome === 'tax-payable'
      ? 'Saldo a pagar'
      : result.outcome === 'tax-credit'
        ? 'Crédito a favor'
        : result.creditsCoveredTax
          ? 'Saldo final (cubierto)'
          : 'Sin impuesto a pagar';

  const rows: ReceiptRow[] = [
    {
      id: 'income',
      label: 'Ingreso neto',
      step: incomeStep,
      kind: 'item',
    },
  ];

  if (deductionStep.amountBs > 0) {
    rows.push({
      id: 'deduction',
      label: deductionLabel,
      step: deductionStep,
      kind: 'deduction',
    });
  }

  rows.push({
    id: 'taxable-base',
    label: 'Base gravable',
    step: taxableStep,
    kind: 'subtotal',
  });

  const hasTaxSectionItems =
    tariffStep.amountBs > 0 || rebatesStep.amountBs > 0 || creditsStep.amountBs > 0;

  if (hasTaxSectionItems) {
    let firstInTaxSection = true;
    const consumeSectionBreak = () => {
      const value = firstInTaxSection;
      firstInTaxSection = false;
      return value;
    };

    if (tariffStep.amountBs > 0) {
      rows.push({
        id: 'tariff',
        label: tariffLabel,
        step: tariffStep,
        kind: 'item',
        sectionBreak: consumeSectionBreak(),
      });
    }

    if (rebatesStep.amountBs > 0) {
      rows.push({
        id: 'rebates',
        label: 'Rebajas (Art. 61)',
        step: rebatesStep,
        kind: 'deduction',
        sectionBreak: consumeSectionBreak(),
      });
    }

    if (creditsStep.amountBs > 0 && tariffStep.amountBs > 0) {
      rows.push({
        id: 'fiscal-year-tax',
        label: 'Impuesto del ejercicio',
        step: fiscalTaxStep,
        kind: 'subtotal',
      });
    }

    if (creditsStep.amountBs > 0) {
      rows.push({
        id: 'credits',
        label: 'Retenciones y créditos',
        step: creditsStep,
        kind: 'deduction',
        sectionBreak: consumeSectionBreak(),
      });
    }
  }

  rows.push({
    id: 'final',
    label: finalLabel,
    step: finalStep,
    kind: 'final',
  });

  return rows;
}

function StepsReceipt({ simulation }: { simulation: IslrSimulationOutput }) {
  const [unit, setUnit] = useState<BreakdownUnit>('bs');
  const hasUsdReference = simulation.referenceRate.rateBs !== null;

  const activeUnit: BreakdownUnit = unit === 'usd' && !hasUsdReference ? 'bs' : unit;

  const unitOptions: readonly SegmentedOption<BreakdownUnit>[] = hasUsdReference
    ? [
        { value: 'bs', label: 'Bs.' },
        { value: 'ut', label: 'UT' },
        { value: 'usd', label: 'USD' },
      ]
    : [
        { value: 'bs', label: 'Bs.' },
        { value: 'ut', label: 'UT' },
      ];

  const rows = buildReceiptRows(simulation);
  const { outcome } = simulation.result;
  const finalAmountTone =
    outcome === 'tax-payable'
      ? 'text-payable'
      : outcome === 'tax-credit'
        ? 'text-credit'
        : 'text-ink';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-ink-muted">Unidad</span>
        <Segmented
          size="sm"
          ariaLabel="Unidad del desglose"
          value={activeUnit}
          onValueChange={setUnit}
          options={unitOptions}
        />
      </div>

      <dl className="border-y border-border text-xs tabular-nums">
        {rows.map((row, index) => {
          const isFinal = row.kind === 'final';
          const isSubtotal = row.kind === 'subtotal';
          const isDeduction = row.kind === 'deduction';

          const topBorderClass =
            index === 0
              ? ''
              : isFinal
                ? 'border-t border-border-strong/60'
                : row.sectionBreak
                  ? 'border-t border-border'
                  : isSubtotal
                    ? 'border-t border-border'
                    : 'border-t border-border/50';

          const rowSurfaceClass = isFinal
            ? 'bg-surface-subtle font-semibold text-ink py-3'
            : isSubtotal
              ? 'bg-surface-subtle/65 font-semibold text-ink py-2.5'
              : row.sectionBreak
                ? 'pt-3.5 pb-2.5 text-ink'
                : 'py-2.5 text-ink';

          const valueToneClass = isFinal
            ? finalAmountTone
            : isDeduction
              ? 'text-ink-muted'
              : 'text-ink';

          return (
            <div
              key={row.id}
              className={`flex items-baseline justify-between gap-3 px-2.5 ${topBorderClass} ${rowSurfaceClass}`}
            >
              <dt className={`min-w-0 text-pretty ${isDeduction ? 'text-ink-muted' : ''}`}>
                {row.label}
              </dt>
              <dd className={`shrink-0 whitespace-nowrap font-mono ${valueToneClass}`}>
                {formatStepValue(row.step, activeUnit, isDeduction)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function StepsPrintTable({ simulation }: { simulation: IslrSimulationOutput }) {
  return (
    <div className="rounded-xl border border-border">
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
            <th scope="col" className="px-3 py-2.5 text-right">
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
                  {PRINT_STEP_LABELS[step.id]}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{formatBs(step.amountBs)}</td>
                <td className="px-3 py-2.5 text-right font-mono text-ink-muted">
                  {formatUt(step.amountUt)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-ink-muted">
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
    <div className="overflow-x-auto border-y border-border">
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
  const [open, setOpen] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : false,
  );

  return (
    <section aria-label="Desglose técnico del cálculo">
      <Collapsible
        open={open}
        onOpenChange={setOpen}
        className="rounded-2xl border border-border bg-surface-elevated print:hidden"
      >
        <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left transition-colors hover:bg-surface-subtle cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-ink">Ver cómo se calculó</span>
              <span className="text-xs text-ink-muted tabular-nums">
                Liquidación · Tarifa N°&nbsp;1 · Marginal {formatPercent(rates.marginalRatePercent)}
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
                <AppTabsTab value="steps">Liquidación</AppTabsTab>
                <AppTabsTab value="brackets">Tarifa N° 1</AppTabsTab>
              </AppTabsList>

              <AppTabsPanel value="steps">
                <StepsReceipt simulation={simulation} />
              </AppTabsPanel>

              <AppTabsPanel value="brackets">
                <BracketsTable simulation={simulation} />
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
        <StepsPrintTable simulation={simulation} />
        <h3 className="text-sm font-semibold text-ink">Tarifa N° 1 (Art. 50 Ley de ISLR)</h3>
        <BracketsTable simulation={simulation} />
      </div>
    </section>
  );
}
