import type {
  CurrencyCode,
  ResolvedDatedMonetary,
  ResolvedUndatedMonetary,
} from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { Field, FieldDescription, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Input, InputGroup } from '@ui-sdk/react/input';
import { NumberInput, NumberInputControl, NumberInputGroup } from '@ui-sdk/react/number-input';
import { ChevronDown } from 'lucide-react';
import {
  type DatedMoneyDraft,
  getMonetaryErrorMessage,
  getRateSourceLabel,
  type UndatedMoneyDraft,
} from '../core/engine';
import { formatBs, formatIsoDate, formatRate, formatUt, parseDraftNumber } from '../core/format';
import { HelpTip } from './help-tip';
import { Segmented } from './segmented';

const CURRENCY_OPTIONS = [
  { value: 'USD' as const, label: 'USD' },
  { value: 'Bs' as const, label: 'Bs.' },
];

interface BaseMoneyFieldProps {
  label: string;
  hint?: string;
  helpText?: string;
  placeholder?: string;
  grouping?: boolean;
}

export interface DatedMoneyFieldProps extends BaseMoneyFieldProps {
  dated: true;
  draft: DatedMoneyDraft;
  resolved: ResolvedDatedMonetary;
  onChange: (patch: Partial<DatedMoneyDraft>) => void;
}

export interface UndatedMoneyFieldProps extends BaseMoneyFieldProps {
  dated?: false;
  draft: UndatedMoneyDraft;
  resolved: ResolvedUndatedMonetary;
  onChange: (patch: Partial<UndatedMoneyDraft>) => void;
}

export type MoneyFieldProps = DatedMoneyFieldProps | UndatedMoneyFieldProps;

