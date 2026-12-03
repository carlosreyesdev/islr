import {
  type BcvRateSeries,
  getCaracasTodayIsoDate,
  getLatestBcvRate,
  type IsoDateString,
  isValidIsoDate,
} from '../engine/bcv-rates';
import type { FiscalParameters } from '../engine/fiscal-parameters';
import {
  type AppliedRateSource,
  type CurrencyCode,
  resolveDatedMonetaryDraft,
} from '../engine/monetary';
import {
  bsToUsd,
  bsToUt,
  parsePositiveRate,
  positiveRateOrNull,
  roundBs,
  roundUsd,
} from '../engine/numeric';
import { formatDatedMonetaryErrorsEsVe } from './monetary-messages';

export type { AppliedRateSource, CurrencyCode };
export type IncomeEntryMode = 'lump-sum' | 'itemized';

export interface GlobalReferenceRateState {
  rateDraft: string;
  isManualOverride: boolean;
  lastValidRateBs: number | null;
}

export interface IncomeEntryDraft {
  id: string;
  description: string;
  date: IsoDateString;
  currency: CurrencyCode;
  amountDraft: string;
  rateDraft: string;
  isManualRate: boolean;
  lastValidManualRateBs: number | null;
}

export interface LumpSumIncomeDraft {
  currency: CurrencyCode;
  date: IsoDateString;
  amountDraft: string;
  rateDraft: string;
  isManualRate: boolean;
  lastValidManualRateBs: number | null;
}

export interface IncomeStateDraft {
  mode: IncomeEntryMode;
  globalReferenceRate: GlobalReferenceRateState;
  lumpSum: LumpSumIncomeDraft;
  entries: IncomeEntryDraft[];
}

export interface IncomeEntryErrors {
  date?: string;
  amount?: string;
  rate?: string;
}

export interface ResolvedIncomeEntry {
  id: string;
  description: string;
  date: IsoDateString;
  currency: CurrencyCode;
  originalAmount: number;
  effectiveRateBs: number | null;
  rateEffectiveDate: IsoDateString | null;
  suggestedBcvRateBs: number | null;
  suggestedBcvEffectiveDate: IsoDateString | null;
  rateSource: AppliedRateSource;
  amountBs: number;
  amountUt: number;
  errors: IncomeEntryErrors;
  isValid: boolean;
}

export interface ResolvedGlobalReferenceRate {
  rateBs: number | null;
  source: 'bcv-official' | 'manual' | 'missing';
  effectiveDate: IsoDateString | null;
  latestBcvRateBs: number | null;
  latestBcvDate: IsoDateString | null;
  error?: string;
}

export interface ConsolidatedIncomeSummary {
  mode: IncomeEntryMode;
  activeEntries: readonly ResolvedIncomeEntry[];
  totalIncomeBs: number;
  totalIncomeUt: number;
  referenceTotalUsd: number | null;
  globalReferenceRateBs: number | null;
  globalReferenceRateSource: 'bcv-official' | 'manual' | 'missing';
  globalReferenceRateDate: IsoDateString | null;
  globalReferenceRateError?: string;
  validEntryCount: number;
  invalidEntryCount: number;
  hasErrors: boolean;
  totalDirectBsEntriesBs: number;
  totalConvertedUsdEntriesBs: number;
  totalOriginalUsdAmount: number;
}

export interface CreateIncomeEntryOptions {
  id: string;
  date: IsoDateString;
  currency?: CurrencyCode;
  description?: string;
}

export interface ResolveIncomeEntryContext {
  bcvSeries: BcvRateSeries | null;
  utValueBs: number;
  globalReferenceRateBs: number | null;
  globalReferenceRateDate: IsoDateString | null;
  allowEmptyAmount?: boolean;
}

export interface ConsolidateIncomeOptions {
  allowEmptyLumpSum?: boolean;
}

