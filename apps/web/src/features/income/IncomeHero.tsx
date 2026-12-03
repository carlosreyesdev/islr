import type { CurrencyCode, IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Input, InputGroup } from '@ui-sdk/react/input';
import { ChevronDown } from 'lucide-react';
import { getMonetaryErrorMessage, getRateSourceLabel } from '../../core/engine';
import { formatBs, formatIsoDate, formatRate, formatUsd, formatUt } from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { AppButton } from '../../ui/button';
import { Segmented } from '../../ui/segmented';
import { IncomeEntriesEditor } from './IncomeEntriesEditor';

const CURRENCY_OPTIONS: readonly { value: CurrencyCode; label: string }[] = [
  { value: 'USD', label: 'USD' },
  { value: 'Bs', label: 'Bs.' },
];

export function IncomeHero({ simulation }: { simulation: IslrSimulationOutput }) {
  const incomeMode = useCalculatorStore((state) => state.draft.incomeMode);
  const lumpSum = useCalculatorStore((state) => state.draft.lumpSumIncome);
  const setIncomeMode = useCalculatorStore((state) => state.setIncomeMode);
  const updateLumpSum = useCalculatorStore((state) => state.updateLumpSumIncome);

  const resolved = simulation.income.entries[0];
  const isUsd = lumpSum.currency === 'USD';
  const hasIncome = simulation.income.totalBs > 0;

  const errorMessages: string[] = [];
  if (resolved) {
    if (resolved.errorCodes.amount) {
      errorMessages.push(getMonetaryErrorMessage(resolved.errorCodes.amount));
    }
    if (resolved.errorCodes.date) {
      errorMessages.push(getMonetaryErrorMessage(resolved.errorCodes.date));
    }
    if (resolved.errorCodes.rate) {
      errorMessages.push(getMonetaryErrorMessage(resolved.errorCodes.rate));
    }
  }

  return (
    <section
      aria-labelledby="hero-income-heading"
      className="rounded-3xl border border-border bg-surface-elevated p-5 shadow-xs sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="hero-income-heading" className="text-lg font-semibold tracking-tight text-ink">
            ¿Cuánto ganaste en el año?
          </h2>
          <p className="text-xs text-ink-muted">
            {incomeMode === 'entries'
              ? `Sumando ${simulation.income.entries.length} percepciones por fecha.`
              : 'Ingresa tu ingreso neto anual en dólares o bolívares.'}
          </p>
        </div>

        {incomeMode === 'lump-sum' ? (
          <Segmented
            ariaLabel="Moneda del ingreso anual"
            value={lumpSum.currency}
            onValueChange={(currency) => updateLumpSum({ currency })}
            options={CURRENCY_OPTIONS}
          />
        ) : (
          <AppButton variant="ghost" size="sm" onClick={() => setIncomeMode('lump-sum')}>
            Volver a monto único
          </AppButton>
        )}
      </div>

      {incomeMode === 'lump-sum' ? (
        <div className="mt-5 flex flex-col gap-3">
          <Field
            invalid={errorMessages.length > 0 ? true : undefined}
            className="flex flex-col gap-1.5"
          >
            <FieldLabel className="sr-only">Monto de ingreso anual</FieldLabel>
            <InputGroup className="flex h-15 items-center rounded-2xl border border-border-strong bg-surface px-4 transition-colors focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring data-invalid:border-danger">
              <span className="mr-3 font-mono text-base font-semibold text-ink-muted select-none">
                {isUsd ? 'USD' : 'Bs.'}
              </span>
              <Input
                inputMode="decimal"
                placeholder="0,00"
                value={lumpSum.amount}
                onValueChange={(amount) => updateLumpSum({ amount })}
                className="w-full bg-transparent font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums outline-none placeholder:text-ink-muted/45 sm:text-3xl"
              />
            </InputGroup>
            {errorMessages.length > 0 ? (
              <FieldError match className="text-xs font-medium text-danger">
                {errorMessages.join(' ')}
              </FieldError>
            ) : null}
          </Field>

          {hasIncome && resolved ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
              <span>
                Equivale a{' '}
                <strong className="font-mono font-medium text-ink">
                  {formatBs(simulation.income.totalBs)}
                </strong>{' '}
                · {formatUt(simulation.income.totalUt)}
              </span>
              {isUsd && resolved.effectiveRateBs !== null ? (
                <span className="font-mono">
                  {getRateSourceLabel(resolved.rateSource)} · {formatRate(resolved.effectiveRateBs)}
                </span>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Aplicamos automáticamente el desgravamen único (
              {formatUt(simulation.fiscalParameters.singleDeductionUt)}) y tu rebaja personal (
              {formatUt(simulation.fiscalParameters.personalRebateUt)}).
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
            {isUsd ? (
              <Collapsible defaultOpen={lumpSum.manualRate.trim().length > 0}>
                <CollapsibleTrigger className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring rounded">
                  <ChevronDown
                    className="h-3.5 w-3.5 transition-transform data-open:rotate-180"
                    aria-hidden="true"
                  />
                  {lumpSum.manualRate.trim().length > 0
                    ? 'Tasa manual personalizada'
                    : 'Ajustar fecha o tasa BCV'}
                </CollapsibleTrigger>
                <CollapsiblePanel className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field className="flex flex-col gap-1">
                    <FieldLabel className="text-xs font-medium text-ink-muted">
                      Fecha de referencia BCV
                    </FieldLabel>
                    <Input
                      type="date"
                      value={lumpSum.date}
                      onValueChange={(date) => updateLumpSum({ date })}
                      className="h-9 rounded-lg border border-border-strong bg-surface px-2.5 font-mono text-xs text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                    />
                  </Field>
                  <Field className="flex flex-col gap-1">
                    <FieldLabel className="text-xs font-medium text-ink-muted">
                      Tasa manual Bs./USD (opcional)
                    </FieldLabel>
                    <Input
                      inputMode="decimal"
                      placeholder={
                        resolved?.suggestedBcvRateBs
                          ? `BCV: ${resolved.suggestedBcvRateBs}`
                          : 'Vacío = tasa BCV'
                      }
                      value={lumpSum.manualRate}
                      onValueChange={(manualRate) => updateLumpSum({ manualRate })}
                      className="h-9 rounded-lg border border-border-strong bg-surface px-2.5 font-mono text-xs text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                    />
                  </Field>
                  {resolved?.rateEffectiveDate ? (
                    <p className="text-[11px] text-ink-muted sm:col-span-2">
                      Tasa aplicada correspondiente al {formatIsoDate(resolved.rateEffectiveDate)}.
                    </p>
                  ) : null}
                </CollapsiblePanel>
              </Collapsible>
            ) : (
              <span />
            )}

            <AppButton
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-ink-muted hover:text-ink"
              onClick={() => setIncomeMode('entries')}
            >
              ¿Varios pagos? Detallar por fecha
            </AppButton>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <IncomeEntriesEditor simulation={simulation} />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/70 px-3.5 py-2.5 text-xs tabular-nums">
            <span className="font-medium text-ink-muted">Total consolidado</span>
            <div className="flex flex-wrap items-baseline gap-3 font-mono">
              <strong className="text-sm text-ink">{formatBs(simulation.income.totalBs)}</strong>
              <span className="text-ink-muted">{formatUt(simulation.income.totalUt)}</span>
              {simulation.income.totalUsd !== null ? (
                <span className="text-ink-muted">{formatUsd(simulation.income.totalUsd)}</span>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
