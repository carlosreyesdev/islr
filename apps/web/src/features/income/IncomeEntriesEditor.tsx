import {
  type CurrencyCode,
  getCaracasTodayIsoDate,
  type IslrSimulationOutput,
} from '@carlosreyesdev/islr-engine';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { NumberInput, NumberInputControl, NumberInputGroup } from '@ui-sdk/react/number-input';
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover';
import { ArrowLeftRight, Check, Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  getMonetaryErrorMessage,
  getRateSourceLabel,
  type IncomeEntryDraft,
} from '../../core/engine';
import {
  formatBs,
  formatIsoDate,
  formatUsd,
  formatUt,
  parseDraftNumber,
  parseOptionalPositiveRate,
} from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { AppButton } from '../../ui/button';
import { HelpTip } from '../../ui/help-tip';
import { Segmented } from '../../ui/segmented';
import { appToast } from '../../ui/toast';

const CURRENCY_OPTIONS: readonly { value: CurrencyCode; label: string }[] = [
  { value: 'USD', label: 'USD' },
  { value: 'Bs', label: 'Bs.' },
];

const compactRateFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

export function isPlaceholderOnlyIncomeEntries(entries: readonly IncomeEntryDraft[]): boolean {
  if (entries.length !== 1) {
    return false;
  }
  const only = entries[0];
  return (
    only !== undefined && only.amount.trim().length === 0 && only.manualRate.trim().length === 0
  );
}

