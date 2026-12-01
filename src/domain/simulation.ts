import {
  type BcvRatePoint,
  type BcvRateSeries,
  getLatestBcvRate,
  type IsoDateString,
  isValidIsoDate,
  lookupBcvRateForDate,
} from './bcv-rates';
import {
  cloneFiscalParameters,
  type FiscalParameters,
  isFiscalParametersCustomized,
  isValidFiscalParameters,
} from './fiscal-parameters';
import {
  type AppliedRateSource,
  type ConsolidatedIncomeSummary,
  type CurrencyCode,
  type GlobalReferenceRateState,
  type IncomeEntryDraft,
  type IncomeEntryMode,
  type IncomeStateDraft,
  type LumpSumIncomeDraft,
  resolveGlobalReferenceRate,
} from './income';
import type { DeductionRegime, IslrCalculationResult, TaxOutcomeStatus } from './islr';
import type {
  DatedMonetaryDraft,
  DeductionRegimeSelection,
  HousingDeductionType,
  ItemizedDeductionFieldKey,
  ItemizedDeductionsDraft,
  ResolvedItemizedDeductions,
} from './itemized-deductions';
import { formatDraftNumber, roundRate } from './numeric';
import {
  type GrossIncomeOverrideDraft,
  MAX_DEPENDENTS,
  MIN_DEPENDENTS,
  type MonetaryAdjustmentDraft,
  type TaxAdjustmentsDraft,
} from './tax-adjustments';

export const SIMULATION_SCHEMA_VERSION = 1 as const;
export const MAX_SIMULATION_NAME_LENGTH = 120;
export const MAX_SAVED_SIMULATIONS = 100;

export interface SimulationBcvSnapshot {
  /** Resolved global reference rate at capture time (null if unavailable) */
  referenceRateBs: number | null;
  /** Official BCV effective date of the reference rate (null if manual or unavailable) */
  referenceRateDate: IsoDateString | null;
  /** Distinct historical BCV points used by entries/deductions/reference, sorted ascending by date */
  dateRates: BcvRatePoint[];
  /**
   * Optional per-field resolved rates ONLY for automatic USD fields whose rateSource was
   * 'bcv-latest-fallback' or 'reference-fallback', keyed by:
   * 'lumpSum' | `entry:${id}` | `deduction:${fieldKey}`
   */
  fallbackFieldRates?: Record<string, number>;
}

export interface SimulationSnapshot {
  schemaVersion: typeof SIMULATION_SCHEMA_VERSION;
  fiscalParameters: FiscalParameters;
  income: IncomeStateDraft;
  deductions: ItemizedDeductionsDraft;
  adjustments: TaxAdjustmentsDraft;
  bcvRates: SimulationBcvSnapshot;
}

export interface SavedSimulationSummary {
  fiscalYear: number;
  utValueBs: number;
  totalIncomeBs: number;
  totalIncomeUt: number;
  totalIncomeUsd: number | null;
  activeRegime: DeductionRegime;
  outcome: TaxOutcomeStatus;
  taxPayableBs: number;
  taxCreditBs: number;
  finalBalanceUsd: number | null;
  effectiveTaxRatePercent: number;
}

export interface SavedSimulation {
  id: string;
  name: string;
  createdAt: string; // ISO-8601 timestamp
  updatedAt: string; // ISO-8601 timestamp
  snapshot: SimulationSnapshot;
  summary: SavedSimulationSummary;
}

export interface DraftStorageEnvelope {
  schemaVersion: typeof SIMULATION_SCHEMA_VERSION;
  updatedAt: string;
  activeSimulationId: string | null;
  activeSimulationName: string | null;
  snapshot: SimulationSnapshot;
}

export interface HistoryStorageEnvelope {
  schemaVersion: typeof SIMULATION_SCHEMA_VERSION;
  items: SavedSimulation[];
}

export type StorageParseStatus = 'ok' | 'partial' | 'corrupted' | 'unsupported-version';

export interface ParseStorageResult<T> {
  status: StorageParseStatus;
  data: T | null;
  skippedCount?: number;
}

export interface BuildSimulationSnapshotInput {
  fiscalParameters: FiscalParameters;
  income: IncomeStateDraft;
  incomeSummary: ConsolidatedIncomeSummary;
  deductions: ItemizedDeductionsDraft;
  resolvedDeductions: ResolvedItemizedDeductions;
  adjustments: TaxAdjustmentsDraft;
}

export interface PreparedLoadedSimulation {
  fiscalParameters: FiscalParameters;
  income: IncomeStateDraft;
  deductions: ItemizedDeductionsDraft;
  adjustments: TaxAdjustmentsDraft;
  snapshotBcvPoints: BcvRatePoint[];
}

const ITEMIZED_DEDUCTION_FIELD_KEYS: readonly ItemizedDeductionFieldKey[] = [
  'education',
  'hcmInsurance',
  'medicalServices',
  'mortgage',
  'rent',
];

