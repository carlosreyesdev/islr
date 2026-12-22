import type { CurrencyCode, IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { NumberInput, NumberInputControl, NumberInputGroup } from '@ui-sdk/react/number-input';
import { ChevronDown, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
import { GrossOverrideEditor } from '../adjustments/AdjustmentsEditor';
import { IncomeEntriesEditor, isPlaceholderOnlyIncomeEntries } from './IncomeEntriesEditor';
import { LaborIncomeEditor } from './LaborIncomeEditor';

type IncomePeriod = 'annual' | 'monthly';
type IncomeView = IncomePeriod | 'entries' | 'labor';

const CURRENCY_OPTIONS: readonly { value: CurrencyCode; label: string }[] = [
  { value: 'USD', label: 'USD' },
  { value: 'Bs', label: 'Bs.' },
];

const VIEW_OPTIONS: readonly { value: IncomeView; label: string }[] = [
  { value: 'annual', label: 'Anual' },
  { value: 'monthly', label: 'Mensual ×12' },
  { value: 'entries', label: 'Por pagos' },
  { value: 'labor', label: 'Sueldo' },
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

function roundTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseAmountOrNull(raw: string): number | null {
  const parsed = parseDraftNumber(raw);
  return parsed.isEmpty || parsed.isInvalid ? null : parsed.value;
}

export function IncomeHero({ simulation }: { simulation: IslrSimulationOutput }) {
  const incomeMode = useCalculatorStore((state) => state.draft.incomeMode);
  const lumpSum = useCalculatorStore((state) => state.draft.lumpSumIncome);
  const incomeEntries = useCalculatorStore((state) => state.draft.incomeEntries);
  const grossOverrideEnabled = useCalculatorStore(
    (state) => state.draft.annualGrossIncomeOverride.enabled,
  );
  const setIncomeMode = useCalculatorStore((state) => state.setIncomeMode);
  const updateLumpSum = useCalculatorStore((state) => state.updateLumpSumIncome);

  const [period, setPeriod] = useState<IncomePeriod>('annual');
  const [monthlyAmount, setMonthlyAmount] = useState<number | null>(null);
  const lastWrittenAnnualRef = useRef<string>(lumpSum.amount);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (lumpSum.amount === lastWrittenAnnualRef.current) {
      return;
    }
    lastWrittenAnnualRef.current = lumpSum.amount;
    const annual = parseAmountOrNull(lumpSum.amount);
    setMonthlyAmount(annual !== null && annual > 0 ? roundTwoDecimals(annual / 12) : null);
  }, [lumpSum.amount]);

  const activeView: IncomeView =
    incomeMode === 'entries' ? 'entries' : incomeMode === 'labor' ? 'labor' : period;
  const registeredEntriesCount = isPlaceholderOnlyIncomeEntries(incomeEntries)
    ? 0
    : incomeEntries.length;

  const resolved = simulation.income.entries[0];
  const isUsd = lumpSum.currency === 'USD';
  const hasIncome = simulation.income.totalBs > 0;
  const showLumpSumUsdRateControls = incomeMode === 'lump-sum' && isUsd;
  const hasAdvancedOverride =
    (showLumpSumUsdRateControls && lumpSum.manualRate.trim().length > 0) || grossOverrideEnabled;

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

  const handleViewChange = (nextView: IncomeView) => {
    if (nextView === 'entries') {
      setIncomeMode('entries');
      return;
    }
    if (nextView === 'labor') {
      setIncomeMode('labor');
      return;
    }
    if (incomeMode === 'entries' || incomeMode === 'labor') {
      setIncomeMode('lump-sum');
    }
    if (nextView === 'monthly' && period !== 'monthly') {
      const annual = parseAmountOrNull(lumpSum.amount);
      setMonthlyAmount(annual !== null && annual > 0 ? roundTwoDecimals(annual / 12) : null);
    }
    setPeriod(nextView);
  };

  const handleAmountChange = (next: number | null) => {
    if (period === 'annual') {
      const nextAnnual = next === null ? '' : String(next);
      lastWrittenAnnualRef.current = nextAnnual;
      updateLumpSum({ amount: nextAnnual });
      return;
    }
    setMonthlyAmount(next);
    if (next === null) {
      lastWrittenAnnualRef.current = '';
      updateLumpSum({ amount: '' });
      return;
    }
    const nextAnnual = String(roundTwoDecimals(next * 12));
    lastWrittenAnnualRef.current = nextAnnual;
    updateLumpSum({ amount: nextAnnual });
  };

  const handleApplyPreset = (preset: QuickPreset) => {
    setPeriod(preset.period);
    setMonthlyAmount(preset.period === 'monthly' ? Number(preset.rawInput) : null);
    lastWrittenAnnualRef.current = preset.annualAmount;
    updateLumpSum({
      currency: preset.currency,
      amount: preset.annualAmount,
    });
  };

  const handleClearAmount = () => {
    setMonthlyAmount(null);
    lastWrittenAnnualRef.current = '';
    updateLumpSum({ amount: '' });
    amountInputRef.current?.focus();
  };

  const displayedNumericValue =
    period === 'annual' ? parseAmountOrNull(lumpSum.amount) : monthlyAmount;

  return (
    <section
      id="income-section"
      aria-labelledby="hero-income-heading"
      className="rounded-2xl border border-border bg-surface-elevated p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id="hero-income-heading"
            className="text-lg font-bold tracking-tight text-ink text-balance sm:text-xl"
          >
            {activeView === 'entries'
              ? 'Registra tus pagos por fecha'
              : activeView === 'labor'
                ? 'Ingresos del trabajo dependiente'
                : activeView === 'monthly'
                  ? '¿Cuánto ganas al mes?'
                  : '¿Cuánto ganaste en el año?'}
          </h2>
          <p className="text-xs leading-relaxed text-ink-muted text-pretty">
            {activeView === 'entries'
              ? registeredEntriesCount > 0
                ? `Sumando ${registeredEntriesCount} ${registeredEntriesCount === 1 ? 'pago' : 'pagos'} con su tasa BCV por fecha.`
                : 'Agrega cada ingreso con su fecha para aplicar la tasa BCV correspondiente.'
              : activeView === 'labor'
                ? 'Separa tu remuneración regular, las percepciones accidentales y los aguinaldos para aplicar las exclusiones del Art. 31.'
                : activeView === 'monthly'
                  ? 'Multiplicamos tu ingreso mensual por 12 meses para proyectar tu ejercicio fiscal.'
                  : 'Ingresa tu ingreso neto anual en dólares o bolívares.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Segmented
            ariaLabel="Frecuencia del ingreso"
            size="sm"
            value={activeView}
            onValueChange={handleViewChange}
            options={VIEW_OPTIONS}
          />
          {activeView !== 'entries' && activeView !== 'labor' ? (
            <Segmented
              ariaLabel="Moneda del ingreso anual"
              size="sm"
              value={lumpSum.currency}
              onValueChange={(currency) => updateLumpSum({ currency })}
              options={CURRENCY_OPTIONS}
            />
          ) : null}
        </div>
      </div>

      {incomeMode === 'lump-sum' ? (
        <div className="mt-5 flex flex-col gap-3.5">
          <Field
            invalid={errorMessages.length > 0 ? true : undefined}
            className="flex flex-col gap-1.5"
          >
            <FieldLabel className="sr-only">Monto de ingreso anual</FieldLabel>
            <NumberInput
              name="annual-income"
              locale="es-VE"
              value={displayedNumericValue}
              min={0}
              step={0.01}
              largeStep={100}
              format={{ useGrouping: true, maximumFractionDigits: 2 }}
              onValueChange={(next) => handleAmountChange(next)}
            >
              <NumberInputGroup className="flex h-15 items-center rounded-xl border border-border-strong bg-surface px-4 transition-colors focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring data-invalid:border-danger">
                <span className="mr-3 font-mono text-sm font-semibold text-ink-muted select-none">
                  {isUsd ? 'USD' : 'Bs.'}
                </span>
                <NumberInputControl
                  ref={amountInputRef}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="0,00"
                  className="w-full bg-transparent font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums outline-none placeholder:text-ink-muted sm:text-3xl"
                />
                {period === 'monthly' ? (
                  <span className="ml-2 shrink-0 font-mono text-xs font-medium text-ink-muted select-none">
                    / mes
                  </span>
                ) : null}
                {displayedNumericValue !== null ? (
                  <AppButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="ml-1.5 h-9 w-9 shrink-0 text-ink-muted hover:text-ink print:hidden"
                    aria-label="Limpiar monto de ingreso"
                    title="Limpiar monto"
                    onClick={handleClearAmount}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </AppButton>
                ) : null}
              </NumberInputGroup>
            </NumberInput>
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
                Aplicamos automáticamente la exención de base de{' '}
                {formatUt(simulation.fiscalParameters.exemptBaseUt)} (desgravamen único, Art. 58).
                Puedes optar por desgravámenes detallados con factura (Art. 57).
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
        </div>
      ) : incomeMode === 'entries' ? (
        <div className="mt-4">
          <IncomeEntriesEditor simulation={simulation} />
        </div>
      ) : (
        <div className="mt-5">
          <LaborIncomeEditor simulation={simulation} />
        </div>
      )}

      <div className="mt-4 border-t border-border pt-3 print:hidden">
        <Collapsible defaultOpen={hasAdvancedOverride}>
          <CollapsibleTrigger className="group inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1 text-xs font-medium text-ink-muted transition-colors hover:text-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring">
            <ChevronDown
              className="h-3.5 w-3.5 transition-transform duration-200 group-data-open:rotate-180"
              aria-hidden="true"
            />
            {showLumpSumUsdRateControls
              ? 'Ajustar tasa BCV o ingresos brutos (Art. 57)'
              : 'Ingresos brutos distintos (Art. 57)'}
            {hasAdvancedOverride ? (
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
            ) : null}
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="mt-3 flex flex-col gap-4">
              {showLumpSumUsdRateControls ? (
                <div className="grid gap-3 sm:grid-cols-2">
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
                      Tasa aplicada correspondiente al {formatIsoDate(resolved.rateEffectiveDate)}.
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className={showLumpSumUsdRateControls ? 'border-t border-border pt-3.5' : ''}>
                <GrossOverrideEditor simulation={simulation} />
              </div>
            </div>
          </CollapsiblePanel>
        </Collapsible>
      </div>
    </section>
  );
}