function slugifyFieldName(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function MoneyField(props: MoneyFieldProps) {
  const { label, hint, helpText, placeholder = '0,00', grouping = false, draft, resolved } = props;
  const isUsd = draft.currency === 'USD';
  const fieldKey = slugifyFieldName(label);

  const errorMessages: string[] = [];
  if (resolved.errorCodes.amount) {
    errorMessages.push(getMonetaryErrorMessage(resolved.errorCodes.amount));
  }
  if ('date' in resolved.errorCodes && resolved.errorCodes.date) {
    errorMessages.push(getMonetaryErrorMessage(resolved.errorCodes.date));
  }
  if (resolved.errorCodes.rate) {
    errorMessages.push(getMonetaryErrorMessage(resolved.errorCodes.rate));
  }

  const updatePatch = (patch: Partial<UndatedMoneyDraft>) => {
    props.onChange(patch);
  };

  const parsedDraftAmount = parseDraftNumber(draft.amount);
  const numericAmount =
    parsedDraftAmount.isEmpty || parsedDraftAmount.isInvalid ? null : parsedDraftAmount.value;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <span className="text-sm font-medium text-ink">{label}</span>
          {helpText ? <HelpTip label={`Ayuda sobre ${label}`} text={helpText} /> : null}
        </div>
        <Segmented
          ariaLabel={`Moneda: ${label}`}
          size="sm"
          value={draft.currency}
          onValueChange={(currency: CurrencyCode) => updatePatch({ currency })}
          options={CURRENCY_OPTIONS}
        />
      </div>

      <div
        className={`grid gap-2 ${props.dated && isUsd ? 'sm:grid-cols-[1fr_11rem]' : 'grid-cols-1'}`}
      >
        <Field
          invalid={errorMessages.length > 0 ? true : undefined}
          className="flex flex-col gap-1"
        >
          <FieldLabel className="sr-only">Monto: {label}</FieldLabel>
          {grouping ? (
            <NumberInput
              name={`amount-${fieldKey}`}
              locale="es-VE"
              value={numericAmount}
              min={0}
              step={0.01}
              largeStep={100}
              format={{ useGrouping: true, maximumFractionDigits: 2 }}
              onValueChange={(next) => updatePatch({ amount: next === null ? '' : String(next) })}
            >
              <NumberInputGroup className="flex h-11 items-center rounded-xl border border-border-strong bg-surface-elevated px-3.5 transition-colors focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring data-invalid:border-danger">
                <span className="mr-2 font-mono text-xs font-semibold text-ink-muted select-none">
                  {isUsd ? 'USD' : 'Bs.'}
                </span>
                <NumberInputControl
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={placeholder}
                  className="w-full bg-transparent font-mono text-sm text-ink tabular-nums outline-none placeholder:text-ink-muted"
                />
              </NumberInputGroup>
            </NumberInput>
          ) : (
            <InputGroup className="flex h-11 items-center rounded-xl border border-border-strong bg-surface-elevated px-3.5 transition-colors focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring data-invalid:border-danger">
              <span className="mr-2 font-mono text-xs font-semibold text-ink-muted select-none">
                {isUsd ? 'USD' : 'Bs.'}
              </span>
              <Input
                name={`amount-${fieldKey}`}
                autoComplete="off"
                spellCheck={false}
                inputMode="decimal"
                placeholder={placeholder}
                value={draft.amount}
                onValueChange={(amount) => updatePatch({ amount })}
                className="w-full bg-transparent font-mono text-sm text-ink tabular-nums outline-none placeholder:text-ink-muted"
              />
            </InputGroup>
          )}
          {hint && errorMessages.length === 0 ? (
            <FieldDescription className="text-xs leading-relaxed text-ink-muted text-pretty">
              {hint}
            </FieldDescription>
          ) : null}
          {errorMessages.length > 0 ? (
            <FieldError match className="text-xs font-medium text-danger">
              {errorMessages.join(' ')}
            </FieldError>
          ) : null}
        </Field>

        {props.dated && isUsd ? (
          <Field
            invalid={'date' in resolved.errorCodes && resolved.errorCodes.date ? true : undefined}
            className="flex flex-col gap-1"
          >
            <FieldLabel className="sr-only">Fecha: {label}</FieldLabel>
            <Input
              name={`date-${fieldKey}`}
              autoComplete="off"
              type="date"
              value={props.draft.date}
              onValueChange={(date) => props.onChange({ date })}
              className="h-11 w-full rounded-xl border border-border-strong bg-surface-elevated px-3 font-mono text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
            />
          </Field>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-muted tabular-nums">
        <span>
          Equivale a{' '}
          <strong className="font-mono font-medium text-ink">{formatBs(resolved.amountBs)}</strong>{' '}
          ({formatUt(resolved.amountUt)})
        </span>
        {isUsd ? (
          <span className="inline-flex items-center gap-1.5 font-mono">
            <span>{getRateSourceLabel(resolved.rateSource)}</span>
            {resolved.effectiveRateBs !== null ? (
              <span>· {formatRate(resolved.effectiveRateBs)}</span>
            ) : null}
            {'rateEffectiveDate' in resolved && resolved.rateEffectiveDate ? (
              <span>({formatIsoDate(resolved.rateEffectiveDate)})</span>
            ) : null}
          </span>
        ) : null}
      </div>

      {isUsd ? (
        <Collapsible defaultOpen={draft.manualRate.trim().length > 0}>
          <CollapsibleTrigger className="group inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1 text-xs font-medium text-ink-muted transition-colors hover:text-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring">
            <ChevronDown
              className="h-3.5 w-3.5 transition-transform duration-200 group-data-open:rotate-180"
              aria-hidden="true"
            />
            {draft.manualRate.trim().length > 0
              ? 'Tasa manual personalizada activa'
              : 'Usar tasa manual para este monto'}
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="pt-2">
              <Field
                invalid={resolved.errorCodes.rate === 'invalid-rate' ? true : undefined}
                className="flex flex-col gap-1"
              >
                <FieldLabel className="text-xs font-medium text-ink-muted">
                  Tasa manual: {label} (Bs./USD opcional)
                </FieldLabel>
                <Input
                  name={`rate-${fieldKey}`}
                  autoComplete="off"
                  spellCheck={false}
                  inputMode="decimal"
                  placeholder="Ej. 372,45 (vacío = tasa BCV)…"
                  value={draft.manualRate}
                  onValueChange={(manualRate) => updatePatch({ manualRate })}
                  className="h-9 max-w-xs rounded-xl border border-border-strong bg-surface-elevated px-3 font-mono text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                />
              </Field>
            </div>
          </CollapsiblePanel>
        </Collapsible>
      ) : null}
    </div>
  );
}