const caracasDateTimeFormatter = new Intl.DateTimeFormat('es-VE', {
  timeZone: 'America/Caracas',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCurrencyCode(value: unknown): value is CurrencyCode {
  return value === 'Bs' || value === 'USD';
}

function isIncomeEntryMode(value: unknown): value is IncomeEntryMode {
  return value === 'lump-sum' || value === 'itemized';
}

function isDeductionRegimeSelection(value: unknown): value is DeductionRegimeSelection {
  return value === 'auto' || value === 'single' || value === 'itemized';
}

function isDeductionRegime(value: unknown): value is DeductionRegime {
  return value === 'single' || value === 'itemized';
}

function isHousingDeductionType(value: unknown): value is HousingDeductionType {
  return value === 'none' || value === 'mortgage' || value === 'rent';
}

function isTaxOutcomeStatus(value: unknown): value is TaxOutcomeStatus {
  return value === 'tax-payable' || value === 'tax-credit' || value === 'zero';
}

function isFinitePositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isFiniteNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isPositiveOrNull(value: unknown): value is number | null {
  return value === null || isFinitePositiveNumber(value);
}

function isNonNegativeOrNull(value: unknown): value is number | null {
  return value === null || isFiniteNonNegativeNumber(value);
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

function isFallbackRateSource(source: AppliedRateSource): boolean {
  return source === 'bcv-latest-fallback' || source === 'reference-fallback';
}

function cloneDatedMonetaryDraft(draft: DatedMonetaryDraft): DatedMonetaryDraft {
  return {
    currency: draft.currency,
    date: draft.date,
    amountDraft: draft.amountDraft,
    rateDraft: draft.rateDraft,
    isManualRate: draft.isManualRate,
    lastValidManualRateBs: draft.lastValidManualRateBs,
  };
}

function cloneMonetaryAdjustmentDraft(draft: MonetaryAdjustmentDraft): MonetaryAdjustmentDraft {
  return {
    currency: draft.currency,
    amountDraft: draft.amountDraft,
    rateDraft: draft.rateDraft,
    isManualRate: draft.isManualRate,
    lastValidManualRateBs: draft.lastValidManualRateBs,
  };
}

export function cloneIncomeStateDraft(income: IncomeStateDraft): IncomeStateDraft {
  return {
    mode: income.mode,
    globalReferenceRate: { ...income.globalReferenceRate },
    lumpSum: { ...income.lumpSum },
    entries: income.entries.map((entry) => ({ ...entry })),
  };
}

export function cloneItemizedDeductionsDraft(
  deductions: ItemizedDeductionsDraft,
): ItemizedDeductionsDraft {
  return {
    regimeSelection: deductions.regimeSelection,
    education: cloneDatedMonetaryDraft(deductions.education),
    hcmInsurance: cloneDatedMonetaryDraft(deductions.hcmInsurance),
    medicalServices: cloneDatedMonetaryDraft(deductions.medicalServices),
    housingType: deductions.housingType,
    mortgage: cloneDatedMonetaryDraft(deductions.mortgage),
    rent: cloneDatedMonetaryDraft(deductions.rent),
  };
}

export function cloneTaxAdjustmentsDraft(adjustments: TaxAdjustmentsDraft): TaxAdjustmentsDraft {
  return {
    dependentCountDraft: adjustments.dependentCountDraft,
    lastValidDependentCount: adjustments.lastValidDependentCount,
    withholdings: cloneMonetaryAdjustmentDraft(adjustments.withholdings),
    advances: cloneMonetaryAdjustmentDraft(adjustments.advances),
    priorCredits: cloneMonetaryAdjustmentDraft(adjustments.priorCredits),
    grossIncomeOverride: {
      enabled: adjustments.grossIncomeOverride.enabled,
      ...cloneMonetaryAdjustmentDraft(adjustments.grossIncomeOverride),
    },
  };
}

export function cloneSimulationSnapshot(snapshot: SimulationSnapshot): SimulationSnapshot {
  const bcvRates: SimulationBcvSnapshot = {
    referenceRateBs: snapshot.bcvRates.referenceRateBs,
    referenceRateDate: snapshot.bcvRates.referenceRateDate,
    dateRates: snapshot.bcvRates.dateRates.map((point) => ({ ...point })),
  };

  if (snapshot.bcvRates.fallbackFieldRates) {
    bcvRates.fallbackFieldRates = { ...snapshot.bcvRates.fallbackFieldRates };
  }

  return {
    schemaVersion: snapshot.schemaVersion,
    fiscalParameters: cloneFiscalParameters(snapshot.fiscalParameters),
    income: cloneIncomeStateDraft(snapshot.income),
    deductions: cloneItemizedDeductionsDraft(snapshot.deductions),
    adjustments: cloneTaxAdjustmentsDraft(snapshot.adjustments),
    bcvRates,
  };
}

export function cloneSavedSimulation(simulation: SavedSimulation): SavedSimulation {
  return {
    id: simulation.id,
    name: simulation.name,
    createdAt: simulation.createdAt,
    updatedAt: simulation.updatedAt,
    snapshot: cloneSimulationSnapshot(simulation.snapshot),
    summary: { ...simulation.summary },
  };
}

function sortAndDeduplicateBcvPoints(points: readonly BcvRatePoint[]): BcvRatePoint[] {
  const byDate = new Map<IsoDateString, number>();
  for (const point of points) {
    if (!isValidIsoDate(point.date) || !isFinitePositiveNumber(point.rateBs)) {
      continue;
    }
    const rounded = roundRate(point.rateBs);
    if (rounded > 0) {
      byDate.set(point.date, rounded);
    }
  }

  return Array.from(byDate.entries())
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, rateBs]) => ({ date, rateBs }));
}

