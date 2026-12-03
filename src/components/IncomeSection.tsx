import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/empty-state';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/input';
import '@carlosreyesdev/ui/segmented-control';
import type { SegmentedOption } from '@carlosreyesdev/ui/segmented-control';
import '@carlosreyesdev/ui/text';
import { type BcvRatePoint, formatDateEsVe } from '../domain/bcv-rates';
import type { FiscalParameters } from '../domain/fiscal-parameters';
import type {
  ConsolidatedIncomeSummary,
  CurrencyCode,
  IncomeEntryMode,
  IncomeStateDraft,
} from '../domain/income';
import { formatDraftNumber, formatRate } from '../domain/numeric';
import type { BcvSyncStatus } from '../hooks/useBcvRates';
import type {
  AddIncomeEntryInitial,
  IncomeEntryPatch,
  LumpSumPatch,
} from '../hooks/useIncomeEntries';
import { BcvReferenceBar } from './BcvReferenceBar';
import {
  CURRENCY_SEGMENT_OPTIONS,
  getRateSourceNote,
  IncomeEntryRow,
  RateSourceBadge,
  readCrEventValue,
} from './IncomeEntryRow';
import styles from './IncomeSection.module.css';
import { IncomeTotalsCard } from './IncomeTotalsCard';

const MODE_SEGMENT_OPTIONS: SegmentedOption[] = [
  { value: 'lump-sum', label: 'Monto anual' },
  { value: 'itemized', label: 'Ingresos detallados' },
];

export interface IncomeSectionProps {
  fiscalParameters: FiscalParameters;
  bcvStatus: BcvSyncStatus;
  latestBcvRate: BcvRatePoint | null;
  bcvNoticeMessage: string | null;
  isOnline?: boolean;
  onRefreshBcv: () => void;
  incomeState: IncomeStateDraft;
  incomeSummary: ConsolidatedIncomeSummary;
  onChangeMode: (mode: IncomeEntryMode) => void;
  onChangeGlobalRate: (rawValue: string) => void;
  onRevertGlobalRate: () => void;
  onUpdateLumpSum: (patch: LumpSumPatch) => void;
  onRevertLumpSumRate: () => void;
  onAddEntry: (initial?: AddIncomeEntryInitial) => void;
  onUpdateEntry: (id: string, patch: IncomeEntryPatch) => void;
  onRevertEntryRate: (id: string) => void;
  onDuplicateEntry: (id: string) => void;
  onRemoveEntry: (id: string) => void;
}

