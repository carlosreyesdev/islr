import type { FiscalParameters } from './fiscal-parameters.js';
import {
  calculateIslr,
  type DeductionRegime,
  type IslrCalculationResult,
  type TaxCreditsBreakdown,
} from './islr.js';
import {
  bsToUsd,
  bsToUt,
  positiveRateOrNull,
  roundBs,
  roundUt,
  safeNonNegative,
  utToBs,
} from './numeric.js';

export type DeductionRegimeSelection = 'auto' | 'single' | 'itemized';
export type HousingDeductionType = 'none' | 'mortgage' | 'rent';
export type ItemizedDeductionCategoryKey = 'education' | 'health' | 'housing' | 'food' | 'clothing';

export interface ResolvedDeductionCategoryTotals {
  enteredBs: number;
  enteredUt: number;
  capUt: number;
  capBs: number;
  allowedBs: number;
  allowedUt: number;
  excessBs: number;
  excessUt: number;
  isCapped: boolean;
}

export interface ResolvedHousingTotals extends ResolvedDeductionCategoryTotals {
  type: HousingDeductionType;
}

export interface ItemizedDeductionAmountsBs {
  educationBs: number;
  healthBs: number;
  /** Certified catastrophic, rare, orphan or highly complex disease expenses present (Art. 57 num. 2). */
  catastrophicHealth: boolean;
  housingType: HousingDeductionType;
  housingAmountBs: number;
  foodBs: number;
  clothingBs: number;
}

export interface ItemizedDeductionTotals {
  education: ResolvedDeductionCategoryTotals;
  health: ResolvedDeductionCategoryTotals;
  housing: ResolvedHousingTotals;
  food: ResolvedDeductionCategoryTotals;
  clothing: ResolvedDeductionCategoryTotals;
  catastrophicHealth: boolean;

  totalEnteredBs: number;
  totalEnteredUt: number;

  /** Sum of individually capped categories, before the Art. 57 global joint limit. */
  totalAllowedByCategoryBs: number;
  totalAllowedByCategoryUt: number;

  /** Lesser of the statutory global cap and 50% (or configured %) of gross taxable income. */
  globalCapUt: number;
  globalCapBs: number;
  statutoryGlobalCapUt: number;
  statutoryGlobalCapBs: number;
  grossIncomeGlobalCapBs: number;
  isGlobalCapLimitedByGrossIncome: boolean;

  globalCapApplied: boolean;
  globalExcessBs: number;
  globalExcessUt: number;

  totalAllowedBs: number;
  totalAllowedUt: number;
  totalEnteredUsd: number | null;
  totalAllowedUsd: number | null;
  hasAnyEnteredAmount: boolean;
}

export type ComparisonRecommendation = 'itemized' | 'single' | 'tie-zero-tax' | 'tie-equal-tax';

export interface DeductionComparisonInput {
  fiscalParameters: FiscalParameters;
  annualNetEnrichmentBs: number;
  itemizedDeductions: Pick<ItemizedDeductionTotals, 'totalAllowedUt' | 'totalAllowedBs'>;
  regimeSelection: DeductionRegimeSelection;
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
}

function emptyCategoryTotals(): ResolvedDeductionCategoryTotals {
  return {
    enteredBs: 0,
    enteredUt: 0,
    capUt: 0,
    capBs: 0,
    allowedBs: 0,
    allowedUt: 0,
    excessBs: 0,
    excessUt: 0,
    isCapped: false,
  };
}

function resolveCappedCategory(
  enteredBsInput: number,
  capUtInput: number,
  utValueBsInput: number,
): ResolvedDeductionCategoryTotals {
  const utValueBs = safeNonNegative(utValueBsInput);
  const enteredBs = roundBs(safeNonNegative(enteredBsInput));
  const enteredUt = bsToUt(enteredBs, utValueBs);
  const capUt = roundUt(safeNonNegative(capUtInput));
  const capBs = utToBs(capUt, utValueBs);
  const isCapped = enteredUt > capUt || enteredBs > capBs;

  const allowedUt = isCapped ? capUt : enteredUt;
  const allowedBs = isCapped ? capBs : enteredBs;
  const excessUt = isCapped ? roundUt(Math.max(0, enteredUt - allowedUt)) : 0;
  const excessBs = isCapped ? roundBs(Math.max(0, enteredBs - allowedBs)) : 0;

  return {
    enteredBs,
    enteredUt,
    capUt,
    capBs,
    allowedBs,
    allowedUt,
    excessBs,
    excessUt,
    isCapped,
  };
}

/**
 * Evaluates the Art. 57 housing deduction cap (mortgage interest or rent + condominium).
 */
export function evaluateHousingDeductionCap(
  housingType: HousingDeductionType,
  enteredBsInput: number,
  fiscalParameters: Pick<FiscalParameters, 'utValueBs' | 'housingCapUt'>,
): ResolvedHousingTotals {
  if (housingType === 'none') {
    return { type: 'none', ...emptyCategoryTotals() };
  }

  return {
    type: housingType,
    ...resolveCappedCategory(
      enteredBsInput,
      fiscalParameters.housingCapUt,
      fiscalParameters.utValueBs,
    ),
  };
}

/**
 * Aggregates Art. 57 detailed deductions from pure Bs amounts, applying individual caps,
 * the global joint cap (50% of gross taxable income or statutory multiple), and the
 * catastrophic-disease regime.
 */
