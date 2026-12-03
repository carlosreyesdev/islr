import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/icon-button';
import '@carlosreyesdev/ui/input';
import '@carlosreyesdev/ui/segmented-control';
import type { SegmentedOption } from '@carlosreyesdev/ui/segmented-control';
import '@carlosreyesdev/ui/text';
import { formatDateEsVe } from '../domain/bcv-rates';
import type {
  AppliedRateSource,
  CurrencyCode,
  IncomeEntryDraft,
  ResolvedIncomeEntry,
} from '../domain/income';
import { formatBs, formatDraftNumber, formatRate, formatUsd, formatUt } from '../domain/numeric';
import type { IncomeEntryPatch } from '../hooks/useIncomeEntries';
import styles from './IncomeEntryRow.module.css';

export const CURRENCY_SEGMENT_OPTIONS: SegmentedOption[] = [
  { value: 'Bs', label: 'Bs' },
  { value: 'USD', label: 'USD' },
];

export function readCrEventValue(event: CustomEvent<{ value: string }>): string {
  if (typeof event.detail?.value === 'string') {
    return event.detail.value;
  }
  const target = event.currentTarget as (HTMLElement & { value?: string }) | null;
  return typeof target?.value === 'string' ? target.value : '';
}

export interface RateSourceBadgeProps {
  source: AppliedRateSource;
  effectiveDate: string | null;
}

export function RateSourceBadge({ source, effectiveDate }: RateSourceBadgeProps) {
  const formattedDate = effectiveDate ? formatDateEsVe(effectiveDate) : null;

  switch (source) {
    case 'bcv-official':
      return (
        <cr-badge variant="outline" size="sm" dot>
          {formattedDate ? `BCV oficial · ${formattedDate}` : 'BCV oficial'}
        </cr-badge>
      );
    case 'bcv-prior-business-day':
      return (
        <cr-badge variant="warning" size="sm" dot>
          {formattedDate ? `BCV día hábil anterior · ${formattedDate}` : 'BCV día hábil anterior'}
        </cr-badge>
      );
    case 'bcv-latest-fallback':
      return (
        <cr-badge variant="warning" size="sm" dot>
          {formattedDate ? `BCV más reciente · ${formattedDate}` : 'BCV más reciente'}
        </cr-badge>
      );
    case 'reference-fallback':
      return (
        <cr-badge variant="outline" size="sm">
          {formattedDate ? `Tasa de referencia · ${formattedDate}` : 'Tasa de referencia'}
        </cr-badge>
      );
    case 'manual':
      return (
        <cr-badge variant="violet" size="sm" dot>
          Tasa manual
        </cr-badge>
      );
    case 'missing':
      return (
        <cr-badge variant="danger" size="sm" dot>
          Tasa requerida
        </cr-badge>
      );
    default:
      return null;
  }
}

export function getRateSourceNote(source: AppliedRateSource): string | null {
  if (source === 'bcv-prior-business-day') {
    return 'Fecha no hábil bancaria; se aplicó la tasa BCV del día hábil anterior.';
  }
  if (source === 'bcv-latest-fallback') {
    return 'Fecha posterior a la última publicación; se aplicó la tasa BCV más reciente disponible.';
  }
  if (source === 'reference-fallback') {
    return 'Sin tasa histórica BCV para esta fecha; se aplicó la tasa de referencia.';
  }
  return null;
}

export interface IncomeEntryRowProps {
  index: number;
  draft: IncomeEntryDraft;
  resolved: ResolvedIncomeEntry;
  onUpdate: (id: string, patch: IncomeEntryPatch) => void;
  onRevertRate: (id: string) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
}

