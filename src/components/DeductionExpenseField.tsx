import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/input';
import '@carlosreyesdev/ui/progress';
import '@carlosreyesdev/ui/segmented-control';
import '@carlosreyesdev/ui/text';
import { formatDateEsVe } from '../domain/bcv-rates';
import type { CurrencyCode } from '../domain/income';
import type {
  DatedMonetaryDraft,
  ItemizedDeductionFieldKey,
  ResolvedDeductionField,
} from '../domain/itemized-deductions';
import { formatBs, formatDraftNumber, formatRate, formatUsd, formatUt } from '../domain/numeric';
import type { DatedMonetaryPatch } from '../hooks/useDeductions';
import styles from './DeductionExpenseField.module.css';
import {
  CURRENCY_SEGMENT_OPTIONS,
  getRateSourceNote,
  RateSourceBadge,
  readCrEventValue,
} from './IncomeEntryRow';

export interface DeductionCapFeedback {
  capUt: number;
  capBs: number;
  enteredUt: number;
  enteredBs: number;
  allowedUt: number;
  allowedBs: number;
  excessUt: number;
  excessBs: number;
  isCapped: boolean;
}

export interface DeductionExpenseFieldProps {
  name: ItemizedDeductionFieldKey;
  label: string;
  hint?: string;
  placeholder?: string;
  draft: DatedMonetaryDraft;
  resolved: ResolvedDeductionField;
  capInfo?: DeductionCapFeedback;
  onUpdate: (patch: DatedMonetaryPatch) => void;
  onRevertRate: () => void;
}