export function buildSimulationSnapshot(input: BuildSimulationSnapshotInput): SimulationSnapshot {
  const { fiscalParameters, income, incomeSummary, deductions, resolvedDeductions, adjustments } =
    input;

  const collectedPoints: BcvRatePoint[] = [];
  const fallbackFieldRates: Record<string, number> = {};

  const recordDateRate = (date: IsoDateString | null, rateBs: number | null) => {
    if (date && isValidIsoDate(date) && isFinitePositiveNumber(rateBs)) {
      collectedPoints.push({ date, rateBs: roundRate(rateBs) });
    }
  };

  if (incomeSummary.globalReferenceRateSource === 'bcv-official') {
    recordDateRate(incomeSummary.globalReferenceRateDate, incomeSummary.globalReferenceRateBs);
  }

  for (const entry of incomeSummary.activeEntries) {
    recordDateRate(entry.rateEffectiveDate, entry.effectiveRateBs);

    if (entry.currency === 'USD' && isFinitePositiveNumber(entry.effectiveRateBs)) {
      if (income.mode === 'lump-sum' && !income.lumpSum.isManualRate) {
        if (isFallbackRateSource(entry.rateSource)) {
          fallbackFieldRates.lumpSum = roundRate(entry.effectiveRateBs);
        }
      } else if (income.mode === 'itemized') {
        const draftEntry = income.entries.find((item) => item.id === entry.id);
        if (draftEntry && !draftEntry.isManualRate && isFallbackRateSource(entry.rateSource)) {
          fallbackFieldRates[`entry:${entry.id}`] = roundRate(entry.effectiveRateBs);
        }
      }
    }
  }

  const resolvedDeductionEntries: Array<{
    key: ItemizedDeductionFieldKey;
    draft: DatedMonetaryDraft;
    resolved: ResolvedItemizedDeductions['education'] | null;
  }> = [
    { key: 'education', draft: deductions.education, resolved: resolvedDeductions.education },
    {
      key: 'hcmInsurance',
      draft: deductions.hcmInsurance,
      resolved: resolvedDeductions.hcmInsurance,
    },
    {
      key: 'medicalServices',
      draft: deductions.medicalServices,
      resolved: resolvedDeductions.medicalServices,
    },
  ];

  if (deductions.housingType === 'mortgage') {
    resolvedDeductionEntries.push({
      key: 'mortgage',
      draft: deductions.mortgage,
      resolved: resolvedDeductions.housing.activeField,
    });
  } else if (deductions.housingType === 'rent') {
    resolvedDeductionEntries.push({
      key: 'rent',
      draft: deductions.rent,
      resolved: resolvedDeductions.housing.activeField,
    });
  }

  for (const item of resolvedDeductionEntries) {
    if (!item.resolved) {
      continue;
    }
    recordDateRate(item.resolved.rateEffectiveDate, item.resolved.effectiveRateBs);

    if (
      item.resolved.currency === 'USD' &&
      !item.draft.isManualRate &&
      isFallbackRateSource(item.resolved.rateSource) &&
      isFinitePositiveNumber(item.resolved.effectiveRateBs)
    ) {
      fallbackFieldRates[`deduction:${item.key}`] = roundRate(item.resolved.effectiveRateBs);
    }
  }

  const bcvRates: SimulationBcvSnapshot = {
    referenceRateBs: isFinitePositiveNumber(incomeSummary.globalReferenceRateBs)
      ? roundRate(incomeSummary.globalReferenceRateBs)
      : null,
    referenceRateDate:
      incomeSummary.globalReferenceRateDate && isValidIsoDate(incomeSummary.globalReferenceRateDate)
        ? incomeSummary.globalReferenceRateDate
        : null,
    dateRates: sortAndDeduplicateBcvPoints(collectedPoints),
  };

  if (Object.keys(fallbackFieldRates).length > 0) {
    bcvRates.fallbackFieldRates = fallbackFieldRates;
  }

  return {
    schemaVersion: SIMULATION_SCHEMA_VERSION,
    fiscalParameters: cloneFiscalParameters(fiscalParameters),
    income: cloneIncomeStateDraft(income),
    deductions: cloneItemizedDeductionsDraft(deductions),
    adjustments: cloneTaxAdjustmentsDraft(adjustments),
    bcvRates,
  };
}

export function buildSavedSimulationSummary(
  result: IslrCalculationResult,
  incomeSummary: ConsolidatedIncomeSummary,
): SavedSimulationSummary {
  const finalBalanceUsd =
    result.outcome === 'tax-payable'
      ? result.taxPayableUsd
      : result.outcome === 'tax-credit'
        ? result.taxCreditUsd
        : result.globalReferenceRateBs !== null
          ? 0
          : null;

  return {
    fiscalYear: result.fiscalYear,
    utValueBs: result.utValueBs,
    totalIncomeBs: result.annualNetEnrichmentBs,
    totalIncomeUt: result.annualNetEnrichmentUt,
    totalIncomeUsd: incomeSummary.referenceTotalUsd,
    activeRegime: result.deductionRegime,
    outcome: result.outcome,
    taxPayableBs: result.taxPayableBs,
    taxCreditBs: result.taxCreditBs,
    finalBalanceUsd,
    effectiveTaxRatePercent: result.effectiveRatePercent,
  };
}

function hasDatedMonetaryInput(draft: DatedMonetaryDraft): boolean {
  return (
    draft.amountDraft.trim().length > 0 || draft.isManualRate || draft.rateDraft.trim().length > 0
  );
}

