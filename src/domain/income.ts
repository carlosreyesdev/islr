import {
  type BcvRateSeries,
  getCaracasTodayIsoDate,
  getLatestBcvRate,
  type IsoDateString,
  isValidIsoDate,
  lookupBcvRateForDate,
} from './bcv-rates';
import type { FiscalParameters } from './fiscal-parameters';
import {
  bsToUsd,
  bsToUt,
  parseLocaleNumber,
  roundBs,
  roundRate,
  roundUsd,
  usdToBs,
} from './numeric';

export type CurrencyCode = 'Bs' | 'USD';
export type IncomeEntryMode = 'lump-sum' | 'itemized';

export type AppliedRateSource =
  | 'not-applicable'
  | 'bcv-official'
  | 'bcv-prior-business-day'
  | 'bcv-latest-fallback'
  | 'reference-fallback'
  | 'manual'
  | 'missing';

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

function positiveRateOrNull(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  const rounded = roundRate(value);
  return rounded > 0 ? rounded : null;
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
    const parsed = parseLocaleNumber(state.rateDraft);
    const validManual = parsed !== null ? positiveRateOrNull(parsed) : null;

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
  const errors: IncomeEntryErrors = {};
  const trimmedDate = entry.date.trim();

  if (entry.currency === 'USD' || trimmedDate.length > 0) {
    if (!isValidIsoDate(trimmedDate)) {
      errors.date = 'Ingresa una fecha válida entre 1995 y 2100.';
    }
  }

  const trimmedAmount = entry.amountDraft.trim();
  let validAmount = 0;

  if (trimmedAmount.length === 0) {
    if (!context.allowEmptyAmount) {
      errors.amount = 'Ingresa un monto.';
    }
  } else {
    const parsedAmount = parseLocaleNumber(trimmedAmount);
    if (parsedAmount === null) {
      errors.amount = 'Ingresa un monto numérico válido.';
    } else if (parsedAmount < 0) {
      errors.amount = 'El monto no puede ser negativo.';
    } else {
      validAmount = parsedAmount;
    }
  }

  if (entry.currency === 'Bs') {
    const amountBs = roundBs(validAmount);
    const amountUt = bsToUt(amountBs, context.utValueBs);
    const isValid = !errors.date && !errors.amount && !errors.rate;

    return {
      id: entry.id,
      description: entry.description,
      date: trimmedDate,
      currency: 'Bs',
      originalAmount: amountBs,
      effectiveRateBs: null,
      rateEffectiveDate: null,
      suggestedBcvRateBs: null,
      suggestedBcvEffectiveDate: null,
      rateSource: 'not-applicable',
      amountBs,
      amountUt,
      errors,
      isValid,
    };
  }

  // USD entry
  const originalAmount = roundUsd(validAmount);
  const lookup =
    !errors.date && isValidIsoDate(trimmedDate)
      ? lookupBcvRateForDate(context.bcvSeries, trimmedDate)
      : null;
  const suggestedBcvRateBs =
    lookup && lookup.rateBs !== null ? positiveRateOrNull(lookup.rateBs) : null;
  const suggestedBcvEffectiveDate =
    suggestedBcvRateBs !== null && lookup ? lookup.effectiveDate : null;

  const safeGlobalReferenceRate = positiveRateOrNull(context.globalReferenceRateBs);

  let effectiveRateBs: number | null = null;
  let rateEffectiveDate: IsoDateString | null = null;
  let rateSource: AppliedRateSource = 'missing';

  if (entry.isManualRate) {
    const parsedRate = parseLocaleNumber(entry.rateDraft);
    const validManualRate = parsedRate !== null ? positiveRateOrNull(parsedRate) : null;
    rateSource = 'manual';
    rateEffectiveDate = null;

    if (validManualRate !== null) {
      effectiveRateBs = validManualRate;
    } else {
      errors.rate = 'La tasa de cambio debe ser mayor a 0.';
      effectiveRateBs =
        positiveRateOrNull(entry.lastValidManualRateBs) ??
        suggestedBcvRateBs ??
        safeGlobalReferenceRate ??
        null;
    }
  } else if (
    lookup &&
    suggestedBcvRateBs !== null &&
    (lookup.status === 'exact' ||
      lookup.status === 'prior-business-day' ||
      lookup.status === 'latest-fallback')
  ) {
    effectiveRateBs = suggestedBcvRateBs;
    rateEffectiveDate = suggestedBcvEffectiveDate;
    if (lookup.status === 'exact') {
      rateSource = 'bcv-official';
    } else if (lookup.status === 'prior-business-day') {
      rateSource = 'bcv-prior-business-day';
    } else {
      rateSource = 'bcv-latest-fallback';
    }
  } else if (safeGlobalReferenceRate !== null) {
    effectiveRateBs = safeGlobalReferenceRate;
    rateEffectiveDate = context.globalReferenceRateDate;
    rateSource = 'reference-fallback';
  } else {
    effectiveRateBs = null;
    rateEffectiveDate = null;
    rateSource = 'missing';
    errors.rate = 'Sin tasa BCV disponible. Ingresa una tasa manual.';
  }

  const amountBs = effectiveRateBs !== null ? usdToBs(validAmount, effectiveRateBs) : 0;
  const amountUt = bsToUt(amountBs, context.utValueBs);
  const isValid = !errors.date && !errors.amount && !errors.rate;

  return {
    id: entry.id,
    description: entry.description,
    date: trimmedDate,
    currency: 'USD',
    originalAmount,
    effectiveRateBs,
    rateEffectiveDate,
    suggestedBcvRateBs,
    suggestedBcvEffectiveDate,
    rateSource,
    amountBs,
    amountUt,
    errors,
    isValid,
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
