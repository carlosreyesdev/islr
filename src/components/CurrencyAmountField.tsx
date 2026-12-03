import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/input';
import '@carlosreyesdev/ui/segmented-control';
import '@carlosreyesdev/ui/text';
import type { CurrencyCode } from '../domain/income';
import { formatBs, formatDraftNumber, formatRate, formatUt } from '../domain/numeric';
import type {
  CreditRateSource,
  MonetaryAdjustmentDraft,
  ResolvedMonetaryAdjustment,
} from '../domain/tax-adjustments';
import type { MonetaryAdjustmentPatch } from '../hooks/useTaxAdjustments';
import styles from './CurrencyAmountField.module.css';
import { CURRENCY_SEGMENT_OPTIONS, readCrEventValue } from './IncomeEntryRow';

export interface CurrencyAmountFieldProps {
  name: string;
  label: string;
  hint?: string;
  placeholder?: string;
  draft: MonetaryAdjustmentDraft;
  resolved: ResolvedMonetaryAdjustment;
  globalReferenceRateBs: number | null;
  onUpdate: (patch: MonetaryAdjustmentPatch) => void;
  onRevertRate: () => void;
}

function CreditRateBadge({ source }: { source: CreditRateSource }) {
  switch (source) {
    case 'reference':
      return (
        <cr-badge variant="outline" size="sm" dot>
          Tasa de referencia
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

export function CurrencyAmountField({
  name,
  label,
  hint,
  placeholder = '0,00',
  draft,
  resolved,
  globalReferenceRateBs,
  onUpdate,
  onRevertRate,
}: CurrencyAmountFieldProps) {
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

  const canRevertToBcv =
    draft.isManualRate &&
    globalReferenceRateBs !== null &&
    Number.isFinite(globalReferenceRateBs) &&
    globalReferenceRateBs > 0;

  return (
    <div className={styles.fieldRow} data-field-name={name}>
      <div className={styles.headerRow}>
        <div className={styles.titleRow}>
          <span className={styles.fieldTitle}>{label}</span>
          <span className={styles.equivReadout}>
            <span className={styles.equivPrimary}>{formatBs(resolved.amountBs)}</span>
            {' · '}
            {formatUt(resolved.amountUt, { maxDecimals: 2 })}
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
            label={`Monto (${draft.currency})`}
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
        <div className={styles.ratePanel}>
          <div className={styles.rateInputWrap}>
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

          <div className={styles.rateMeta}>
            <div className={styles.badgeRow}>
              <CreditRateBadge source={resolved.rateSource} />

              {canRevertToBcv ? (
                <cr-button variant="ghost" size="sm" oncr-click={onRevertRate}>
                  Usar tasa BCV
                </cr-button>
              ) : null}
            </div>

            {canRevertToBcv && globalReferenceRateBs !== null ? (
              <cr-text as="p" size="xs" tone="muted">
                Tasa BCV de referencia: {formatRate(globalReferenceRateBs)}
              </cr-text>
            ) : resolved.rateSource === 'reference' && resolved.effectiveRateBs !== null ? (
              <cr-text as="p" size="xs" tone="muted">
                Aplicando tasa BCV de referencia ({formatRate(resolved.effectiveRateBs)}). Puedes
                editarla manualmente para este campo.
              </cr-text>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