function hasMonetaryAdjustmentInput(draft: MonetaryAdjustmentDraft): boolean {
  return (
    draft.amountDraft.trim().length > 0 || draft.isManualRate || draft.rateDraft.trim().length > 0
  );
}

export function hasSimulationData(snapshot: SimulationSnapshot): boolean {
  if (isFiscalParametersCustomized(snapshot.fiscalParameters)) {
    return true;
  }

  const { income, deductions, adjustments } = snapshot;

  if (
    income.globalReferenceRate.isManualOverride ||
    income.globalReferenceRate.rateDraft.trim().length > 0
  ) {
    return true;
  }

  if (
    income.lumpSum.amountDraft.trim().length > 0 ||
    income.lumpSum.isManualRate ||
    income.lumpSum.rateDraft.trim().length > 0
  ) {
    return true;
  }

  if (income.mode === 'itemized' && income.entries.length > 1) {
    return true;
  }

  if (
    income.entries.some(
      (entry) =>
        entry.amountDraft.trim().length > 0 ||
        entry.description.trim().length > 0 ||
        entry.isManualRate ||
        entry.rateDraft.trim().length > 0,
    )
  ) {
    return true;
  }

  if (deductions.regimeSelection !== 'auto' || deductions.housingType !== 'none') {
    return true;
  }

  if (
    hasDatedMonetaryInput(deductions.education) ||
    hasDatedMonetaryInput(deductions.hcmInsurance) ||
    hasDatedMonetaryInput(deductions.medicalServices) ||
    hasDatedMonetaryInput(deductions.mortgage) ||
    hasDatedMonetaryInput(deductions.rent)
  ) {
    return true;
  }

  const trimmedDependents = adjustments.dependentCountDraft.trim();
  if (
    (trimmedDependents.length > 0 && trimmedDependents !== '0') ||
    adjustments.lastValidDependentCount > 0
  ) {
    return true;
  }

  if (
    hasMonetaryAdjustmentInput(adjustments.withholdings) ||
    hasMonetaryAdjustmentInput(adjustments.advances) ||
    hasMonetaryAdjustmentInput(adjustments.priorCredits)
  ) {
    return true;
  }

  if (
    adjustments.grossIncomeOverride.enabled ||
    hasMonetaryAdjustmentInput(adjustments.grossIncomeOverride)
  ) {
    return true;
  }

  return false;
}

export function mergeBcvSeriesWithSnapshot(
  liveSeries: BcvRateSeries | null,
  snapshotPoints: readonly BcvRatePoint[],
): BcvRateSeries | null {
  const cleanSnapshotPoints = sortAndDeduplicateBcvPoints(snapshotPoints);
  if (cleanSnapshotPoints.length === 0) {
    return liveSeries;
  }

  if (liveSeries === null) {
    return {
      provider: 'bcv-today',
      fetchedAt: '',
      points: cleanSnapshotPoints,
    };
  }

  const byDate = new Map<IsoDateString, number>();
  for (const point of cleanSnapshotPoints) {
    byDate.set(point.date, point.rateBs);
  }
  for (const point of liveSeries.points) {
    byDate.set(point.date, point.rateBs);
  }

  const mergedPoints = Array.from(byDate.entries())
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, rateBs]) => ({ date, rateBs }));

  return {
    ...liveSeries,
    points: mergedPoints,
  };
}

function resolveAutomaticDateRate(
  date: IsoDateString,
  effectiveSeries: BcvRateSeries | null,
  globalReferenceRateBs: number | null,
): number | null {
  if (isValidIsoDate(date)) {
    const lookup = lookupBcvRateForDate(effectiveSeries, date);
    if (
      lookup.rateBs !== null &&
      (lookup.status === 'exact' ||
        lookup.status === 'prior-business-day' ||
        lookup.status === 'latest-fallback')
    ) {
      return roundRate(lookup.rateBs);
    }
  }

  return globalReferenceRateBs !== null ? roundRate(globalReferenceRateBs) : null;
}