export function createIncomeEntryDraft(options: CreateIncomeEntryOptions): IncomeEntryDraft {
  return {
    id: options.id,
    description: options.description ?? '',
    date: options.date,
    currency: options.currency ?? 'USD',
    amountDraft: '',
    rateDraft: '',
    isManualRate: false,
    lastValidManualRateBs: null,
  };
}

export function createInitialIncomeState(today?: IsoDateString): IncomeStateDraft {
  const defaultDate = today && isValidIsoDate(today) ? today : getCaracasTodayIsoDate();

  return {
    mode: 'lump-sum',
    globalReferenceRate: {
      rateDraft: '',
      isManualOverride: false,
      lastValidRateBs: null,
    },
    lumpSum: {
      currency: 'Bs',
      date: defaultDate,
      amountDraft: '',
      rateDraft: '',
      isManualRate: false,
      lastValidManualRateBs: null,
    },
    entries: [],
  };
}

export function resolveGlobalReferenceRate(
  state: GlobalReferenceRateState,
  bcvSeries: BcvRateSeries | null,
): ResolvedGlobalReferenceRate {
  const latestBcv = getLatestBcvRate(bcvSeries);
  const latestBcvRateBs = latestBcv ? positiveRateOrNull(latestBcv.rateBs) : null;
  const latestBcvDate = latestBcv && latestBcvRateBs !== null ? latestBcv.date : null;

  if (state.isManualOverride) {
    const validManual = parsePositiveRate(state.rateDraft);

    if (validManual !== null) {
      return {
        rateBs: validManual,
        source: 'manual',
        effectiveDate: null,
        latestBcvRateBs,
        latestBcvDate,
      };
    }

    const fallbackManual = positiveRateOrNull(state.lastValidRateBs);
    if (fallbackManual !== null) {
      return {
        rateBs: fallbackManual,
        source: 'manual',
        effectiveDate: null,
        latestBcvRateBs,
        latestBcvDate,
        error: 'La tasa de referencia debe ser mayor a 0.',
      };
    }

    if (latestBcvRateBs !== null) {
      return {
        rateBs: latestBcvRateBs,
        source: 'bcv-official',
        effectiveDate: latestBcvDate,
        latestBcvRateBs,
        latestBcvDate,
        error: 'La tasa de referencia debe ser mayor a 0.',
      };
    }

    return {
      rateBs: null,
      source: 'missing',
      effectiveDate: null,
      latestBcvRateBs,
      latestBcvDate,
      error: 'La tasa de referencia debe ser mayor a 0.',
    };
  }

  if (latestBcvRateBs !== null) {
    return {
      rateBs: latestBcvRateBs,
      source: 'bcv-official',
      effectiveDate: latestBcvDate,
      latestBcvRateBs,
      latestBcvDate,
    };
  }

  const storedFallback = positiveRateOrNull(state.lastValidRateBs);
  if (storedFallback !== null) {
    return {
      rateBs: storedFallback,
      source: 'manual',
      effectiveDate: null,
      latestBcvRateBs: null,
      latestBcvDate: null,
    };
  }

  return {
    rateBs: null,
    source: 'missing',
    effectiveDate: null,
    latestBcvRateBs: null,
    latestBcvDate: null,
  };
}

export function resolveIncomeEntry(
  entry: IncomeEntryDraft,
  context: ResolveIncomeEntryContext,
): ResolvedIncomeEntry {
  const core = resolveDatedMonetaryDraft(entry, {
    bcvSeries: context.bcvSeries,
    utValueBs: context.utValueBs,
    globalReferenceRateBs: context.globalReferenceRateBs,
    globalReferenceRateDate: context.globalReferenceRateDate,
    allowEmptyAmount: context.allowEmptyAmount,
    validateDateForBs: true,
    requireRateWhenZero: true,
  });

  return {
    id: entry.id,
    description: entry.description,
    date: core.date,
    currency: core.currency,
    originalAmount: core.originalAmount,
    effectiveRateBs: core.effectiveRateBs,
    rateEffectiveDate: core.rateEffectiveDate,
    suggestedBcvRateBs: core.suggestedBcvRateBs,
    suggestedBcvEffectiveDate: core.suggestedBcvEffectiveDate,
    rateSource: core.rateSource,
    amountBs: core.amountBs,
    amountUt: core.amountUt,
    errors: formatDatedMonetaryErrorsEsVe(core.errorCodes),
    isValid: core.isValid,
  };
}