export function DeductionExpenseField({
  name,
  label,
  hint,
  placeholder = '0,00',
  draft,
  resolved,
  capInfo,
  onUpdate,
  onRevertRate,
}: DeductionExpenseFieldProps) {
  const dateInputId = `deduction-date-${name}`;
  const dateErrorId = `deduction-date-error-${name}`;

  const handleCurrencyChange = (event: CustomEvent<{ value: string }>) => {
    const nextCurrency = readCrEventValue(event);
    if (nextCurrency === 'Bs' || nextCurrency === 'USD') {
      onUpdate({ currency: nextCurrency as CurrencyCode });
    }
  };

  const rateInputValue = draft.isManualRate
    ? draft.rateDraft
    : resolved.effectiveRateBs !== null
      ? formatDraftNumber(resolved.effectiveRateBs)
      : '';

  const rateSourceNote = getRateSourceNote(resolved.rateSource);
  const canRevertToBcv = draft.isManualRate && resolved.suggestedBcvRateBs !== null;

  const displayedBs = capInfo?.isCapped ? capInfo.allowedBs : resolved.amountBs;
  const displayedUt = capInfo?.isCapped ? capInfo.allowedUt : resolved.amountUt;

  return (
    <div className={styles.fieldRow} data-deduction-field={name}>
      <div className={styles.headerRow}>
        <div className={styles.titleRow}>
          <div className={styles.titleGroup}>
            <span className={styles.fieldTitle}>{label}</span>
            {capInfo ? (
              <cr-badge variant={capInfo.isCapped ? 'warning' : 'outline'} size="sm">
                Tope {formatUt(capInfo.capUt)}
              </cr-badge>
            ) : (
              <span className={styles.noCapMeta}>Sin tope legal</span>
            )}
          </div>

          <span className={styles.equivReadout}>
            {capInfo?.isCapped ? <span className={styles.appliedTag}>Aplicado: </span> : null}
            <span className={styles.equivPrimary}>{formatBs(displayedBs)}</span>
            {' · '}
            {formatUt(displayedUt, { maxDecimals: 2 })}
          </span>
        </div>

        {hint ? (
          <cr-text as="p" size="xs" tone="muted">
            {hint}
          </cr-text>
        ) : null}
      </div>

      <div className={styles.inputGrid}>
        <div className={styles.currencyCol}>
          <span className={styles.nativeLabel}>Moneda</span>
          <cr-segmented-control
            label={`Moneda para ${label}`}
            size="md"
            fullWidth
            options={CURRENCY_SEGMENT_OPTIONS}
            value={draft.currency}
            oncr-change={handleCurrencyChange}
          />
        </div>

        <div className={styles.amountCol}>
          <cr-input
            name={`${name}-amount`}
            label={`Monto anual (${draft.currency})`}
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autocomplete="off"
            placeholder={placeholder}
            value={draft.amountDraft}
            error={resolved.errors.amount ?? ''}
            oncr-input={(event) => onUpdate({ amountDraft: readCrEventValue(event) })}
          />
        </div>
      </div>

      {draft.currency === 'USD' ? (
        <div className={styles.usdPanel}>
          <div className={styles.usdControlsRow}>
            <div className={styles.dateCol}>
              <label className={styles.nativeLabel} htmlFor={dateInputId}>
                Fecha de tasa BCV
              </label>
              <input
                id={dateInputId}
                name={`${name}-date`}
                type="date"
                min="1995-01-01"
                max="2100-12-31"
                className={`${styles.nativeDateInput} ${resolved.errors.date ? styles.nativeDateInputError : ''}`}
                value={draft.date}
                aria-invalid={Boolean(resolved.errors.date)}
                aria-describedby={resolved.errors.date ? dateErrorId : undefined}
                onChange={(event) => onUpdate({ date: event.target.value })}
              />
              {resolved.errors.date ? (
                <span id={dateErrorId} className={styles.nativeError} role="alert">
                  {resolved.errors.date}
                </span>
              ) : null}
            </div>

            <div className={styles.rateCol}>
              <cr-input
                name={`${name}-rate`}
                label="Tasa Bs/USD"
                type="text"
                inputMode="decimal"
                enterKeyHint="done"
                autocomplete="off"
                size="sm"
                placeholder="Ej. 65,00"
                value={rateInputValue}
                error={resolved.errors.rate ?? ''}
                oncr-input={(event) => onUpdate({ rateDraft: readCrEventValue(event) })}
              />
            </div>
          </div>

          <div className={styles.rateMeta}>
            <div className={styles.badgeRow}>
              <RateSourceBadge
                source={resolved.rateSource}
                effectiveDate={resolved.rateEffectiveDate}
              />

              {canRevertToBcv ? (
                <cr-button variant="ghost" size="sm" oncr-click={onRevertRate}>
                  Revertir a BCV
                </cr-button>
              ) : null}
            </div>

            {canRevertToBcv && resolved.suggestedBcvRateBs !== null ? (
              <cr-text as="p" size="xs" tone="muted">
                Sugerida BCV: {formatRate(resolved.suggestedBcvRateBs)}
                {resolved.suggestedBcvEffectiveDate
                  ? ` (${formatDateEsVe(resolved.suggestedBcvEffectiveDate)})`
                  : ''}
              </cr-text>
            ) : rateSourceNote ? (
              <cr-text as="p" size="xs" tone="muted">
                {rateSourceNote}
              </cr-text>
            ) : resolved.effectiveRateBs !== null && resolved.originalAmount > 0 ? (
              <cr-text as="p" size="xs" tone="muted">
                {formatUsd(resolved.originalAmount)} × {formatRate(resolved.effectiveRateBs)} ={' '}
                {formatBs(resolved.amountBs)}
              </cr-text>
            ) : null}
          </div>
        </div>
      ) : null}

      {capInfo && capInfo.capUt > 0 && resolved.amountBs > 0 ? (
        <div className={styles.capProgressWrap}>
          <cr-progress
            value={Math.min(capInfo.allowedUt, capInfo.capUt)}
            max={capInfo.capUt}
            label={`Uso del tope legal (${formatUt(capInfo.allowedUt, { maxDecimals: 2 })} / ${formatUt(capInfo.capUt, { maxDecimals: 2 })})`}
            showValue
          />
        </div>
      ) : null}

      {capInfo?.isCapped ? (
        <cr-alert
          variant="warning"
          live="off"
          heading={`Tope legal aplicado (${formatUt(capInfo.capUt, { maxDecimals: 2 })})`}
        >
          <div className={styles.capAlertBody}>
            <span>
              El gasto ingresado supera el límite deducible del Art. 59. Solo se aplicará hasta{' '}
              <strong>{formatUt(capInfo.capUt, { maxDecimals: 2 })}</strong>.
            </span>
            <dl className={styles.capBreakdown}>
              <div className={styles.capMetric}>
                <dt>Ingresado</dt>
                <dd>
                  {formatUt(capInfo.enteredUt, { maxDecimals: 2 })} · {formatBs(capInfo.enteredBs)}
                </dd>
              </div>
              <div className={styles.capMetric}>
                <dt>Deducible aplicado</dt>
                <dd>
                  {formatUt(capInfo.allowedUt, { maxDecimals: 2 })} · {formatBs(capInfo.allowedBs)}
                </dd>
              </div>
              <div className={styles.capMetric}>
                <dt>Excedente no deducible</dt>
                <dd>
                  {formatUt(capInfo.excessUt, { maxDecimals: 2 })} · {formatBs(capInfo.excessBs)}
                </dd>
              </div>
            </dl>
          </div>
        </cr-alert>
      ) : null}
    </div>
  );
}