export function prepareLoadedSimulation(
  snapshot: SimulationSnapshot,
  liveBcvSeries: BcvRateSeries | null,
): PreparedLoadedSimulation {
  const snapshotBcvPoints = sortAndDeduplicateBcvPoints(snapshot.bcvRates.dateRates);
  const effectiveSeries = mergeBcvSeriesWithSnapshot(liveBcvSeries, snapshotBcvPoints);

  const fiscalParameters = cloneFiscalParameters(snapshot.fiscalParameters);
  const income = cloneIncomeStateDraft(snapshot.income);
  const deductions = cloneItemizedDeductionsDraft(snapshot.deductions);
  const adjustments = cloneTaxAdjustmentsDraft(snapshot.adjustments);

  if (
    !income.globalReferenceRate.isManualOverride &&
    isFinitePositiveNumber(snapshot.bcvRates.referenceRateBs)
  ) {
    const savedReferenceRate = roundRate(snapshot.bcvRates.referenceRateBs);
    const liveLatest = getLatestBcvRate(effectiveSeries);
    const liveLatestRateBs = liveLatest ? roundRate(liveLatest.rateBs) : null;

    if (liveLatestRateBs !== savedReferenceRate) {
      income.globalReferenceRate = {
        rateDraft: formatDraftNumber(savedReferenceRate),
        isManualOverride: true,
        lastValidRateBs: savedReferenceRate,
      };
    }
  }

  const resolvedGlobalRef = resolveGlobalReferenceRate(income.globalReferenceRate, effectiveSeries);
  const fallbackRates = snapshot.bcvRates.fallbackFieldRates;

  if (fallbackRates) {
    const savedLumpSumRate = fallbackRates.lumpSum;
    if (
      isFinitePositiveNumber(savedLumpSumRate) &&
      income.lumpSum.currency === 'USD' &&
      !income.lumpSum.isManualRate
    ) {
      const targetRate = roundRate(savedLumpSumRate);
      const automaticRate = resolveAutomaticDateRate(
        income.lumpSum.date,
        effectiveSeries,
        resolvedGlobalRef.rateBs,
      );
      if (automaticRate !== targetRate) {
        income.lumpSum = {
          ...income.lumpSum,
          rateDraft: formatDraftNumber(targetRate),
          isManualRate: true,
          lastValidManualRateBs: targetRate,
        };
      }
    }

    income.entries = income.entries.map((entry) => {
      const savedEntryRate = fallbackRates[`entry:${entry.id}`];
      if (
        !isFinitePositiveNumber(savedEntryRate) ||
        entry.currency !== 'USD' ||
        entry.isManualRate
      ) {
        return entry;
      }

      const targetRate = roundRate(savedEntryRate);
      const automaticRate = resolveAutomaticDateRate(
        entry.date,
        effectiveSeries,
        resolvedGlobalRef.rateBs,
      );
      if (automaticRate === targetRate) {
        return entry;
      }

      return {
        ...entry,
        rateDraft: formatDraftNumber(targetRate),
        isManualRate: true,
        lastValidManualRateBs: targetRate,
      };
    });

    for (const fieldKey of ITEMIZED_DEDUCTION_FIELD_KEYS) {
      const savedDeductionRate = fallbackRates[`deduction:${fieldKey}`];
      const field = deductions[fieldKey];
      if (
        !isFinitePositiveNumber(savedDeductionRate) ||
        field.currency !== 'USD' ||
        field.isManualRate
      ) {
        continue;
      }

      const targetRate = roundRate(savedDeductionRate);
      const automaticRate = resolveAutomaticDateRate(
        field.date,
        effectiveSeries,
        resolvedGlobalRef.rateBs,
      );
      if (automaticRate !== targetRate) {
        deductions[fieldKey] = {
          ...field,
          rateDraft: formatDraftNumber(targetRate),
          isManualRate: true,
          lastValidManualRateBs: targetRate,
        };
      }
    }
  }

  return {
    fiscalParameters,
    income,
    deductions,
    adjustments,
    snapshotBcvPoints,
  };
}

function validateGlobalReferenceRateState(raw: unknown): GlobalReferenceRateState | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    typeof raw.rateDraft !== 'string' ||
    typeof raw.isManualOverride !== 'boolean' ||
    !isPositiveOrNull(raw.lastValidRateBs)
  ) {
    return null;
  }
  return {
    rateDraft: raw.rateDraft,
    isManualOverride: raw.isManualOverride,
    lastValidRateBs: raw.lastValidRateBs === null ? null : roundRate(raw.lastValidRateBs),
  };
}

function validateLumpSumIncomeDraft(raw: unknown): LumpSumIncomeDraft | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    !isCurrencyCode(raw.currency) ||
    typeof raw.date !== 'string' ||
    typeof raw.amountDraft !== 'string' ||
    typeof raw.rateDraft !== 'string' ||
    typeof raw.isManualRate !== 'boolean' ||
    !isPositiveOrNull(raw.lastValidManualRateBs)
  ) {
    return null;
  }
  return {
    currency: raw.currency,
    date: raw.date,
    amountDraft: raw.amountDraft,
    rateDraft: raw.rateDraft,
    isManualRate: raw.isManualRate,
    lastValidManualRateBs:
      raw.lastValidManualRateBs === null ? null : roundRate(raw.lastValidManualRateBs),
  };
}

function validateIncomeEntryDraft(raw: unknown): IncomeEntryDraft | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    typeof raw.id !== 'string' ||
    raw.id.trim().length === 0 ||
    typeof raw.description !== 'string' ||
    typeof raw.date !== 'string' ||
    !isCurrencyCode(raw.currency) ||
    typeof raw.amountDraft !== 'string' ||
    typeof raw.rateDraft !== 'string' ||
    typeof raw.isManualRate !== 'boolean' ||
    !isPositiveOrNull(raw.lastValidManualRateBs)
  ) {
    return null;
  }

  return {
    id: raw.id,
    description: raw.description,
    date: raw.date,
    currency: raw.currency,
    amountDraft: raw.amountDraft,
    rateDraft: raw.rateDraft,
    isManualRate: raw.isManualRate,
    lastValidManualRateBs:
      raw.lastValidManualRateBs === null ? null : roundRate(raw.lastValidManualRateBs),
  };
}

