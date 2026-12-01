import {
  type BcvRateSeries,
  getCaracasTodayIsoDate,
  type IsoDateString,
  isValidIsoDate,
  lookupBcvRateForDate,
} from './bcv-rates';
import type { FiscalParameters } from './fiscal-parameters';
import type { AppliedRateSource, CurrencyCode } from './income';
import {
  calculateIslr,
  type DeductionRegime,
  type IslrCalculationResult,
  type TaxCreditsBreakdown,
} from './islr';
import {
  bsToUsd,
  bsToUt,
  parseLocaleNumber,
  roundBs,
  roundRate,
  roundUsd,
  roundUt,
  usdToBs,
  utToBs,
} from './numeric';

export type DeductionRegimeSelection = 'auto' | 'single' | 'itemized';
export type HousingDeductionType = 'none' | 'mortgage' | 'rent';
export type UncappedDeductionCategoryKey = 'education' | 'hcmInsurance' | 'medicalServices';
export type HousingDeductionCategoryKey = 'mortgage' | 'rent';
export type ItemizedDeductionFieldKey = UncappedDeductionCategoryKey | HousingDeductionCategoryKey;

export interface DatedMonetaryDraft {
  currency: CurrencyCode;
  date: IsoDateString;
  amountDraft: string;
  rateDraft: string;
  isManualRate: boolean;
  lastValidManualRateBs: number | null;
}

export interface ItemizedDeductionsDraft {
  regimeSelection: DeductionRegimeSelection;
  education: DatedMonetaryDraft;
  hcmInsurance: DatedMonetaryDraft;
  medicalServices: DatedMonetaryDraft;
  housingType: HousingDeductionType;
  mortgage: DatedMonetaryDraft;
  rent: DatedMonetaryDraft;
}

export interface DatedMonetaryErrors {
  date?: string;
  amount?: string;
  rate?: string;
}

export interface ResolvedDeductionField {
  currency: CurrencyCode;
  date: IsoDateString;
  originalAmount: number;
  effectiveRateBs: number | null;
  rateEffectiveDate: IsoDateString | null;
  suggestedBcvRateBs: number | null;
  suggestedBcvEffectiveDate: IsoDateString | null;
  rateSource: AppliedRateSource;
  amountBs: number;
  amountUt: number;
  errors: DatedMonetaryErrors;
  isValid: boolean;
}

export interface ResolvedHousingDeduction {
  type: HousingDeductionType;
  activeField: ResolvedDeductionField | null;
  capUt: number;
  capBs: number;
  enteredBs: number;
  enteredUt: number;
  allowedBs: number;
  allowedUt: number;
  excessBs: number;
  excessUt: number;
  isCapped: boolean;
}

export interface ResolvedItemizedDeductions {
  education: ResolvedDeductionField;
  hcmInsurance: ResolvedDeductionField;
  medicalServices: ResolvedDeductionField;
  housing: ResolvedHousingDeduction;
  totalEnteredBs: number;
  totalEnteredUt: number;
  totalAllowedBs: number;
  totalAllowedUt: number;
  totalEnteredUsd: number | null;
  totalAllowedUsd: number | null;
  hasAnyEnteredAmount: boolean;
  hasErrors: boolean;
}

export interface ItemizedDeductionsContext {
  bcvSeries: BcvRateSeries | null;
  fiscalParameters: FiscalParameters;
  globalReferenceRateBs: number | null;
  globalReferenceRateDate: IsoDateString | null;
}

export type ComparisonRecommendation = 'itemized' | 'single' | 'tie-zero-tax' | 'tie-equal-tax';

export interface DeductionComparisonInput {
  fiscalParameters: FiscalParameters;
  annualNetEnrichmentBs: number;
  annualGrossIncomeBs?: number | null;
  itemizedDeductions: ResolvedItemizedDeductions;
  regimeSelection: DeductionRegimeSelection;
  dependentCount: number;
  credits: TaxCreditsBreakdown;
  globalReferenceRateBs: number | null;
}

