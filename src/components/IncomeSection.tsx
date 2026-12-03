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
import { formatBs, formatDraftNumber, formatRate, formatUsd, formatUt } from '../domain/numeric';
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

const MODE_SEGMENT_OPTIONS: SegmentedOption[] = [
  { value: 'lump-sum', label: 'Monto anual' },
  { value: 'itemized', label: 'Por fecha' },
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

  const hasIncome = incomeSummary.totalIncomeBs > 0;

  return (
    <section
      id="seccion-ingresos"
      tabIndex={-1}
      className={styles.section}
      aria-labelledby="income-section-heading"
    >
      <div className={styles.heroHeader}>
        <div className={styles.heroCopy}>
          <cr-heading id="income-section-heading" level={1} size="xl">
            ¿Cuánto ingresaste en el año?
          </cr-heading>
          {!hasIncome ? (
            <cr-text as="p" size="sm" tone="muted">
              Calcula tu ISLR estimado en Venezuela (Tarifa N° 1) al instante.
            </cr-text>
          ) : null}
        </div>

        <div className={styles.modeWrap}>
          <cr-segmented-control
            label="Modo de carga de ingresos"
            size="sm"
            options={MODE_SEGMENT_OPTIONS}
            value={incomeState.mode}
            oncr-change={handleModeChange}
          />
        </div>
      </div>

      <cr-card variant="outlined" padding="md">
        <div className={styles.cardBodyStack}>
          {incomeState.mode === 'lump-sum' ? (
            <>
              <div className={styles.lumpSumMain}>
                <div className={styles.currencyGroup}>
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

                <div className={styles.amountGroup}>
                  <cr-input
                    name="lumpSumAmount"
                    label={`Ingreso anual (${incomeState.lumpSum.currency})`}
                    type="text"
                    inputMode="decimal"
                    enterKeyHint="done"
                    autocomplete="off"
                    size="md"
                    clearable
                    clear-label="Limpiar monto"
                    placeholder={
                      incomeState.lumpSum.currency === 'Bs' ? 'Ej. 120.000,00' : 'Ej. 2.500,00'
                    }
                    value={incomeState.lumpSum.amountDraft}
                    error={resolvedLumpSum?.errors.amount ?? ''}
                    oncr-input={(event) =>
                      onUpdateLumpSum({ amountDraft: readCrEventValue(event) })
                    }
                    oncr-clear={() => onUpdateLumpSum({ amountDraft: '' })}
                  />
                </div>
              </div>

              {incomeState.lumpSum.currency === 'USD' && resolvedLumpSum ? (
                <div className={styles.usdDetailsRow}>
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
                      className={`${styles.nativeDateInput} ${resolvedLumpSum.errors.date ? styles.nativeDateInputError : ''}`}
                      value={incomeState.lumpSum.date}
                      aria-invalid={Boolean(resolvedLumpSum.errors.date)}
                      aria-describedby={
                        resolvedLumpSum.errors.date ? 'lump-sum-date-error' : undefined
                      }
                      onChange={(event) => onUpdateLumpSum({ date: event.target.value })}
                    />
                    {resolvedLumpSum.errors.date ? (
                      <span id="lump-sum-date-error" className={styles.nativeError} role="alert">
                        {resolvedLumpSum.errors.date}
                      </span>
                    ) : null}
                  </div>

                  <div className={styles.fieldGroup}>
                    <cr-input
                      name="lumpSumRate"
                      label="Tasa aplicada (Bs/USD)"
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

                    <div className={styles.rateMetaRow}>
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
              ) : null}
            </>
          ) : (
            <div className={styles.itemizedStack}>
              <div className={styles.itemizedToolbar}>
                <cr-text as="p" size="xs" tone="secondary">
                  Agrega salarios, bonos u honorarios. Los montos en USD toman la tasa BCV de su
                  fecha.
                </cr-text>

                <cr-button variant="outline" size="sm" oncr-click={() => onAddEntry()}>
                  Agregar ingreso
                </cr-button>
              </div>

              {incomeState.entries.length === 0 ? (
                <cr-empty-state
                  compact
                  heading="Sin ingresos registrados"
                  description="Agrega tus ingresos en Bs o USD para sumar tu total del año."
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
        </div>

        {hasIncome ? (
          <output
            slot="footer"
            className={styles.liveSummaryStrip}
            aria-label="Totales consolidados de ingresos"
          >
            <cr-text
              as="span"
              size="xs"
              tone="accent"
              weight="bold"
              mono
              data-testid="income-total-bs"
            >
              {formatBs(incomeSummary.totalIncomeBs)}
            </cr-text>
            <span aria-hidden="true">·</span>
            <cr-text as="span" size="xs" tone="secondary" mono data-testid="income-total-ut">
              {formatUt(incomeSummary.totalIncomeUt, { maxDecimals: 2 })}
            </cr-text>
            <span aria-hidden="true">·</span>
            <cr-text as="span" size="xs" tone="secondary" mono data-testid="income-total-usd">
              {incomeSummary.referenceTotalUsd !== null
                ? formatUsd(incomeSummary.referenceTotalUsd)
                : '—'}
            </cr-text>
            {incomeState.mode === 'itemized' ? (
              <>
                <span aria-hidden="true">·</span>
                <cr-text as="span" size="xs" tone="muted" mono>
                  {incomeSummary.activeEntries.length}{' '}
                  {incomeSummary.activeEntries.length === 1 ? 'registro' : 'registros'}
                </cr-text>
              </>
            ) : null}
            <span className="sr-only">UT activa: {formatBs(fiscalParameters.utValueBs)}</span>
          </output>
        ) : null}
      </cr-card>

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
    </section>
  );
}