function validateIncomeStateDraft(raw: unknown): IncomeStateDraft | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (!isIncomeEntryMode(raw.mode)) {
    return null;
  }

  const globalReferenceRate = validateGlobalReferenceRateState(raw.globalReferenceRate);
  const lumpSum = validateLumpSumIncomeDraft(raw.lumpSum);
  if (!globalReferenceRate || !lumpSum || !Array.isArray(raw.entries)) {
    return null;
  }

  const entries: IncomeEntryDraft[] = [];
  const seenIds = new Set<string>();
  for (const item of raw.entries) {
    const validated = validateIncomeEntryDraft(item);
    if (!validated || seenIds.has(validated.id)) {
      return null;
    }
    seenIds.add(validated.id);
    entries.push(validated);
  }

  return {
    mode: raw.mode,
    globalReferenceRate,
    lumpSum,
    entries,
  };
}

function validateDatedMonetaryDraft(raw: unknown): DatedMonetaryDraft | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    !isCurrencyCode(raw.currency) ||
    typeof raw.date !== 'string' ||
    typeof raw.amountDraft !== 'string' ||
    typeof raw.rateDraft !== 'string' ||
    typeof raw.isManualRate !== 'boolean' ||
    !isPositiveOrNull(raw.lastValidManualRateBs)
  ) {
    return null;
  }

  return {
    currency: raw.currency,
    date: raw.date,
    amountDraft: raw.amountDraft,
    rateDraft: raw.rateDraft,
    isManualRate: raw.isManualRate,
    lastValidManualRateBs:
      raw.lastValidManualRateBs === null ? null : roundRate(raw.lastValidManualRateBs),
  };
}

function validateItemizedDeductionsDraft(raw: unknown): ItemizedDeductionsDraft | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    !isDeductionRegimeSelection(raw.regimeSelection) ||
    !isHousingDeductionType(raw.housingType)
  ) {
    return null;
  }

  const education = validateDatedMonetaryDraft(raw.education);
  const hcmInsurance = validateDatedMonetaryDraft(raw.hcmInsurance);
  const medicalServices = validateDatedMonetaryDraft(raw.medicalServices);
  const mortgage = validateDatedMonetaryDraft(raw.mortgage);
  const rent = validateDatedMonetaryDraft(raw.rent);

  if (!education || !hcmInsurance || !medicalServices || !mortgage || !rent) {
    return null;
  }

  return {
    regimeSelection: raw.regimeSelection,
    education,
    hcmInsurance,
    medicalServices,
    housingType: raw.housingType,
    mortgage,
    rent,
  };
}

function validateMonetaryAdjustmentDraft(raw: unknown): MonetaryAdjustmentDraft | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    !isCurrencyCode(raw.currency) ||
    typeof raw.amountDraft !== 'string' ||
    typeof raw.rateDraft !== 'string' ||
    typeof raw.isManualRate !== 'boolean' ||
    !isPositiveOrNull(raw.lastValidManualRateBs)
  ) {
    return null;
  }

  return {
    currency: raw.currency,
    amountDraft: raw.amountDraft,
    rateDraft: raw.rateDraft,
    isManualRate: raw.isManualRate,
    lastValidManualRateBs:
      raw.lastValidManualRateBs === null ? null : roundRate(raw.lastValidManualRateBs),
  };
}

function validateGrossIncomeOverrideDraft(raw: unknown): GrossIncomeOverrideDraft | null {
  if (!isRecord(raw) || typeof raw.enabled !== 'boolean') {
    return null;
  }
  const base = validateMonetaryAdjustmentDraft(raw);
  if (!base) {
    return null;
  }
  return {
    enabled: raw.enabled,
    ...base,
  };
}

function validateTaxAdjustmentsDraft(raw: unknown): TaxAdjustmentsDraft | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (
    typeof raw.dependentCountDraft !== 'string' ||
    typeof raw.lastValidDependentCount !== 'number' ||
    !Number.isSafeInteger(raw.lastValidDependentCount) ||
    raw.lastValidDependentCount < MIN_DEPENDENTS ||
    raw.lastValidDependentCount > MAX_DEPENDENTS
  ) {
    return null;
  }

  const withholdings = validateMonetaryAdjustmentDraft(raw.withholdings);
  const advances = validateMonetaryAdjustmentDraft(raw.advances);
  const priorCredits = validateMonetaryAdjustmentDraft(raw.priorCredits);
  const grossIncomeOverride = validateGrossIncomeOverrideDraft(raw.grossIncomeOverride);

  if (!withholdings || !advances || !priorCredits || !grossIncomeOverride) {
    return null;
  }

  return {
    dependentCountDraft: raw.dependentCountDraft,
    lastValidDependentCount: raw.lastValidDependentCount,
    withholdings,
    advances,
    priorCredits,
    grossIncomeOverride,
  };
}

function validateSimulationBcvSnapshot(raw: unknown): SimulationBcvSnapshot | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (!isPositiveOrNull(raw.referenceRateBs)) {
    return null;
  }

  if (
    raw.referenceRateDate !== null &&
    (typeof raw.referenceRateDate !== 'string' || !isValidIsoDate(raw.referenceRateDate))
  ) {
    return null;
  }

  if (!Array.isArray(raw.dateRates)) {
    return null;
  }

  const points: BcvRatePoint[] = [];
  for (const item of raw.dateRates) {
    if (
      !isRecord(item) ||
      typeof item.date !== 'string' ||
      !isValidIsoDate(item.date) ||
      !isFinitePositiveNumber(item.rateBs)
    ) {
      return null;
    }
    points.push({ date: item.date, rateBs: roundRate(item.rateBs) });
  }

  let fallbackFieldRates: Record<string, number> | undefined;
  if (raw.fallbackFieldRates !== undefined) {
    if (!isRecord(raw.fallbackFieldRates)) {
      return null;
    }
    const validatedMap: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.fallbackFieldRates)) {
      if (key.trim().length === 0 || !isFinitePositiveNumber(value)) {
        return null;
      }
      validatedMap[key] = roundRate(value);
    }
    if (Object.keys(validatedMap).length > 0) {
      fallbackFieldRates = validatedMap;
    }
  }

  const result: SimulationBcvSnapshot = {
    referenceRateBs: raw.referenceRateBs === null ? null : roundRate(raw.referenceRateBs),
    referenceRateDate: raw.referenceRateDate,
    dateRates: sortAndDeduplicateBcvPoints(points),
  };

  if (fallbackFieldRates) {
    result.fallbackFieldRates = fallbackFieldRates;
  }

  return result;
}

