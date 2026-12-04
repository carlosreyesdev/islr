import type { CurrencyCode, IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Input, InputGroup } from '@ui-sdk/react/input';
import { ChevronDown, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getMonetaryErrorMessage, getRateSourceLabel } from '../../core/engine';
import {
  formatBs,
  formatIsoDate,
  formatRate,
  formatUsd,
  formatUt,
  parseDraftNumber,
} from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { AppButton } from '../../ui/button';
import { Segmented } from '../../ui/segmented';
import { IncomeEntriesEditor } from './IncomeEntriesEditor';

type IncomePeriod = 'annual' | 'monthly';

const CURRENCY_OPTIONS: readonly { value: CurrencyCode; label: string }[] = [
  { value: 'USD', label: 'USD' },
  { value: 'Bs', label: 'Bs.' },
];

const PERIOD_OPTIONS: readonly { value: IncomePeriod; label: string }[] = [
  { value: 'annual', label: 'Anual' },
  { value: 'monthly', label: 'Mensual ×12' },
];

interface QuickPreset {
  id: string;
  label: string;
  currency: CurrencyCode;
  period: IncomePeriod;
  rawInput: string;
  annualAmount: string;
}

const QUICK_PRESETS: readonly QuickPreset[] = [
  {
    id: 'usd-300-month',
    label: '$300/mes',
    currency: 'USD',
    period: 'monthly',
    rawInput: '300',
    annualAmount: '3600',
  },
  {
    id: 'usd-800-month',
    label: '$800/mes',
    currency: 'USD',
    period: 'monthly',
    rawInput: '800',
    annualAmount: '9600',
  },
  {
    id: 'usd-2000-month',
    label: '$2.000/mes',
    currency: 'USD',
    period: 'monthly',
    rawInput: '2000',
    annualAmount: '24000',
  },
  {
    id: 'bs-500k-year',
    label: 'Bs. 500.000/año',
    currency: 'Bs',
    period: 'annual',
    rawInput: '500000',
    annualAmount: '500000',
  },
];

function formatCleanNumeric(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace('.', ',');
}

