import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { AlertCircle, ChevronDown, Info, Printer, ShieldCheck } from 'lucide-react';
import { getFilingObligationCopy, getWarningMessage } from '../../core/engine';
import {
  formatBs,
  formatIsoDate,
  formatPercent,
  formatRate,
  formatUsd,
  formatUt,
} from '../../core/format';
import { AppButton } from '../../ui/button';
import { HelpTip } from '../../ui/help-tip';
import { ShareDialog } from '../scenarios/ShareDialog';

export function EmptyResultPreview({ simulation }: { simulation: IslrSimulationOutput }) {
  const { fiscalParameters, referenceRate } = simulation;
  const utBs = fiscalParameters.utValueBs;
  const rateBs = referenceRate.rateBs;

  const toRefUsd = (bs: number) => (rateBs && rateBs > 0 ? formatUsd(bs / rateBs) : null);

  const items = [
    {
      label: 'Desgravamen único / tramo exento (Art. 58)',
      ut: formatUt(fiscalParameters.exemptBaseUt),
      bs: formatBs(fiscalParameters.exemptBaseUt * utBs),
      usd: toRefUsd(fiscalParameters.exemptBaseUt * utBs),
    },
    {
      label: 'Umbral neto para declarar (Art. 75)',
      ut: formatUt(fiscalParameters.filingThresholdNetUt),
      bs: formatBs(fiscalParameters.filingThresholdNetUt * utBs),
      usd: toRefUsd(fiscalParameters.filingThresholdNetUt * utBs),
    },
    {
      label: 'Tope global de desgravámenes (Art. 57)',
      ut: formatUt(fiscalParameters.globalDeductionCapUt),
      bs: formatBs(fiscalParameters.globalDeductionCapUt * utBs),
      usd: toRefUsd(fiscalParameters.globalDeductionCapUt * utBs),
    },
    {
      label: 'Tope global por enfermedad catastrófica (Art. 57)',
      ut: formatUt(fiscalParameters.globalCatastrophicDeductionCapUt),
      bs: formatBs(fiscalParameters.globalCatastrophicDeductionCapUt * utBs),
      usd: toRefUsd(fiscalParameters.globalCatastrophicDeductionCapUt * utBs),
    },
  ];

  const thresholdsList = (
    <dl className="divide-y divide-border border-t border-border">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex items-baseline justify-between gap-3 py-3 text-xs tabular-nums"
        >
          <dt className="text-ink-muted">{item.label}</dt>
          <dd className="flex shrink-0 flex-col items-end font-mono">
            <span className="font-semibold text-ink">{item.ut}</span>
            <span className="text-ink-muted">{item.bs}</span>
            {item.usd ? <span className="text-ink-muted">{item.usd}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );

  return (
    <section aria-label="Referencia fiscal vigente">
      <div className="hidden rounded-2xl border border-border bg-surface-elevated p-6 lg:block">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-bold tracking-tight text-ink text-balance">
              Resumen fiscal en vivo
            </h2>
            <p className="text-xs leading-relaxed text-ink-muted text-pretty">
              Al ingresar tus ingresos verás aquí el saldo liquidado en bolívares, su referencia en
              dólares, tu tramo en Tarifa N°&nbsp;1 y el desglose paso a paso.
            </p>
          </div>
        </div>

        <div className="mt-5">{thresholdsList}</div>
      </div>

      <Collapsible className="rounded-2xl border border-border bg-surface-elevated lg:hidden print:hidden">
        <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left transition-colors hover:bg-surface-subtle cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-semibold text-ink">Referencia fiscal vigente</span>
              <span className="text-xs text-ink-muted tabular-nums">
                Art. 75 · {formatUt(fiscalParameters.filingThresholdNetUt)} neto ·{' '}
                {formatUt(fiscalParameters.exemptBaseUt)} exento
              </span>
            </div>
          </div>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 group-data-open:rotate-180"
            aria-hidden="true"
          />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <div className="px-5 pb-4">{thresholdsList}</div>
        </CollapsiblePanel>
      </Collapsible>
    </section>
  );
}

export function ResultCard({ simulation }: { simulation: IslrSimulationOutput }) {
  const { result, breakdown, warnings, referenceRate } = simulation;
  const filingCopy = getFilingObligationCopy(result.filingObligation.reason);

  const isPayable = result.outcome === 'tax-payable';
  const isCredit = result.outcome === 'tax-credit';

  const statusBadgeClasses = isPayable
    ? 'border-payable-border bg-payable-soft text-payable'
    : isCredit
      ? 'border-credit-border bg-credit-soft text-credit'
      : 'border-border bg-surface-muted text-ink';

  const amountColorClass = isPayable ? 'text-payable' : isCredit ? 'text-credit' : 'text-ink';

  const label = isPayable
    ? 'Impuesto estimado a pagar'
    : isCredit
      ? 'Crédito fiscal a favor'
      : result.creditsCoveredTax
        ? 'Impuesto cubierto por créditos'
        : 'Sin impuesto a pagar';

  const amountBs = isPayable ? result.taxPayableBs : isCredit ? result.taxCreditBs : 0;
  const amountUt = isPayable ? result.taxPayableUt : isCredit ? result.taxCreditUt : 0;
  const amountUsd = isPayable
    ? result.taxPayableUsd
    : isCredit
      ? result.taxCreditUsd
      : result.globalReferenceRateBs !== null
        ? 0
        : null;

  const regimeLabel =
    result.deductionRegime === 'itemized'
      ? 'Desgravamen detallado (Art. 57)'
      : `Desgravamen único (${formatUt(simulation.fiscalParameters.exemptBaseUt)})`;

  const usdEntriesWithRate = simulation.income.entries.filter(
    (entry) => entry.currency === 'USD' && entry.effectiveRateBs !== null && entry.amountBs > 0,
  );
  const isMultiEntryMode = simulation.income.entries.length > 1;
  const primaryEntry = usdEntriesWithRate[0];
  const refRateBs = referenceRate.rateBs;
  const hasDualRateDifference =
    refRateBs !== null &&
    usdEntriesWithRate.some(
      (entry) =>
        entry.effectiveRateBs !== null &&
        Math.abs(entry.effectiveRateBs - refRateBs) / refRateBs > 0.01,
    );

  const activeBracket = breakdown.brackets.find((bracket) => bracket.isActive);

  return (
    <section
      id="result-summary"
      aria-labelledby="result-summary-heading"
      className="flex scroll-mt-20 flex-col gap-3"
    >
      <div className="rounded-2xl border border-border bg-surface-elevated p-5 sm:p-6">
        <h2 id="result-summary-heading" className="sr-only">
          Resultado estimado del ISLR
        </h2>
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${statusBadgeClasses}`}
          >
            {label}
          </span>
        </div>

        <div aria-live="polite" className="mt-4">
          <p
            data-testid="final-outcome-bs"
            className={`font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${amountColorClass}`}
          >
            {formatBs(amountBs)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-ink-muted tabular-nums">
            {amountUsd !== null ? (
              <span>
                Ref. <strong className="font-semibold text-ink">{formatUsd(amountUsd)}</strong>
              </span>
            ) : null}
            <span>{formatUt(amountUt)}</span>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs tabular-nums">
          <div className="flex flex-col gap-1">
            <dt className="inline-flex items-center gap-1 leading-none text-ink-muted">
              <span>Tasa efectiva</span>
              <HelpTip
                label="Ayuda sobre tasa efectiva"
                text="Porcentaje real de tu enriquecimiento neto anual que representa el impuesto del ejercicio, después de aplicar el tramo exento, desgravámenes y sustraendo."
              />
            </dt>
            <dd className="font-mono text-sm font-semibold text-ink">
              {formatPercent(breakdown.rates.effectiveRatePercent)}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="inline-flex items-center gap-1 leading-none text-ink-muted">
              <span>Tasa marginal</span>
              <HelpTip
                label="Ayuda sobre tasa marginal"
                text="Porcentaje de la Tarifa N° 1 aplicado al tramo más alto en el que cae tu base gravable. No se aplica a todo tu ingreso, solo al excedente."
              />
            </dt>
            <dd className="font-mono text-sm font-semibold text-ink">
              {formatPercent(breakdown.rates.marginalRatePercent)}
              {activeBracket ? (
                <span className="ml-1.5 font-sans text-xs font-normal text-ink-muted">
                  (Tramo #{activeBracket.id})
                </span>
              ) : null}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-col gap-2 border-t border-border pt-3.5 text-xs leading-relaxed text-ink-muted">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-pretty">
            <span>
              <strong className="font-semibold text-ink">{filingCopy.title}</strong> · {regimeLabel}
              .
            </span>
            <HelpTip label={`Ayuda sobre ${filingCopy.title}`} text={filingCopy.description} />
          </div>

          {breakdown.rates.nextBracketMargin ? (
            <p className="tabular-nums">
              Margen antes del tramo{' '}
              <strong className="font-mono font-semibold text-ink">
                {breakdown.rates.nextBracketMargin.nextBracketRatePercent}%
              </strong>
              :{' '}
              <span className="font-mono text-ink">
                {formatUt(breakdown.rates.nextBracketMargin.remainingUt)}
              </span>{' '}
              ({formatBs(breakdown.rates.nextBracketMargin.remainingBs)}).
            </p>
          ) : null}

          {hasDualRateDifference ? (
            <div className="mt-1 flex items-start gap-2 rounded-xl bg-surface-subtle p-2.5 text-xs text-ink-muted tabular-nums">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span className="text-pretty">
                {isMultiEntryMode && usdEntriesWithRate.length > 1 ? (
                  <>
                    Referencia en USD calculada a la tasa BCV vigente (
                    <span className="font-mono text-ink">{formatRate(referenceRate.rateBs)}</span>).
                    Tus {usdEntriesWithRate.length} pagos en USD se convirtieron cada uno a la tasa
                    BCV de su fecha.
                  </>
                ) : primaryEntry?.effectiveRateBs !== null && primaryEntry ? (
                  <>
                    Referencia en USD calculada a la tasa BCV vigente (
                    <span className="font-mono text-ink">{formatRate(referenceRate.rateBs)}</span>).
                    Tu ingreso se convirtió a{' '}
                    <span className="font-mono text-ink">
                      {formatRate(primaryEntry.effectiveRateBs)}
                    </span>
                    {primaryEntry.rateEffectiveDate
                      ? ` (${formatIsoDate(primaryEntry.rateEffectiveDate)})`
                      : ''}
                    .
                  </>
                ) : null}
              </span>
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-border pt-3.5 print:hidden">
          <ShareDialog triggerClassName="h-9 flex-1 rounded-xl" />
          <AppButton
            variant="secondary"
            size="sm"
            className="h-9 flex-1 rounded-xl"
            aria-label="Imprimir o guardar PDF"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Imprimir / PDF</span>
          </AppButton>
        </div>
      </div>

      {warnings.length > 0 ? (
        <div
          role="alert"
          className="flex flex-col gap-1.5 rounded-xl border border-warning-border bg-warning-soft px-3.5 py-3 text-xs text-warning"
        >
          {Array.from(new Set(warnings.map((warning) => getWarningMessage(warning)))).map(
            (message) => (
              <div key={message} className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{message}</span>
              </div>
            ),
          )}
        </div>
      ) : null}
    </section>
  );
}