export function evaluateItemizedDeductionTotals(
  amounts: ItemizedDeductionAmountsBs,
  fiscalParameters: Pick<
    FiscalParameters,
    | 'utValueBs'
    | 'educationCapUt'
    | 'healthCapUt'
    | 'catastrophicHealthCapUt'
    | 'housingCapUt'
    | 'foodCapUt'
    | 'clothingCapUt'
    | 'globalDeductionCapUt'
    | 'globalCatastrophicDeductionCapUt'
    | 'globalDeductionGrossIncomeCapPercent'
  >,
  annualGrossIncomeBs: number,
  globalReferenceRateBs: number | null,
): ItemizedDeductionTotals {
  const utValueBs = safeNonNegative(fiscalParameters.utValueBs);
  const safeGlobalReferenceRate = positiveRateOrNull(globalReferenceRateBs);
  const catastrophicHealth = Boolean(amounts.catastrophicHealth);

  const education = resolveCappedCategory(
    amounts.educationBs,
    fiscalParameters.educationCapUt,
    utValueBs,
  );
  const health = resolveCappedCategory(
    amounts.healthBs,
    catastrophicHealth ? fiscalParameters.catastrophicHealthCapUt : fiscalParameters.healthCapUt,
    utValueBs,
  );
  const housing = evaluateHousingDeductionCap(
    amounts.housingType,
    amounts.housingAmountBs,
    fiscalParameters,
  );
  const food = resolveCappedCategory(amounts.foodBs, fiscalParameters.foodCapUt, utValueBs);
  const clothing = resolveCappedCategory(
    amounts.clothingBs,
    fiscalParameters.clothingCapUt,
    utValueBs,
  );

  const categories = [education, health, housing, food, clothing] as const;

  const totalEnteredBs = roundBs(categories.reduce((sum, item) => sum + item.enteredBs, 0));
  const totalEnteredUt = bsToUt(totalEnteredBs, utValueBs);
  const totalAllowedByCategoryBs = roundBs(
    categories.reduce((sum, item) => sum + item.allowedBs, 0),
  );
  const totalAllowedByCategoryUt = roundUt(
    categories.reduce((sum, item) => sum + item.allowedUt, 0),
  );

  const statutoryGlobalCapUt = roundUt(
    safeNonNegative(
      catastrophicHealth
        ? fiscalParameters.globalCatastrophicDeductionCapUt
        : fiscalParameters.globalDeductionCapUt,
    ),
  );
  const statutoryGlobalCapBs = utToBs(statutoryGlobalCapUt, utValueBs);

  const grossIncomeBs = roundBs(safeNonNegative(annualGrossIncomeBs));
  const grossIncomeCapPercent =
    safeNonNegative(fiscalParameters.globalDeductionGrossIncomeCapPercent) / 100;
  const grossIncomeGlobalCapBs = roundBs(grossIncomeBs * grossIncomeCapPercent);

  const isGlobalCapLimitedByGrossIncome = grossIncomeGlobalCapBs < statutoryGlobalCapBs;
  const globalCapBs = isGlobalCapLimitedByGrossIncome
    ? grossIncomeGlobalCapBs
    : statutoryGlobalCapBs;
  const globalCapUt = isGlobalCapLimitedByGrossIncome
    ? bsToUt(globalCapBs, utValueBs)
    : statutoryGlobalCapUt;

  const globalCapApplied =
    totalAllowedByCategoryUt > globalCapUt || totalAllowedByCategoryBs > globalCapBs;
  const totalAllowedUt = globalCapApplied ? globalCapUt : totalAllowedByCategoryUt;
  const totalAllowedBs = globalCapApplied ? globalCapBs : totalAllowedByCategoryBs;
  const globalExcessUt = globalCapApplied
    ? roundUt(Math.max(0, totalAllowedByCategoryUt - totalAllowedUt))
    : 0;
  const globalExcessBs = globalCapApplied
    ? roundBs(Math.max(0, totalAllowedByCategoryBs - totalAllowedBs))
    : 0;

  const totalEnteredUsd =
    safeGlobalReferenceRate !== null ? bsToUsd(totalEnteredBs, safeGlobalReferenceRate) : null;
  const totalAllowedUsd =
    safeGlobalReferenceRate !== null ? bsToUsd(totalAllowedBs, safeGlobalReferenceRate) : null;

  return {
    education,
    health,
    housing,
    food,
    clothing,
    catastrophicHealth,

    totalEnteredBs,
    totalEnteredUt,

    totalAllowedByCategoryBs,
    totalAllowedByCategoryUt,

    globalCapUt,
    globalCapBs,
    statutoryGlobalCapUt,
    statutoryGlobalCapBs,
    grossIncomeGlobalCapBs,
    isGlobalCapLimitedByGrossIncome,

    globalCapApplied,
    globalExcessBs,
    globalExcessUt,

    totalAllowedBs,
    totalAllowedUt,
    totalEnteredUsd,
    totalAllowedUsd,
    hasAnyEnteredAmount: totalEnteredBs > 0,
  };
}

/**
 * Evaluates Single Deduction (Art. 58 — via 0% first bracket) vs. Detailed Deductions
 * (Art. 57) through Tarifa N° 1, classifying optimal regime, tie states, and exact savings.
 */
export function compareDeductionRegimes(
  input: DeductionComparisonInput,
): DeductionComparisonResult {
  const { fiscalParameters, annualNetEnrichmentBs, itemizedDeductions, regimeSelection, credits } =
    input;

  const safeGlobalReferenceRate = positiveRateOrNull(input.globalReferenceRateBs);

  const singleResult = calculateIslr({
    fiscalParameters,
    annualNetEnrichmentBs,
    deduction: {
      regime: 'single',
      amountUt: 0,
    },
    credits,
    globalReferenceRateBs: safeGlobalReferenceRate,
  });

  const itemizedResult = calculateIslr({
    fiscalParameters,
    annualNetEnrichmentBs,
    deduction: {
      regime: 'itemized',
      amountUt: itemizedDeductions.totalAllowedUt,
      amountBs: itemizedDeductions.totalAllowedBs,
    },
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
  };
}