export function IncomeHero({ simulation }: { simulation: IslrSimulationOutput }) {
  const incomeMode = useCalculatorStore((state) => state.draft.incomeMode);
  const lumpSum = useCalculatorStore((state) => state.draft.lumpSumIncome);
  const setIncomeMode = useCalculatorStore((state) => state.setIncomeMode);
  const updateLumpSum = useCalculatorStore((state) => state.updateLumpSumIncome);

  const [period, setPeriod] = useState<IncomePeriod>('annual');
  const [monthlyDraft, setMonthlyDraft] = useState('');

  useEffect(() => {
    if (lumpSum.amount.trim().length === 0) {
      setMonthlyDraft('');
    }
  }, [lumpSum.amount]);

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

  const handlePeriodChange = (nextPeriod: IncomePeriod) => {
    if (nextPeriod === period) {
      return;
    }
    if (nextPeriod === 'monthly') {
      const parsedAnnual = parseDraftNumber(lumpSum.amount);
      setMonthlyDraft(
        !parsedAnnual.isEmpty && !parsedAnnual.isInvalid && parsedAnnual.value > 0
          ? formatCleanNumeric(parsedAnnual.value / 12)
          : '',
      );
    }
    setPeriod(nextPeriod);
  };

  const handleAmountChange = (raw: string) => {
    if (period === 'annual') {
      updateLumpSum({ amount: raw });
      return;
    }
    setMonthlyDraft(raw);
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      updateLumpSum({ amount: '' });
      return;
    }
    const parsed = parseDraftNumber(trimmed);
    if (parsed.isInvalid) {
      updateLumpSum({ amount: raw });
      return;
    }
    updateLumpSum({ amount: formatCleanNumeric(parsed.value * 12) });
  };

  const handleApplyPreset = (preset: QuickPreset) => {
    setPeriod(preset.period);
    setMonthlyDraft(preset.period === 'monthly' ? preset.rawInput : '');
    updateLumpSum({
      currency: preset.currency,
      amount: preset.annualAmount,
    });
  };

  const displayedInputValue = period === 'annual' ? lumpSum.amount : monthlyDraft;

  return (
    <section
      id="income-section"
      aria-labelledby="hero-income-heading"
      className="rounded-2xl border border-border bg-surface-elevated p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id="hero-income-heading"
            className="text-lg font-bold tracking-tight text-ink text-balance sm:text-xl"
          >
            {period === 'monthly' && incomeMode === 'lump-sum'
              ? '¿Cuánto ganas al mes?'
              : '¿Cuánto ganaste en el año?'}
          </h2>
          <p className="text-xs leading-relaxed text-ink-muted">
            {incomeMode === 'entries'
              ? `Sumando ${simulation.income.entries.length} percepciones con su tasa BCV por fecha.`
              : period === 'monthly'
                ? 'Multiplicamos tu ingreso mensual por 12 meses para proyectar tu ejercicio fiscal.'
                : 'Ingresa tu ingreso neto anual en dólares o bolívares.'}
          </p>
        </div>

        {incomeMode === 'lump-sum' ? (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Segmented
              ariaLabel="Frecuencia del ingreso"
              size="sm"
              value={period}
              onValueChange={handlePeriodChange}
              options={PERIOD_OPTIONS}
            />
            <Segmented
              ariaLabel="Moneda del ingreso anual"
              size="sm"
              value={lumpSum.currency}
              onValueChange={(currency) => updateLumpSum({ currency })}
              options={CURRENCY_OPTIONS}
            />
          </div>
        ) : (
          <AppButton
            variant="ghost"
            size="sm"
            className="print:hidden"
            onClick={() => setIncomeMode('lump-sum')}
          >
            Volver a monto único
          </AppButton>
        )}
      </div>

      {incomeMode === 'lump-sum' ? (
        <div className="mt-5 flex flex-col gap-3.5">
          <Field
            invalid={errorMessages.length > 0 ? true : undefined}
            className="flex flex-col gap-1.5"
          >
            <FieldLabel className="sr-only">Monto de ingreso anual</FieldLabel>
            <InputGroup className="flex h-15 items-center rounded-xl border border-border-strong bg-surface px-4 transition-colors focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring data-invalid:border-danger">
              <span className="mr-3 font-mono text-sm font-semibold text-ink-muted select-none">
                {isUsd ? 'USD' : 'Bs.'}
              </span>
              <Input
                name="annual-income"
                autoComplete="off"
                spellCheck={false}
                inputMode="decimal"
                placeholder="0,00"
                value={displayedInputValue}
                onValueChange={handleAmountChange}
                className="w-full bg-transparent font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums outline-none placeholder:text-ink-muted/50 sm:text-3xl"
              />
              {period === 'monthly' ? (
                <span className="ml-2 shrink-0 font-mono text-xs font-medium text-ink-muted select-none">
                  / mes
                </span>
              ) : null}
            </InputGroup>
            {errorMessages.length > 0 ? (
              <FieldError match className="text-xs font-medium text-danger">
                {errorMessages.join(' ')}
              </FieldError>
            ) : null}
          </Field>

          {hasIncome && resolved ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-muted tabular-nums">
              <span>
                {period === 'monthly' ? (
                  <>
                    Anualizado:{' '}
                    <strong className="font-mono font-semibold text-ink">
                      {isUsd
                        ? formatUsd(parseDraftNumber(lumpSum.amount).value)
                        : formatBs(simulation.income.totalBs)}
                    </strong>
                    {' · '}
                  </>
                ) : (
                  'Equivale a '
                )}
                <strong className="font-mono font-semibold text-ink">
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
            <div className="flex flex-col gap-2.5 print:hidden">
              <p className="text-xs leading-relaxed text-ink-muted">
                Aplicamos automáticamente el desgravamen único (
                {formatUt(simulation.fiscalParameters.singleDeductionUt)}) y tu rebaja personal (
                {formatUt(simulation.fiscalParameters.personalRebateUt)}).
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted">
                  <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Probar con:
                </span>
                {QUICK_PRESETS.map((preset) => (
                  <AppButton
                    key={preset.id}
                    variant="chip"
                    size="sm"
                    className="h-8 rounded-lg px-2.5 font-mono text-xs"
                    onClick={() => handleApplyPreset(preset)}
                  >
                    {preset.label}
                  </AppButton>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 print:hidden">
            {isUsd ? (
              <Collapsible defaultOpen={lumpSum.manualRate.trim().length > 0}>
                <CollapsibleTrigger className="group inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1 text-xs font-medium text-ink-muted transition-colors hover:text-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring">
                  <ChevronDown
                    className="h-3.5 w-3.5 transition-transform duration-200 group-data-open:rotate-180"
                    aria-hidden="true"
                  />
                  {lumpSum.manualRate.trim().length > 0
                    ? 'Tasa manual personalizada'
                    : 'Ajustar fecha o tasa BCV'}
                </CollapsibleTrigger>
                <CollapsiblePanel>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field className="flex flex-col gap-1">
                      <FieldLabel className="text-xs font-medium text-ink-muted">
                        Fecha de referencia BCV
                      </FieldLabel>
                      <Input
                        name="income-bcv-date"
                        autoComplete="off"
                        type="date"
                        value={lumpSum.date}
                        onValueChange={(date) => updateLumpSum({ date })}
                        className="h-10 rounded-xl border border-border-strong bg-surface px-3 font-mono text-xs text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                      />
                    </Field>
                    <Field className="flex flex-col gap-1">
                      <FieldLabel className="text-xs font-medium text-ink-muted">
                        Tasa manual Bs./USD (opcional)
                      </FieldLabel>
                      <Input
                        name="income-manual-rate"
                        autoComplete="off"
                        spellCheck={false}
                        inputMode="decimal"
                        placeholder={
                          resolved?.suggestedBcvRateBs
                            ? `BCV: ${resolved.suggestedBcvRateBs}`
                            : 'Vacío = tasa BCV…'
                        }
                        value={lumpSum.manualRate}
                        onValueChange={(manualRate) => updateLumpSum({ manualRate })}
                        className="h-10 rounded-xl border border-border-strong bg-surface px-3 font-mono text-xs text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                      />
                    </Field>
                    {resolved?.rateEffectiveDate ? (
                      <p className="text-xs text-ink-muted sm:col-span-2">
                        Tasa aplicada correspondiente al {formatIsoDate(resolved.rateEffectiveDate)}
                        .
                      </p>
                    ) : null}
                  </div>
                </CollapsiblePanel>
              </Collapsible>
            ) : (
              <span />
            )}

            <AppButton
              variant="ghost"
              size="sm"
              className="h-8 px-2.5 text-xs text-ink-muted hover:text-ink"
              onClick={() => setIncomeMode('entries')}
            >
              ¿Varios pagos? Detallar por fecha
            </AppButton>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <IncomeEntriesEditor simulation={simulation} />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle px-4 py-3 text-xs tabular-nums">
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