export function IncomeSection({
  fiscalParameters,
  bcvStatus,
  latestBcvRate,
  bcvNoticeMessage,
  isOnline = true,
  onRefreshBcv,
  incomeState,
  incomeSummary,
  onChangeMode,
  onChangeGlobalRate,
  onRevertGlobalRate,
  onUpdateLumpSum,
  onRevertLumpSumRate,
  onAddEntry,
  onUpdateEntry,
  onRevertEntryRate,
  onDuplicateEntry,
  onRemoveEntry,
}: IncomeSectionProps) {
  const handleModeChange = (event: CustomEvent<{ value: string }>) => {
    const nextMode = readCrEventValue(event);
    if (nextMode === 'lump-sum' || nextMode === 'itemized') {
      onChangeMode(nextMode);
    }
  };

  const handleLumpSumCurrencyChange = (event: CustomEvent<{ value: string }>) => {
    const nextCurrency = readCrEventValue(event);
    if (nextCurrency === 'Bs' || nextCurrency === 'USD') {
      onUpdateLumpSum({ currency: nextCurrency as CurrencyCode });
    }
  };

  const resolvedLumpSum = incomeState.mode === 'lump-sum' ? incomeSummary.activeEntries[0] : null;
  const lumpSumRateValue = incomeState.lumpSum.isManualRate
    ? incomeState.lumpSum.rateDraft
    : resolvedLumpSum?.effectiveRateBs !== null && resolvedLumpSum?.effectiveRateBs !== undefined
      ? formatDraftNumber(resolvedLumpSum.effectiveRateBs)
      : '';

  const lumpSumCanRevert =
    incomeState.lumpSum.isManualRate &&
    resolvedLumpSum?.suggestedBcvRateBs !== null &&
    resolvedLumpSum?.suggestedBcvRateBs !== undefined;
  const lumpSumRateNote = resolvedLumpSum ? getRateSourceNote(resolvedLumpSum.rateSource) : null;

  return (
    <section id="seccion-ingresos" tabIndex={-1} aria-labelledby="income-section-heading">
      <cr-card variant="outlined" padding="md">
        <div slot="header" className={styles.headerRow}>
          <div className={styles.headerTitleGroup}>
            <div className={styles.headingLine}>
              <span className={styles.stepPrefix} aria-hidden="true">
                01
              </span>
              <cr-heading id="income-section-heading" level={2} size="md">
                Ingresos del ejercicio
              </cr-heading>
            </div>
            <cr-text as="p" size="xs" tone="muted">
              Registra tus ingresos en bolívares o USD con conversión automática según la tasa
              oficial BCV por fecha.
            </cr-text>
          </div>

          <div className={styles.modeControlWrap}>
            <cr-segmented-control
              label="Modo de carga de ingresos"
              size="md"
              options={MODE_SEGMENT_OPTIONS}
              value={incomeState.mode}
              oncr-change={handleModeChange}
            />
          </div>
        </div>

        <div className={styles.bodyStack}>
          <BcvReferenceBar
            status={bcvStatus}
            latestRate={latestBcvRate}
            noticeMessage={bcvNoticeMessage}
            isOnline={isOnline}
            globalReferenceRate={incomeState.globalReferenceRate}
            summary={incomeSummary}
            onChangeGlobalRate={onChangeGlobalRate}
            onRevertGlobalRate={onRevertGlobalRate}
            onRefresh={onRefreshBcv}
          />

          {incomeState.mode === 'lump-sum' ? (
            <div className={styles.lumpSumPanel}>
              <div className={styles.lumpSumGrid}>
                <div className={styles.fieldGroup}>
                  <span className={styles.nativeLabel}>Moneda</span>
                  <cr-segmented-control
                    label="Moneda del monto anual"
                    size="md"
                    fullWidth
                    options={CURRENCY_SEGMENT_OPTIONS}
                    value={incomeState.lumpSum.currency}
                    oncr-change={handleLumpSumCurrencyChange}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <cr-input
                    name="lumpSumAmount"
                    label={`Ingreso anual total (${incomeState.lumpSum.currency})`}
                    type="text"
                    inputMode="decimal"
                    enterKeyHint="done"
                    autocomplete="off"
                    placeholder="Ej. 120.000,00"
                    value={incomeState.lumpSum.amountDraft}
                    error={resolvedLumpSum?.errors.amount ?? ''}
                    oncr-input={(event) =>
                      onUpdateLumpSum({ amountDraft: readCrEventValue(event) })
                    }
                  />
                </div>

                {incomeState.lumpSum.currency === 'USD' ? (
                  <div className={styles.fieldGroup}>
                    <label className={styles.nativeLabel} htmlFor="lump-sum-date">
                      Fecha de tasa BCV
                    </label>
                    <input
                      id="lump-sum-date"
                      name="lumpSumDate"
                      type="date"
                      min="1995-01-01"
                      max="2100-12-31"
                      className={`${styles.nativeDateInput} ${resolvedLumpSum?.errors.date ? styles.nativeDateInputError : ''}`}
                      value={incomeState.lumpSum.date}
                      aria-invalid={Boolean(resolvedLumpSum?.errors.date)}
                      aria-describedby={
                        resolvedLumpSum?.errors.date ? 'lump-sum-date-error' : undefined
                      }
                      onChange={(event) => onUpdateLumpSum({ date: event.target.value })}
                    />
                    {resolvedLumpSum?.errors.date ? (
                      <span id="lump-sum-date-error" className={styles.nativeError} role="alert">
                        {resolvedLumpSum.errors.date}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {incomeState.lumpSum.currency === 'USD' && resolvedLumpSum ? (
                <div className={styles.lumpSumRateRow}>
                  <div className={styles.lumpSumRateInputWrap}>
                    <cr-input
                      name="lumpSumRate"
                      label="Tasa Bs/USD aplicada"
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="done"
                      autocomplete="off"
                      size="sm"
                      placeholder="Ej. 45,2500"
                      value={lumpSumRateValue}
                      error={resolvedLumpSum.errors.rate ?? ''}
                      oncr-input={(event) =>
                        onUpdateLumpSum({ rateDraft: readCrEventValue(event) })
                      }
                    />
                  </div>

                  <div className={styles.lumpSumRateMeta}>
                    <div className={styles.badgeRow}>
                      <RateSourceBadge
                        source={resolvedLumpSum.rateSource}
                        effectiveDate={resolvedLumpSum.rateEffectiveDate}
                      />

                      {lumpSumCanRevert ? (
                        <cr-button variant="ghost" size="sm" oncr-click={onRevertLumpSumRate}>
                          Revertir a BCV
                        </cr-button>
                      ) : null}
                    </div>

                    {lumpSumCanRevert && resolvedLumpSum.suggestedBcvRateBs !== null ? (
                      <cr-text as="p" size="xs" tone="muted">
                        Sugerida BCV: {formatRate(resolvedLumpSum.suggestedBcvRateBs)}
                        {resolvedLumpSum.suggestedBcvEffectiveDate
                          ? ` (${formatDateEsVe(resolvedLumpSum.suggestedBcvEffectiveDate)})`
                          : ''}
                      </cr-text>
                    ) : lumpSumRateNote ? (
                      <cr-text as="p" size="xs" tone="muted">
                        {lumpSumRateNote}
                      </cr-text>
                    ) : null}
                  </div>
                </div>
              ) : (
                <cr-text as="p" size="xs" tone="muted">
                  Monto registrado directamente en bolívares, sin conversión cambiaria ni redondeo
                  intermedio.
                </cr-text>
              )}
            </div>
          ) : (
            <div className={styles.itemizedStack}>
              <div className={styles.itemizedToolbar}>
                <cr-text as="p" size="xs" tone="secondary">
                  Cada ingreso en USD toma la tasa oficial BCV de su fecha; puedes ajustar la tasa o
                  cambiar la moneda en cualquier fila.
                </cr-text>

                <cr-button variant="outline" size="sm" oncr-click={() => onAddEntry()}>
                  Agregar ingreso
                </cr-button>
              </div>

              {incomeState.entries.length === 0 ? (
                <cr-empty-state
                  compact
                  heading="Sin ingresos registrados"
                  description="Agrega salarios, bonos u honorarios en Bs o USD para consolidar tu total anual."
                >
                  <cr-button
                    slot="actions"
                    variant="outline"
                    size="sm"
                    oncr-click={() => onAddEntry()}
                  >
                    Agregar primer ingreso
                  </cr-button>
                </cr-empty-state>
              ) : (
                <div className={styles.entriesList}>
                  {incomeState.entries.map((entryDraft, index) => {
                    const resolvedEntry = incomeSummary.activeEntries[index];
                    if (!resolvedEntry) {
                      return null;
                    }
                    return (
                      <IncomeEntryRow
                        key={entryDraft.id}
                        index={index}
                        draft={entryDraft}
                        resolved={resolvedEntry}
                        onUpdate={onUpdateEntry}
                        onRevertRate={onRevertEntryRate}
                        onDuplicate={onDuplicateEntry}
                        onRemove={onRemoveEntry}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <IncomeTotalsCard summary={incomeSummary} utValueBs={fiscalParameters.utValueBs} />
        </div>
      </cr-card>
    </section>
  );
}
