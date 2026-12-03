import type {
  CurrencyCode,
  ResolvedDatedMonetary,
  ResolvedUndatedMonetary,
} from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { Field, FieldDescription, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Input, InputGroup } from '@ui-sdk/react/input';
import { ChevronDown } from 'lucide-react';
import {
  type DatedMoneyDraft,
  getMonetaryErrorMessage,
  getRateSourceLabel,
  type UndatedMoneyDraft,
} from '../core/engine';
import { formatBs, formatIsoDate, formatRate, formatUt } from '../core/format';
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

export function MoneyField(props: MoneyFieldProps) {
  const { label, hint, helpText, placeholder = '0,00', draft, resolved } = props;
  const isUsd = draft.currency === 'USD';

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

  const handleCurrencyChange = (currency: CurrencyCode) => {
    if (props.dated) {
      props.onChange({ currency });
    } else {
      props.onChange({ currency });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-medium text-ink">{label}</span>
          {helpText ? <HelpTip label={`Ayuda sobre ${label}`} text={helpText} /> : null}
        </div>
        <Segmented
          ariaLabel={`Moneda: ${label}`}
          size="sm"
          value={draft.currency}
          onValueChange={handleCurrencyChange}
          options={CURRENCY_OPTIONS}
        />
      </div>

      <div
        className={`grid gap-2 ${props.dated && isUsd ? 'sm:grid-cols-[1fr_10.5rem]' : 'grid-cols-1'}`}
      >
        <Field
          invalid={errorMessages.length > 0 ? true : undefined}
          className="flex flex-col gap-1"
        >
          <FieldLabel className="sr-only">Monto: {label}</FieldLabel>
          <InputGroup className="flex h-10 items-center rounded-lg border border-border-strong bg-surface-elevated px-3 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring data-invalid:border-danger">
            <span className="mr-2 font-mono text-xs font-semibold text-ink-muted select-none">
              {isUsd ? 'USD' : 'Bs.'}
            </span>
            <Input
              inputMode="decimal"
              placeholder={placeholder}
              value={draft.amount}
              onValueChange={(value) => {
                if (props.dated) {
                  props.onChange({ amount: value });
                } else {
                  props.onChange({ amount: value });
                }
              }}
              className="w-full bg-transparent font-mono text-sm text-ink tabular-nums outline-none placeholder:text-ink-muted/60"
            />
          </InputGroup>
          {hint && errorMessages.length === 0 ? (
            <FieldDescription className="text-xs text-ink-muted">{hint}</FieldDescription>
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
              type="date"
              value={props.draft.date}
              onValueChange={(value) => props.onChange({ date: value })}
              className="h-10 w-full rounded-lg border border-border-strong bg-surface-elevated px-2.5 font-mono text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
            />
          </Field>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-muted tabular-nums">
        <span>
          Equivale a <strong className="font-medium text-ink">{formatBs(resolved.amountBs)}</strong>{' '}
          ({formatUt(resolved.amountUt)})
        </span>
        {isUsd ? (
          <span className="inline-flex items-center gap-1.5 font-mono">
            <span>{getRateSourceLabel(resolved.rateSource)}</span>
            {resolved.effectiveRateBs !== null ? (
              <span>· {formatRate(resolved.effectiveRateBs)}</span>
            ) : null}
            {'rateEffectiveDate' in resolved && resolved.rateEffectiveDate ? (
              <span className="text-[11px]">({formatIsoDate(resolved.rateEffectiveDate)})</span>
            ) : null}
          </span>
        ) : null}
      </div>

      {isUsd ? (
        <Collapsible defaultOpen={draft.manualRate.trim().length > 0}>
          <CollapsibleTrigger className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring rounded">
            <ChevronDown
              className="h-3.5 w-3.5 transition-transform data-open:rotate-180"
              aria-hidden="true"
            />
            {draft.manualRate.trim().length > 0
              ? 'Tasa manual personalizada activa'
              : 'Usar tasa manual para este monto'}
          </CollapsibleTrigger>
          <CollapsiblePanel className="pt-2">
            <Field
              invalid={resolved.errorCodes.rate === 'invalid-rate' ? true : undefined}
              className="flex flex-col gap-1"
            >
              <FieldLabel className="text-xs font-medium text-ink-muted">
                Tasa manual: {label} (Bs./USD opcional)
              </FieldLabel>
              <Input
                inputMode="decimal"
                placeholder="Ej. 372,45 (vacío = tasa BCV)"
                value={draft.manualRate}
                onValueChange={(value) => {
                  if (props.dated) {
                    props.onChange({ manualRate: value });
                  } else {
                    props.onChange({ manualRate: value });
                  }
                }}
                className="h-8 max-w-xs rounded-lg border border-border-strong bg-surface-elevated px-2.5 font-mono text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
              />
            </Field>
          </CollapsiblePanel>
        </Collapsible>
      ) : null}
    </div>
  );
}