function advanceIsoDateByOneMonth(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return isoDate;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month >= 12) {
    return isoDate;
  }
  const nextMonth = month + 1;
  const maxDayInNextMonth = new Date(Date.UTC(year, nextMonth, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDayInNextMonth);
  return `${year}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function IncomeEntriesEditor({ simulation }: { simulation: IslrSimulationOutput }) {
  const incomeEntries = useCalculatorStore((state) => state.draft.incomeEntries);
  const addIncomeEntry = useCalculatorStore((state) => state.addIncomeEntry);
  const updateIncomeEntry = useCalculatorStore((state) => state.updateIncomeEntry);
  const removeIncomeEntry = useCalculatorStore((state) => state.removeIncomeEntry);
  const restoreIncomeEntry = useCalculatorStore((state) => state.restoreIncomeEntry);

  const isPlaceholderOnly = isPlaceholderOnlyIncomeEntries(incomeEntries);
  const visibleEntries = isPlaceholderOnly ? [] : incomeEntries;
  const lastEntry = incomeEntries[incomeEntries.length - 1];

  const [editingId, setEditingId] = useState<string | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>(lastEntry?.currency ?? 'USD');
  const [date, setDate] = useState<string>(lastEntry?.date || getCaracasTodayIsoDate());
  const [description, setDescription] = useState('');
  const [manualRate, setManualRate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [ratePopoverOpen, setRatePopoverOpen] = useState(false);

  const amountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId !== null && !incomeEntries.some((entry) => entry.id === editingId)) {
      setEditingId(null);
      setAmount(null);
      setDescription('');
      setManualRate('');
      setFormError(null);
    }
  }, [editingId, incomeEntries]);

  const isUsd = currency === 'USD';
  const hasCustomRate = isUsd && manualRate.trim().length > 0;

  const resetFormFields = (keepCurrencyAndDate = true) => {
    setEditingId(null);
    setAmount(null);
    setDescription('');
    setManualRate('');
    setFormError(null);
    setRatePopoverOpen(false);
    if (!keepCurrencyAndDate) {
      setCurrency(lastEntry?.currency ?? 'USD');
      setDate(lastEntry?.date || getCaracasTodayIsoDate());
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (amount === null || !Number.isFinite(amount) || amount <= 0) {
      setFormError('Ingresa un monto mayor a 0.');
      amountInputRef.current?.focus();
      return;
    }

    if (isUsd && !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      setFormError('Ingresa una fecha válida para consultar la tasa BCV.');
      return;
    }

    if (isUsd) {
      const parsedRate = parseOptionalPositiveRate(manualRate);
      if (parsedRate.isInvalid) {
        setFormError('La tasa manual debe ser un número mayor a 0.');
        return;
      }
    }

    const payload: Omit<IncomeEntryDraft, 'id'> = {
      amount: String(amount),
      currency,
      date: date.trim() || getCaracasTodayIsoDate(),
      description: description.trim(),
      manualRate: isUsd ? manualRate.trim() : '',
    };

    if (editingId !== null) {
      updateIncomeEntry(editingId, payload);
      resetFormFields(true);
    } else if (isPlaceholderOnly && incomeEntries[0]) {
      updateIncomeEntry(incomeEntries[0].id, payload);
      resetFormFields(true);
    } else {
      addIncomeEntry(payload);
      resetFormFields(true);
    }

    amountInputRef.current?.focus();
  };

  const handleStartEdit = (entry: IncomeEntryDraft) => {
    const parsedEntryAmount = parseDraftNumber(entry.amount);
    setEditingId(entry.id);
    setAmount(
      parsedEntryAmount.isEmpty || parsedEntryAmount.isInvalid ? null : parsedEntryAmount.value,
    );
    setCurrency(entry.currency);
    setDate(entry.date || getCaracasTodayIsoDate());
    setDescription(entry.description);
    setManualRate(entry.manualRate);
    setFormError(null);
    setRatePopoverOpen(false);
    amountInputRef.current?.focus();
  };

  const handleDuplicate = (entry: IncomeEntryDraft) => {
    const nextDate = entry.currency === 'USD' ? advanceIsoDateByOneMonth(entry.date) : entry.date;
    addIncomeEntry({
      amount: entry.amount,
      currency: entry.currency,
      date: nextDate,
      description: entry.description,
      manualRate: entry.manualRate,
    });
  };

  const handleRemove = (entry: IncomeEntryDraft, index: number, displayLabel: string) => {
    if (editingId === entry.id) {
      resetFormFields(true);
    }
    const snapshot: IncomeEntryDraft = { ...entry };
    removeIncomeEntry(entry.id);
    appToast('Pago eliminado', {
      description: displayLabel,
      action: {
        label: 'Deshacer',
        onAction: () => {
          restoreIncomeEntry(snapshot, index);
        },
      },
    });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <form
        onSubmit={handleSubmit}
        noValidate
        className={`flex flex-col gap-2.5 rounded-xl p-3.5 transition-colors print:hidden ${
          editingId !== null ? 'bg-accent-soft/60 ring-1 ring-accent/40' : 'bg-surface-subtle'
        }`}
      >
        {editingId !== null ? (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-accent">Editando pago seleccionado</span>
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-ink-muted hover:text-ink"
              onClick={() => resetFormFields(true)}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancelar
            </AppButton>
          </div>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Field invalid={formError !== null ? true : undefined} className="min-w-0 flex-1">
              <FieldLabel className="sr-only">Monto del pago</FieldLabel>
              <NumberInput
                name="entry-amount"
                locale="es-VE"
                value={amount}
                min={0}
                step={0.01}
                largeStep={100}
                format={{ useGrouping: true, maximumFractionDigits: 2 }}
                onValueChange={(next) => {
                  setAmount(next);
                  if (formError) {
                    setFormError(null);
                  }
                }}
              >
                <NumberInputGroup className="flex h-11 items-center rounded-xl border border-border-strong bg-surface px-3 transition-colors focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring data-invalid:border-danger">
                  <span className="mr-2 font-mono text-xs font-semibold text-ink-muted select-none">
                    {isUsd ? 'USD' : 'Bs.'}
                  </span>
                  <NumberInputControl
                    ref={amountInputRef}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="0,00"
                    className="w-full bg-transparent font-mono text-base font-semibold text-ink tabular-nums outline-none placeholder:text-ink-muted"
                  />
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <Segmented
              ariaLabel="Moneda del pago"
              size="sm"
              value={currency}
              onValueChange={(nextCurrency) => {
                setCurrency(nextCurrency);
                if (formError) {
                  setFormError(null);
                }
              }}
              options={CURRENCY_OPTIONS}
            />
          </div>

          {isUsd ? (
            <Field className="w-full sm:w-40 sm:shrink-0">
              <FieldLabel className="sr-only">Fecha del pago</FieldLabel>
              <Input
                name="entry-date"
                autoComplete="off"
                type="date"
                value={date}
                onValueChange={(nextDate) => {
                  setDate(nextDate);
                  if (formError) {
                    setFormError(null);
                  }
                }}
                className="h-11 w-full rounded-xl border border-border-strong bg-surface px-3 font-mono text-xs text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
              />
            </Field>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Field className="min-w-0 flex-1">
            <FieldLabel className="sr-only">Concepto del pago</FieldLabel>
            <Input
              name="entry-description"
              autoComplete="off"
              placeholder="Concepto opcional (ej. Salario enero…)"
              value={description}
              onValueChange={setDescription}
              className="h-10 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm text-ink outline-none placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
            />
          </Field>

          <div className="flex items-center justify-end gap-2">
            {isUsd ? (
              <Popover open={ratePopoverOpen} onOpenChange={setRatePopoverOpen}>
                <PopoverTrigger
                  aria-label="Tasa manual para este pago"
                  title="Tasa manual para este pago"
                  className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring ${
                    hasCustomRate
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border-strong bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-mono leading-none tabular-nums [text-box:trim-both_cap_alphabetic]">
                    {hasCustomRate ? `Tasa: ${manualRate.trim()}` : 'Tasa BCV'}
                  </span>
                </PopoverTrigger>
                <PopoverContent
                  sideOffset={6}
                  className="z-50 w-72 rounded-xl border border-border-strong bg-surface-elevated p-3.5 text-ink shadow-md"
                >
                  <div className="flex flex-col gap-2.5">
                    <Field className="flex flex-col gap-1">
                      <FieldLabel className="text-xs font-medium text-ink">
                        Tasa manual Bs./USD (opcional)
                      </FieldLabel>
                      <Input
                        name="entry-manual-rate"
                        autoComplete="off"
                        spellCheck={false}
                        inputMode="decimal"
                        placeholder="Vacío = tasa BCV oficial"
                        value={manualRate}
                        onValueChange={(nextRate) => {
                          setManualRate(nextRate);
                          if (formError) {
                            setFormError(null);
                          }
                        }}
                        className="h-9 rounded-xl border border-border-strong bg-surface px-3 font-mono text-xs text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                      />
                    </Field>
                    <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                      <span>Si está vacío se aplica la tasa BCV de la fecha.</span>
                      {hasCustomRate ? (
                        <AppButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 shrink-0 px-2 text-xs"
                          onClick={() => {
                            setManualRate('');
                            setRatePopoverOpen(false);
                          }}
                        >
                          Usar BCV
                        </AppButton>
                      ) : null}
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            ) : null}

            <AppButton type="submit" variant="primary" size="md" className="shrink-0">
              {editingId !== null ? (
                <>
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="leading-none [text-box:trim-both_cap_alphabetic]">Guardar</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="leading-none [text-box:trim-both_cap_alphabetic]">Agregar</span>
                </>
              )}
            </AppButton>
          </div>
        </div>

        {formError ? (
          <p role="alert" className="text-xs font-medium text-danger">
            {formError}
          </p>
        ) : null}
      </form>

      {visibleEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-xs leading-relaxed text-ink-muted">
          Aún no hay pagos cargados. Ingresa el primer monto arriba y presiona{' '}
          <strong className="font-semibold text-ink">Enter</strong> o{' '}
          <strong className="font-semibold text-ink">Agregar</strong>.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1 text-xs text-ink-muted">
            <span className="font-medium tabular-nums">
              {visibleEntries.length}{' '}
              {visibleEntries.length === 1 ? 'pago registrado' : 'pagos registrados'}
            </span>
            <span className="print:hidden">Usa duplicar para repetir mes</span>
          </div>

          <ul
            aria-label="Lista de ingresos registrados"
            className="max-h-72 divide-y divide-border overflow-y-auto overscroll-contain border-y border-border"
          >
            {visibleEntries.map((entry, index) => {
              const resolved = simulation.income.entries.find((item) => item.id === entry.id);
              const displayLabel = entry.description.trim() || `Ingreso #${index + 1}`;
              const isEditing = editingId === entry.id;

              const entryErrors: string[] = [];
              if (resolved) {
                if (resolved.errorCodes.amount) {
                  entryErrors.push(getMonetaryErrorMessage(resolved.errorCodes.amount));
                }
                if (resolved.errorCodes.date) {
                  entryErrors.push(getMonetaryErrorMessage(resolved.errorCodes.date));
                }
                if (resolved.errorCodes.rate) {
                  entryErrors.push(getMonetaryErrorMessage(resolved.errorCodes.rate));
                }
              }
              const hasErrors = entryErrors.length > 0;
              const parsedAmount = parseDraftNumber(entry.amount);

              const rateChip =
                entry.currency === 'USD' && resolved
                  ? resolved.effectiveRateBs !== null
                    ? `${resolved.rateSource === 'manual' ? 'Manual' : 'BCV'} Bs.\u00A0${compactRateFormatter.format(resolved.effectiveRateBs)}`
                    : getRateSourceLabel(resolved.rateSource)
                  : null;

              const metaLine = hasErrors ? (
                <p className="text-xs font-medium text-danger">{entryErrors.join(' ')}</p>
              ) : (
                <p className="text-xs text-ink-muted tabular-nums">
                  {entry.currency === 'USD' ? (
                    <>
                      {formatIsoDate(entry.date)}
                      {rateChip ? ` · ${rateChip}` : ''}
                    </>
                  ) : (
                    'Bolívares'
                  )}
                </p>
              );

              const amountBlock = (
                <div className="shrink-0 text-right font-mono tabular-nums">
                  {entry.currency === 'USD' ? (
                    <>
                      <span className="block text-sm font-semibold text-ink">
                        {parsedAmount.isInvalid ? '—' : formatUsd(parsedAmount.value)}
                      </span>
                      <span className="block text-xs text-ink-muted">
                        {resolved ? formatBs(resolved.amountBs) : '—'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="block text-sm font-semibold text-ink">
                        {resolved ? formatBs(resolved.amountBs) : '—'}
                      </span>
                      <span className="block text-xs text-ink-muted">
                        {resolved ? formatUt(resolved.amountUt) : '—'}
                      </span>
                    </>
                  )}
                </div>
              );

              const actionsBlock = (
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-1 print:hidden">
                  <AppButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-ink-muted hover:text-ink"
                    aria-label={`Duplicar ${displayLabel}`}
                    title="Duplicar pago (mes siguiente)"
                    onClick={() => handleDuplicate(entry)}
                  >
                    <Copy className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={`h-9 w-9 ${isEditing ? 'text-accent' : 'text-ink-muted hover:text-ink'}`}
                    aria-label={`Editar ${displayLabel}`}
                    title="Editar pago"
                    onClick={() => handleStartEdit(entry)}
                  >
                    <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-ink-muted hover:text-danger"
                    aria-label={`Eliminar ${displayLabel}`}
                    title="Eliminar pago"
                    onClick={() => handleRemove(entry, index, displayLabel)}
                  >
                    <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                  </AppButton>
                </div>
              );

              return (
                <li
                  key={entry.id}
                  className={`flex flex-col gap-2 px-1 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-2 ${
                    isEditing
                      ? 'bg-accent-soft/65'
                      : hasErrors
                        ? 'bg-danger-soft/40'
                        : 'hover:bg-surface-subtle'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 sm:min-w-0 sm:flex-1 sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-words text-sm font-medium text-ink sm:truncate">
                          {displayLabel}
                        </span>
                        {isEditing ? (
                          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink">
                            Editando
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 hidden sm:block">{metaLine}</div>
                    </div>

                    <div className="sm:hidden">{amountBlock}</div>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:shrink-0 sm:gap-2.5">
                    <div className="min-w-0 flex-1 sm:hidden">{metaLine}</div>
                    <div className="hidden sm:block">{amountBlock}</div>
                    {actionsBlock}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {visibleEntries.length > 0 ? (
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1 pt-1 text-xs tabular-nums">
          <div className="inline-flex items-center gap-1">
            <span className="font-medium text-ink-muted">Total consolidado</span>
            {simulation.income.totalUsd !== null ? (
              <HelpTip
                label="Ayuda sobre total consolidado en USD"
                text="Cada pago en USD se convierte a bolívares usando la tasa BCV de su fecha. La referencia en USD al final se expresa a la tasa BCV vigente de hoy."
              />
            ) : null}
          </div>
          <div className="flex flex-wrap items-baseline justify-end gap-x-3 gap-y-1 font-mono">
            <strong className="text-sm text-ink">{formatBs(simulation.income.totalBs)}</strong>
            <span className="text-ink-muted">{formatUt(simulation.income.totalUt)}</span>
            {simulation.income.totalUsd !== null ? (
              <span className="text-ink-muted">
                Ref. hoy: {formatUsd(simulation.income.totalUsd)}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