export interface DeductionComparisonResult {
  regimeSelection: DeductionRegimeSelection;
  activeRegime: DeductionRegime;
  optimalRegime: DeductionRegime;
  recommendation: ComparisonRecommendation;
  isTie: boolean;
  isSuboptimalManualSelection: boolean;
  singleResult: IslrCalculationResult;
  itemizedResult: IslrCalculationResult;
  activeResult: IslrCalculationResult;
  savingsBs: number;
  savingsUt: number;
  savingsUsd: number | null;
  manualSelectionPenaltyBs: number;
  manualSelectionPenaltyUt: number;
  manualSelectionPenaltyUsd: number | null;
  deductionDeltaUt: number;
  deductionDeltaBs: number;
}

function positiveRateOrNull(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  const rounded = roundRate(value);
  return rounded > 0 ? rounded : null;
}

function safeNonNegative(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return value;
}

export function createEmptyDatedMonetaryDraft(
  today?: IsoDateString,
  currency: CurrencyCode = 'Bs',
): DatedMonetaryDraft {
  const defaultDate = today && isValidIsoDate(today) ? today : getCaracasTodayIsoDate();

  return {
    currency,
    date: defaultDate,
    amountDraft: '',
    rateDraft: '',
    isManualRate: false,
    lastValidManualRateBs: null,
  };
}

export function createInitialItemizedDeductionsDraft(
  today?: IsoDateString,
): ItemizedDeductionsDraft {
  const defaultDate = today && isValidIsoDate(today) ? today : getCaracasTodayIsoDate();

  return {
    regimeSelection: 'auto',
    education: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
    hcmInsurance: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
    medicalServices: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
    housingType: 'none',
    mortgage: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
    rent: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
  };
}

/**
 * Resolves a single Art. 59 deduction field in Bs or USD using the same date-based
 * BCV lookup and manual override semantics as income entries (ADR-005 / ADR-007).
 */