export function consolidateIncome(
  state: IncomeStateDraft,
  bcvSeries: BcvRateSeries | null,
  fiscalParameters: FiscalParameters,
  options?: ConsolidateIncomeOptions,
): ConsolidatedIncomeSummary {
  const globalRef = resolveGlobalReferenceRate(state.globalReferenceRate, bcvSeries);
  const allowEmptyLumpSum = options?.allowEmptyLumpSum ?? true;

  const activeEntries: ResolvedIncomeEntry[] =
    state.mode === 'lump-sum'
      ? [
          resolveIncomeEntry(
            {
              id: 'lump-sum',
              description: 'Monto anual',
              date: state.lumpSum.date,
              currency: state.lumpSum.currency,
              amountDraft: state.lumpSum.amountDraft,
              rateDraft: state.lumpSum.rateDraft,
              isManualRate: state.lumpSum.isManualRate,
              lastValidManualRateBs: state.lumpSum.lastValidManualRateBs,
            },
            {
              bcvSeries,
              utValueBs: fiscalParameters.utValueBs,
              globalReferenceRateBs: globalRef.rateBs,
              globalReferenceRateDate: globalRef.effectiveDate,
              allowEmptyAmount: allowEmptyLumpSum,
            },
          ),
        ]
      : state.entries.map((entry) =>
          resolveIncomeEntry(entry, {
            bcvSeries,
            utValueBs: fiscalParameters.utValueBs,
            globalReferenceRateBs: globalRef.rateBs,
            globalReferenceRateDate: globalRef.effectiveDate,
            allowEmptyAmount: false,
          }),
        );

  let directBsSum = 0;
  let convertedUsdBsSum = 0;
  let originalUsdSum = 0;
  let validEntryCount = 0;
  let invalidEntryCount = 0;

  for (const entry of activeEntries) {
    if (entry.currency === 'Bs') {
      directBsSum += entry.amountBs;
    } else {
      convertedUsdBsSum += entry.amountBs;
      originalUsdSum += entry.originalAmount;
    }

    if (entry.isValid) {
      validEntryCount += 1;
    } else {
      invalidEntryCount += 1;
    }
  }

  const totalDirectBsEntriesBs = roundBs(directBsSum);
  const totalConvertedUsdEntriesBs = roundBs(convertedUsdBsSum);
  const totalOriginalUsdAmount = roundUsd(originalUsdSum);
  const totalIncomeBs = roundBs(totalDirectBsEntriesBs + totalConvertedUsdEntriesBs);
  const totalIncomeUt = bsToUt(totalIncomeBs, fiscalParameters.utValueBs);
  const referenceTotalUsd =
    globalRef.rateBs !== null ? bsToUsd(totalIncomeBs, globalRef.rateBs) : null;

  return {
    mode: state.mode,
    activeEntries,
    totalIncomeBs,
    totalIncomeUt,
    referenceTotalUsd,
    globalReferenceRateBs: globalRef.rateBs,
    globalReferenceRateSource: globalRef.source,
    globalReferenceRateDate: globalRef.effectiveDate,
    globalReferenceRateError: globalRef.error,
    validEntryCount,
    invalidEntryCount,
    hasErrors: invalidEntryCount > 0 || Boolean(globalRef.error),
    totalDirectBsEntriesBs,
    totalConvertedUsdEntriesBs,
    totalOriginalUsdAmount,
  };
}