export function IncomeEntryRow({
  index,
  draft,
  resolved,
  onUpdate,
  onRevertRate,
  onDuplicate,
  onRemove,
}: IncomeEntryRowProps) {
  const dateInputId = `income-entry-date-${draft.id}`;
  const dateErrorId = `income-entry-date-error-${draft.id}`;

  const rateInputValue = draft.isManualRate
    ? draft.rateDraft
    : resolved.effectiveRateBs !== null
      ? formatDraftNumber(resolved.effectiveRateBs)
      : '';

  const rateSourceNote = getRateSourceNote(resolved.rateSource);
  const canRevertToBcv = draft.isManualRate && resolved.suggestedBcvRateBs !== null;

  const handleCurrencyChange = (event: CustomEvent<{ value: string }>) => {
    const nextCurrency = readCrEventValue(event);
    if (nextCurrency === 'Bs' || nextCurrency === 'USD') {
      onUpdate(draft.id, { currency: nextCurrency as CurrencyCode });
    }
  };

  return (
    <article
      className={styles.row}
      aria-label={`Registro de ingreso ${index + 1}`}
      data-entry-id={draft.id}
    >
      <div className={styles.rowHeader}>
        <span className={styles.rowIndex}>Ingreso #{index + 1}</span>
        <div className={styles.rowActions}>
          <cr-icon-button
            label="Duplicar ingreso"
            variant="ghost"
            size="sm"
            oncr-click={() => onDuplicate(draft.id)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
              strokeLinejoin="miter"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="13" height="13" />
              <path d="M5 15H4V4h11v1" />
            </svg>
          </cr-icon-button>

          <cr-icon-button
            label="Eliminar ingreso"
            variant="ghost"
            size="sm"
            oncr-click={() => onRemove(draft.id)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
              strokeLinejoin="miter"
              aria-hidden="true"
            >
              <path d="M3 6h18" />
              <path d="M8 6V4h8v2" />
              <path d="M6 6l1 14h10l1-14" />
            </svg>
          </cr-icon-button>
        </div>
      </div>

      <div className={styles.mainGrid}>
        <div className={styles.descriptionField}>
          <cr-input
            name={`entry-${index}-description`}
            label="Descripción (opcional)"
            type="text"
            enterKeyHint="next"
            autocomplete="off"
            placeholder="Ej. Salario marzo, honorarios"
            value={draft.description}
            oncr-input={(event) => onUpdate(draft.id, { description: readCrEventValue(event) })}
          />
        </div>

        <div className={styles.dateField}>
          <label className={styles.nativeLabel} htmlFor={dateInputId}>
            Fecha
          </label>
          <input
            id={dateInputId}
            name={`entry-${index}-date`}
            type="date"
            min="1995-01-01"
            max="2100-12-31"
            className={`${styles.nativeDateInput} ${resolved.errors.date ? styles.nativeDateInputError : ''}`}
            value={draft.date}
            aria-invalid={Boolean(resolved.errors.date)}
            aria-describedby={resolved.errors.date ? dateErrorId : undefined}
            onChange={(event) => onUpdate(draft.id, { date: event.target.value })}
          />
          {resolved.errors.date ? (
            <span id={dateErrorId} className={styles.nativeError} role="alert">
              {resolved.errors.date}
            </span>
          ) : null}
        </div>

        <div className={styles.currencyField}>
          <span className={styles.nativeLabel}>Moneda</span>
          <cr-segmented-control
            label={`Moneda del ingreso ${index + 1}`}
            size="md"
            fullWidth
            options={CURRENCY_SEGMENT_OPTIONS}
            value={draft.currency}
            oncr-change={handleCurrencyChange}
          />
        </div>

        <div className={styles.amountField}>
          <cr-input
            name={`entry-${index}-amount`}
            label={`Monto (${draft.currency})`}
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autocomplete="off"
            placeholder="Ej. 1.250,00"
            value={draft.amountDraft}
            error={resolved.errors.amount ?? ''}
            oncr-input={(event) => onUpdate(draft.id, { amountDraft: readCrEventValue(event) })}
          />
        </div>
      </div>

      {draft.currency === 'USD' ? (
        <div className={styles.conversionPanel}>
          <div className={styles.conversionInputWrap}>
            <cr-input
              name={`entry-${index}-rate`}
              label="Tasa Bs/USD"
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              autocomplete="off"
              size="sm"
              placeholder="Ej. 45,2500"
              value={rateInputValue}
              error={resolved.errors.rate ?? ''}
              oncr-input={(event) => onUpdate(draft.id, { rateDraft: readCrEventValue(event) })}
            />
          </div>

          <div className={styles.conversionMeta}>
            <div className={styles.badgeRow}>
              <RateSourceBadge
                source={resolved.rateSource}
                effectiveDate={resolved.rateEffectiveDate}
              />

              {canRevertToBcv ? (
                <cr-button variant="ghost" size="sm" oncr-click={() => onRevertRate(draft.id)}>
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
            ) : null}
          </div>
        </div>
      ) : null}

      <div className={styles.readoutRow}>
        <div className={styles.readoutValues}>
          <span className={styles.readoutPrimary}>{formatBs(resolved.amountBs)}</span>
          <span className={styles.readoutSeparator} aria-hidden="true">
            ·
          </span>
          <span className={styles.readoutSecondary}>
            {formatUt(resolved.amountUt, { maxDecimals: 2 })}
          </span>
        </div>

        <span className={styles.readoutContext}>
          {draft.currency === 'Bs'
            ? 'Sin conversión (monto directo en Bs)'
            : resolved.effectiveRateBs !== null
              ? `${formatUsd(resolved.originalAmount)} × ${formatRate(resolved.effectiveRateBs)}`
              : 'Pendiente de tasa de cambio'}
        </span>
      </div>
    </article>
  );
}
