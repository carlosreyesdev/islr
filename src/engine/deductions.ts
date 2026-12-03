import type { FiscalParameters } from './fiscal-parameters';
import {
  calculateIslr,
  type DeductionRegime,
  type IslrCalculationResult,
  type TaxCreditsBreakdown,
} from './islr';
import {
  bsToUsd,
  bsToUt,
  positiveRateOrNull,
  roundBs,
  roundUt,
  safeNonNegative,
  utToBs,
} from './numeric';

export type DeductionRegimeSelection = 'auto' | 'single' | 'itemized';
export type HousingDeductionType = 'none' | 'mortgage' | 'rent';
export type UncappedDeductionCategoryKey = 'education' | 'hcmInsurance' | 'medicalServices';
export type HousingDeductionCategoryKey = 'mortgage' | 'rent';
export type ItemizedDeductionFieldKey = UncappedDeductionCategoryKey | HousingDeductionCategoryKey;

export interface ResolvedHousingTotals {
  type: HousingDeductionType;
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

export interface ItemizedDeductionAmountsBs {
  educationBs: number;
  hcmInsuranceBs: number;
  medicalServicesBs: number;
  housingType: HousingDeductionType;
  housingAmountBs: number;
}

export interface ItemizedDeductionTotals {
  housing: ResolvedHousingTotals;
  totalEnteredBs: number;
  totalEnteredUt: number;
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
  annualGrossIncomeBs?: number | null;
  itemizedDeductions: Pick<ItemizedDeductionTotals, 'totalAllowedUt' | 'totalAllowedBs'>;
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

/**
 * Evaluates Art. 59 primary residence housing deduction cap (mortgage interest or rent).
 */
export function evaluateHousingDeductionCap(
  housingType: HousingDeductionType,
  enteredBsInput: number,
  fiscalParameters: Pick<FiscalParameters, 'utValueBs' | 'mortgageInterestCapUt' | 'rentCapUt'>,
): ResolvedHousingTotals {
  if (housingType === 'none') {
    return {
      type: 'none',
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
  }

  const utValueBs = safeNonNegative(fiscalParameters.utValueBs);
  const enteredBs = roundBs(safeNonNegative(enteredBsInput));
  const enteredUt = bsToUt(enteredBs, utValueBs);
  const capUt = roundUt(
    safeNonNegative(
      housingType === 'mortgage'
        ? fiscalParameters.mortgageInterestCapUt
        : fiscalParameters.rentCapUt,
    ),
  );
  const capBs = utToBs(capUt, utValueBs);
  const isCapped = enteredUt > capUt || enteredBs > capBs;

  const allowedUt = isCapped ? capUt : enteredUt;
  const allowedBs = isCapped ? capBs : enteredBs;
  const excessUt = isCapped ? roundUt(Math.max(0, enteredUt - allowedUt)) : 0;
  const excessBs = isCapped ? roundBs(Math.max(0, enteredBs - allowedBs)) : 0;

  return {
    type: housingType,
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

/**
 * Aggregates Art. 59 itemized deductions from pure Bs amounts, applying housing caps.
 */
export function evaluateItemizedDeductionTotals(
  amounts: ItemizedDeductionAmountsBs,
  fiscalParameters: Pick<FiscalParameters, 'utValueBs' | 'mortgageInterestCapUt' | 'rentCapUt'>,
  globalReferenceRateBs: number | null,
): ItemizedDeductionTotals {
  const utValueBs = safeNonNegative(fiscalParameters.utValueBs);
  const safeGlobalReferenceRate = positiveRateOrNull(globalReferenceRateBs);

  const educationBs = roundBs(safeNonNegative(amounts.educationBs));
  const hcmInsuranceBs = roundBs(safeNonNegative(amounts.hcmInsuranceBs));
  const medicalServicesBs = roundBs(safeNonNegative(amounts.medicalServicesBs));
  const housing = evaluateHousingDeductionCap(
    amounts.housingType,
    amounts.housingAmountBs,
    fiscalParameters,
  );

  const totalEnteredBs = roundBs(
    educationBs + hcmInsuranceBs + medicalServicesBs + housing.enteredBs,
  );
  const totalAllowedBs = roundBs(
    educationBs + hcmInsuranceBs + medicalServicesBs + housing.allowedBs,
  );
  const totalEnteredUt = bsToUt(totalEnteredBs, utValueBs);
  const totalAllowedUt = bsToUt(totalAllowedBs, utValueBs);

  const totalEnteredUsd =
    safeGlobalReferenceRate !== null ? bsToUsd(totalEnteredBs, safeGlobalReferenceRate) : null;
  const totalAllowedUsd =
    safeGlobalReferenceRate !== null ? bsToUsd(totalAllowedBs, safeGlobalReferenceRate) : null;

  return {
    housing,
    totalEnteredBs,
    totalEnteredUt,
    totalAllowedBs,
    totalAllowedUt,
    totalEnteredUsd,
    totalAllowedUsd,
    hasAnyEnteredAmount: totalEnteredBs > 0,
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