export function resolveDeductionField(
  draft: DatedMonetaryDraft,
  context: ItemizedDeductionsContext,
): ResolvedDeductionField {
  const errors: DatedMonetaryErrors = {};
  const trimmedDate = draft.date.trim();
  const trimmedAmount = draft.amountDraft.trim();
  const utValueBs = context.fiscalParameters.utValueBs;

  let validAmount = 0;
  if (trimmedAmount.length > 0) {
    const parsedAmount = parseLocaleNumber(trimmedAmount);
    if (parsedAmount === null) {
      errors.amount = 'Ingresa un monto numérico válido.';
    } else if (parsedAmount < 0) {
      errors.amount = 'El monto no puede ser negativo.';
    } else {
      validAmount = parsedAmount;
    }
  }

  if (draft.currency === 'Bs') {
    const amountBs = roundBs(validAmount);
    const amountUt = bsToUt(amountBs, utValueBs);
    const isValid = !errors.date && !errors.amount && !errors.rate;

    return {
      currency: 'Bs',
      date: trimmedDate,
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

  // USD field: validate date and resolve BCV / reference / manual rate
  if (!isValidIsoDate(trimmedDate)) {
    errors.date = 'Ingresa una fecha válida entre 1995 y 2100.';
  }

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

  if (draft.isManualRate) {
    const parsedRate = parseLocaleNumber(draft.rateDraft);
    const validManualRate = parsedRate !== null ? positiveRateOrNull(parsedRate) : null;
    rateSource = 'manual';
    rateEffectiveDate = null;

    if (validManualRate !== null) {
      effectiveRateBs = validManualRate;
    } else {
      errors.rate = 'La tasa de cambio debe ser mayor a 0.';
      effectiveRateBs =
        positiveRateOrNull(draft.lastValidManualRateBs) ??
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
    if (validAmount > 0) {
      errors.rate = 'Sin tasa BCV disponible. Ingresa una tasa manual.';
    }
  }

  const amountBs = effectiveRateBs !== null ? usdToBs(validAmount, effectiveRateBs) : 0;
  const amountUt = bsToUt(amountBs, utValueBs);
  const isValid = !errors.date && !errors.amount && !errors.rate;

  return {
    currency: 'USD',
    date: trimmedDate,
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

/**
 * Resolves all Art. 59 itemized deductions, enforcing mutual exclusion between
 * primary residence mortgage interest and rent as well as configurable UT caps.
 */
export function resolveItemizedDeductions(
  draft: ItemizedDeductionsDraft,
  context: ItemizedDeductionsContext,
): ResolvedItemizedDeductions {
  const { fiscalParameters } = context;
  const utValueBs = safeNonNegative(fiscalParameters.utValueBs);
  const safeGlobalReferenceRate = positiveRateOrNull(context.globalReferenceRateBs);

  const education = resolveDeductionField(draft.education, context);
  const hcmInsurance = resolveDeductionField(draft.hcmInsurance, context);
  const medicalServices = resolveDeductionField(draft.medicalServices, context);

  let housing: ResolvedHousingDeduction;
  if (draft.housingType === 'none') {
    housing = {
      type: 'none',
      activeField: null,
      capUt: 0,
      capBs: 0,
      enteredBs: 0,
      enteredUt: 0,
      allowedBs: 0,
      allowedUt: 0,
      excessBs: 0,
      excessUt: 0,
      isCapped: false,
    };
  } else {
    const isMortgage = draft.housingType === 'mortgage';
    const activeField = resolveDeductionField(isMortgage ? draft.mortgage : draft.rent, context);
    const capUt = roundUt(
      safeNonNegative(
        isMortgage ? fiscalParameters.mortgageInterestCapUt : fiscalParameters.rentCapUt,
      ),
    );
    const capBs = utToBs(capUt, utValueBs);
    const enteredBs = activeField.amountBs;
    const enteredUt = activeField.amountUt;
    const isCapped = enteredUt > capUt || enteredBs > capBs;

    const allowedUt = isCapped ? capUt : enteredUt;
    const allowedBs = isCapped ? capBs : enteredBs;
    const excessUt = isCapped ? roundUt(Math.max(0, enteredUt - allowedUt)) : 0;
    const excessBs = isCapped ? roundBs(Math.max(0, enteredBs - allowedBs)) : 0;

    housing = {
      type: draft.housingType,
      activeField,
      capUt,
      capBs,
      enteredBs,
      enteredUt,
      allowedBs,
      allowedUt,
      excessBs,
      excessUt,
      isCapped,
    };
  }

  const totalEnteredBs = roundBs(
    education.amountBs + hcmInsurance.amountBs + medicalServices.amountBs + housing.enteredBs,
  );
  const totalAllowedBs = roundBs(
    education.amountBs + hcmInsurance.amountBs + medicalServices.amountBs + housing.allowedBs,
  );
  const totalEnteredUt = bsToUt(totalEnteredBs, utValueBs);
  const totalAllowedUt = bsToUt(totalAllowedBs, utValueBs);

  const totalEnteredUsd =
    safeGlobalReferenceRate !== null ? bsToUsd(totalEnteredBs, safeGlobalReferenceRate) : null;
  const totalAllowedUsd =
    safeGlobalReferenceRate !== null ? bsToUsd(totalAllowedBs, safeGlobalReferenceRate) : null;

  const hasAnyEnteredAmount = totalEnteredBs > 0;
  const hasErrors =
    !education.isValid ||
    !hcmInsurance.isValid ||
    !medicalServices.isValid ||
    (housing.activeField !== null && !housing.activeField.isValid);

  return {
    education,
    hcmInsurance,
    medicalServices,
    housing,
    totalEnteredBs,
    totalEnteredUt,
    totalAllowedBs,
    totalAllowedUt,
    totalEnteredUsd,
    totalAllowedUsd,
    hasAnyEnteredAmount,
    hasErrors,
  };
}

/**
 * Evaluates Single Deduction (Art. 60) vs. Itemized Deductions (Art. 59) through
 * the Tarifa N° 1 engine, classifying optimal regime, tie states, and exact savings.
 */
export function compareDeductionRegimes(
  input: DeductionComparisonInput,
): DeductionComparisonResult {
  const {
    fiscalParameters,
    annualNetEnrichmentBs,
    annualGrossIncomeBs,
    itemizedDeductions,
    regimeSelection,
    dependentCount,
    credits,
  } = input;

  const safeGlobalReferenceRate = positiveRateOrNull(input.globalReferenceRateBs);

  const singleResult = calculateIslr({
    fiscalParameters,
    annualNetEnrichmentBs,
    annualGrossIncomeBs,
    deduction: {
      regime: 'single',
      amountUt: fiscalParameters.singleDeductionUt,
    },
    dependentCount,
    credits,
    globalReferenceRateBs: safeGlobalReferenceRate,
  });

  const itemizedResult = calculateIslr({
    fiscalParameters,
    annualNetEnrichmentBs,
    annualGrossIncomeBs,
    deduction: {
      regime: 'itemized',
      amountUt: itemizedDeductions.totalAllowedUt,
      amountBs: itemizedDeductions.totalAllowedBs,
    },
    dependentCount,
    credits,
    globalReferenceRateBs: safeGlobalReferenceRate,
  });

  const singleTaxBs = singleResult.fiscalYearTaxBs;
  const itemizedTaxBs = itemizedResult.fiscalYearTaxBs;

  let recommendation: ComparisonRecommendation;
  let optimalRegime: DeductionRegime;
  let isTie: boolean;
  let savingsBs: number;
  let savingsUt: number;
  let savingsUsd: number | null;

  if (singleTaxBs === 0 && itemizedTaxBs === 0) {
    recommendation = 'tie-zero-tax';
    optimalRegime = 'single';
    isTie = true;
    savingsBs = 0;
    savingsUt = 0;
    savingsUsd = safeGlobalReferenceRate !== null ? 0 : null;
  } else if (itemizedTaxBs < singleTaxBs) {
    recommendation = 'itemized';
    optimalRegime = 'itemized';
    isTie = false;
    savingsBs = roundBs(singleTaxBs - itemizedTaxBs);
    savingsUt = roundUt(Math.max(0, singleResult.fiscalYearTaxUt - itemizedResult.fiscalYearTaxUt));
    savingsUsd =
      safeGlobalReferenceRate !== null ? bsToUsd(savingsBs, safeGlobalReferenceRate) : null;
  } else if (singleTaxBs < itemizedTaxBs) {
    recommendation = 'single';
    optimalRegime = 'single';
    isTie = false;
    savingsBs = roundBs(itemizedTaxBs - singleTaxBs);
    savingsUt = roundUt(Math.max(0, itemizedResult.fiscalYearTaxUt - singleResult.fiscalYearTaxUt));
    savingsUsd =
      safeGlobalReferenceRate !== null ? bsToUsd(savingsBs, safeGlobalReferenceRate) : null;
  } else {
    recommendation = 'tie-equal-tax';
    optimalRegime = 'single';
    isTie = true;
    savingsBs = 0;
    savingsUt = 0;
    savingsUsd = safeGlobalReferenceRate !== null ? 0 : null;
  }

  const activeRegime: DeductionRegime =
    regimeSelection === 'auto' ? optimalRegime : regimeSelection;
  const activeResult = activeRegime === 'itemized' ? itemizedResult : singleResult;

  const isSuboptimalManualSelection =
    !isTie && regimeSelection !== 'auto' && activeRegime !== optimalRegime;
  const manualSelectionPenaltyBs = isSuboptimalManualSelection ? savingsBs : 0;
  const manualSelectionPenaltyUt = isSuboptimalManualSelection ? savingsUt : 0;
  const manualSelectionPenaltyUsd = isSuboptimalManualSelection
    ? savingsUsd
    : safeGlobalReferenceRate !== null
      ? 0
      : null;

  const singleDeductionBs = utToBs(fiscalParameters.singleDeductionUt, fiscalParameters.utValueBs);
  const deductionDeltaUt = roundUt(
    itemizedDeductions.totalAllowedUt - fiscalParameters.singleDeductionUt,
  );
  const deductionDeltaBs = roundBs(itemizedDeductions.totalAllowedBs - singleDeductionBs);

  return {
    regimeSelection,
    activeRegime,
    optimalRegime,
    recommendation,
    isTie,
    isSuboptimalManualSelection,
    singleResult,
    itemizedResult,
    activeResult,
    savingsBs,
    savingsUt,
    savingsUsd,
    manualSelectionPenaltyBs,
    manualSelectionPenaltyUt,
    manualSelectionPenaltyUsd,
    deductionDeltaUt,
    deductionDeltaBs,
  };
}