function validateSavedSimulationSummary(raw: unknown): SavedSimulationSummary | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (
    typeof raw.fiscalYear !== 'number' ||
    !Number.isSafeInteger(raw.fiscalYear) ||
    !isFinitePositiveNumber(raw.utValueBs) ||
    !isFiniteNonNegativeNumber(raw.totalIncomeBs) ||
    !isFiniteNonNegativeNumber(raw.totalIncomeUt) ||
    !isNonNegativeOrNull(raw.totalIncomeUsd) ||
    !isDeductionRegime(raw.activeRegime) ||
    !isTaxOutcomeStatus(raw.outcome) ||
    !isFiniteNonNegativeNumber(raw.taxPayableBs) ||
    !isFiniteNonNegativeNumber(raw.taxCreditBs) ||
    !isNonNegativeOrNull(raw.finalBalanceUsd) ||
    !isFiniteNonNegativeNumber(raw.effectiveTaxRatePercent)
  ) {
    return null;
  }

  return {
    fiscalYear: raw.fiscalYear,
    utValueBs: raw.utValueBs,
    totalIncomeBs: raw.totalIncomeBs,
    totalIncomeUt: raw.totalIncomeUt,
    totalIncomeUsd: raw.totalIncomeUsd,
    activeRegime: raw.activeRegime,
    outcome: raw.outcome,
    taxPayableBs: raw.taxPayableBs,
    taxCreditBs: raw.taxCreditBs,
    finalBalanceUsd: raw.finalBalanceUsd,
    effectiveTaxRatePercent: raw.effectiveTaxRatePercent,
  };
}

function validateSavedSimulation(raw: unknown): SavedSimulation | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (
    typeof raw.id !== 'string' ||
    raw.id.trim().length === 0 ||
    typeof raw.name !== 'string' ||
    raw.name.trim().length === 0 ||
    !isIsoTimestamp(raw.createdAt) ||
    !isIsoTimestamp(raw.updatedAt)
  ) {
    return null;
  }

  const snapshot = migrateSimulationSnapshot(raw.snapshot);
  const summary = validateSavedSimulationSummary(raw.summary);
  if (!snapshot || !summary) {
    return null;
  }

  return {
    id: raw.id,
    name: sanitizeSimulationName(raw.name, formatDefaultSimulationName(summary.fiscalYear)),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    snapshot,
    summary,
  };
}

/**
 * Migration seam for persisted `SimulationSnapshot` payloads.
 * Currently supports `schemaVersion === 1`; unknown/future versions return `null`.
 */
export function migrateSimulationSnapshot(raw: unknown): SimulationSnapshot | null {
  if (!isRecord(raw) || typeof raw.schemaVersion !== 'number') {
    return null;
  }

  switch (raw.schemaVersion) {
    case SIMULATION_SCHEMA_VERSION:
      return validateSimulationSnapshot(raw);
    default:
      return null;
  }
}

export function validateSimulationSnapshot(raw: unknown): SimulationSnapshot | null {
  if (!isRecord(raw) || raw.schemaVersion !== SIMULATION_SCHEMA_VERSION) {
    return null;
  }

  if (!isValidFiscalParameters(raw.fiscalParameters)) {
    return null;
  }

  const income = validateIncomeStateDraft(raw.income);
  const deductions = validateItemizedDeductionsDraft(raw.deductions);
  const adjustments = validateTaxAdjustmentsDraft(raw.adjustments);
  const bcvRates = validateSimulationBcvSnapshot(raw.bcvRates);

  if (!income || !deductions || !adjustments || !bcvRates) {
    return null;
  }

  return {
    schemaVersion: SIMULATION_SCHEMA_VERSION,
    fiscalParameters: cloneFiscalParameters(raw.fiscalParameters),
    income,
    deductions,
    adjustments,
    bcvRates,
  };
}

export function parseDraftStorageEnvelope(
  rawJson: string,
): ParseStorageResult<DraftStorageEnvelope> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { status: 'corrupted', data: null };
  }

  if (!isRecord(parsed)) {
    return { status: 'corrupted', data: null };
  }

  if (
    typeof parsed.schemaVersion === 'number' &&
    parsed.schemaVersion !== SIMULATION_SCHEMA_VERSION
  ) {
    return { status: 'unsupported-version', data: null };
  }

  if (parsed.schemaVersion !== SIMULATION_SCHEMA_VERSION || !isIsoTimestamp(parsed.updatedAt)) {
    return { status: 'corrupted', data: null };
  }

  if (
    parsed.activeSimulationId !== null &&
    (typeof parsed.activeSimulationId !== 'string' || parsed.activeSimulationId.trim().length === 0)
  ) {
    return { status: 'corrupted', data: null };
  }

  if (
    parsed.activeSimulationName !== null &&
    (typeof parsed.activeSimulationName !== 'string' ||
      parsed.activeSimulationName.trim().length === 0)
  ) {
    return { status: 'corrupted', data: null };
  }

  if (
    isRecord(parsed.snapshot) &&
    typeof parsed.snapshot.schemaVersion === 'number' &&
    parsed.snapshot.schemaVersion !== SIMULATION_SCHEMA_VERSION
  ) {
    return { status: 'unsupported-version', data: null };
  }

  const snapshot = migrateSimulationSnapshot(parsed.snapshot);
  if (!snapshot) {
    return { status: 'corrupted', data: null };
  }

  return {
    status: 'ok',
    data: {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      updatedAt: parsed.updatedAt,
      activeSimulationId: parsed.activeSimulationId,
      activeSimulationName: parsed.activeSimulationName,
      snapshot,
    },
  };
}

export function parseHistoryStorageEnvelope(
  rawJson: string,
): ParseStorageResult<HistoryStorageEnvelope> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { status: 'corrupted', data: null };
  }

  if (!isRecord(parsed)) {
    return { status: 'corrupted', data: null };
  }

  if (
    typeof parsed.schemaVersion === 'number' &&
    parsed.schemaVersion !== SIMULATION_SCHEMA_VERSION
  ) {
    return { status: 'unsupported-version', data: null };
  }

  if (parsed.schemaVersion !== SIMULATION_SCHEMA_VERSION || !Array.isArray(parsed.items)) {
    return { status: 'corrupted', data: null };
  }

  const validItems: SavedSimulation[] = [];
  const seenIds = new Set<string>();
  let skippedCount = 0;

  for (const item of parsed.items) {
    const validated = validateSavedSimulation(item);
    if (!validated || seenIds.has(validated.id)) {
      skippedCount += 1;
      continue;
    }
    seenIds.add(validated.id);
    validItems.push(validated);
  }

  if (parsed.items.length > 0 && validItems.length === 0) {
    return { status: 'corrupted', data: null };
  }

  if (skippedCount > 0) {
    return {
      status: 'partial',
      data: {
        schemaVersion: SIMULATION_SCHEMA_VERSION,
        items: validItems,
      },
      skippedCount,
    };
  }

  return {
    status: 'ok',
    data: {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      items: validItems,
    },
  };
}

function getCaracasDateTimeParts(date: Date): {
  day: string;
  month: string;
  year: string;
  hour: string;
  minute: string;
} {
  const parts = caracasDateTimeFormatter.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes, fallback: string) =>
    parts.find((part) => part.type === type)?.value ?? fallback;

  return {
    day: pick('day', '01'),
    month: pick('month', '01'),
    year: pick('year', '2026'),
    hour: pick('hour', '00'),
    minute: pick('minute', '00'),
  };
}

export function formatDefaultSimulationName(fiscalYear: number, now: Date = new Date()): string {
  const safeDate = Number.isNaN(now.getTime()) ? new Date() : now;
  const { day, month, year, hour, minute } = getCaracasDateTimeParts(safeDate);
  return `Simulación ISLR ${fiscalYear} · ${day}/${month}/${year} ${hour}:${minute}`;
}

export function formatSavedTimestampEsVe(isoTimestamp: string): string {
  const timestampMs = Date.parse(isoTimestamp);
  if (!Number.isFinite(timestampMs)) {
    return isoTimestamp;
  }

  const { day, month, year, hour, minute } = getCaracasDateTimeParts(new Date(timestampMs));
  return `${day}/${month}/${year} · ${hour}:${minute}`;
}

export function sanitizeSimulationName(rawName: string, fallbackName: string): string {
  const collapsed = rawName.trim().replace(/\s+/g, ' ');
  const candidate = collapsed.length > 0 ? collapsed : fallbackName.trim().replace(/\s+/g, ' ');
  return candidate.slice(0, MAX_SIMULATION_NAME_LENGTH).trim();
}

export function createDuplicateSimulationName(
  sourceName: string,
  existingNames: readonly string[],
): string {
  const normalizedExisting = new Set(
    existingNames.map((name) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-VE')),
  );

  const cleanedSource = sourceName.trim().replace(/\s+/g, ' ');
  const strippedBase =
    cleanedSource.replace(/\s+\(copia(?:\s+\d+)?\)$/i, '').trim() || cleanedSource;

  const buildCandidate = (copyIndex: number): string => {
    const suffix = copyIndex === 1 ? ' (copia)' : ` (copia ${copyIndex})`;
    const maxBaseLength = Math.max(1, MAX_SIMULATION_NAME_LENGTH - suffix.length);
    const truncatedBase = strippedBase.slice(0, maxBaseLength).trimEnd();
    return `${truncatedBase}${suffix}`;
  };

  for (let copyIndex = 1; copyIndex <= MAX_SAVED_SIMULATIONS + 10; copyIndex += 1) {
    const candidate = buildCandidate(copyIndex);
    if (!normalizedExisting.has(candidate.toLocaleLowerCase('es-VE'))) {
      return candidate;
    }
  }

  return buildCandidate(existingNames.length + 1);
}
