import type { FiscalParameters, TaxBracket } from './fiscal-parameters';
import {
  bsToUt,
  roundBs,
  roundTo,
  roundUt,
  safeNonNegative,
  safePositiveOrNull,
  toReferenceUsd,
  utToBs,
} from './numeric';

export const MIN_DEPENDENTS = 0;
export const MAX_DEPENDENTS = 50;

export type DeductionRegime = 'single' | 'itemized';

export interface AppliedDeductionInput {
  regime: DeductionRegime;
  amountUt: number;
  /** Optional exact Bs amount (used by itemized deductions); falls back to utToBs(amountUt, utValueBs) */
  amountBs?: number;
}

export interface TaxCreditsBreakdown {
  withholdingsBs: number;
  advancesBs: number;
  priorCreditsBs: number;
}

export interface IslrCalculationInput {
  fiscalParameters: FiscalParameters;
  annualNetEnrichmentBs: number;
  /** Optional Art. 77 gross income override in Bs; defaults to annualNetEnrichmentBs */
  annualGrossIncomeBs?: number | null;
  /** Optional regime-agnostic deduction; defaults to single deduction (fiscalParameters.singleDeductionUt) */
  deduction?: AppliedDeductionInput;
  dependentCount: number;
  credits: TaxCreditsBreakdown;
  globalReferenceRateBs: number | null;
}

export type FilingObligationReason =
  | 'no-income'
  | 'below-threshold'
  | 'mandatory-net'
  | 'mandatory-gross'
  | 'mandatory-both';

export interface FilingObligationStatus {
  isMandatory: boolean;
  reason: FilingObligationReason;
  exceedsNetThreshold: boolean;
  exceedsGrossThreshold: boolean;
  netThresholdUt: number;
  grossThresholdUt: number;
  annualNetEnrichmentUt: number;
  annualGrossIncomeUt: number;
}

export type TaxOutcomeStatus = 'tax-payable' | 'tax-credit' | 'zero';

export interface TaxRebatesSummary {
  dependentCount: number;
  personalRebateUt: number;
  personalRebateBs: number;
  dependentRebateUt: number;
  dependentRebateBs: number;
  totalRebatesUt: number;
  totalRebatesBs: number;
}

export interface IslrCalculationResult {
  fiscalYear: number;
  utValueBs: number;
  globalReferenceRateBs: number | null;

  // Step 1: Income / Enrichment
  annualNetEnrichmentBs: number;
  annualNetEnrichmentUt: number;
  annualNetEnrichmentUsd: number | null;
  annualGrossIncomeBs: number;
  annualGrossIncomeUt: number;
  filingObligation: FilingObligationStatus;

  // Step 2: Deduction (single or itemized)
  deductionRegime: DeductionRegime;
  configuredDeductionUt: number;
  configuredDeductionBs: number;
  appliedDeductionUt: number;
  appliedDeductionBs: number;

  // Step 3: Taxable Net Enrichment
  taxableEnrichmentUt: number;
  taxableEnrichmentBs: number;
  taxableEnrichmentUsd: number | null;

  // Step 4: Tarifa N° 1 Progressive Calculation
  matchedBracket: TaxBracket | null;
  marginalRatePercent: number;
  remainingUtToNextBracket: number | null;
  taxPerTariffUt: number;
  taxPerTariffBs: number;
  taxPerTariffUsd: number | null;

  // Step 5: Tax Rebates (Art. 61 — never create refundable credit)
  dependentCount: number;
  personalRebateUt: number;
  personalRebateBs: number;
  dependentRebateUt: number;
  dependentRebateBs: number;
  totalRebatesUt: number;
  totalRebatesBs: number;
  appliedRebatesUt: number;
  appliedRebatesBs: number;
  unusedRebatesUt: number;

  // Step 6: Fiscal Year Tax (Impuesto del Ejercicio, floored at 0)
  fiscalYearTaxUt: number;
  fiscalYearTaxBs: number;
  fiscalYearTaxUsd: number | null;
  effectiveRatePercent: number;

  // Step 7: Withholdings, Advances & Prior Fiscal Credits
  withholdingsBs: number;
  advancesBs: number;
  priorCreditsBs: number;
  totalCreditsBs: number;
  totalCreditsUt: number;
  totalCreditsUsd: number | null;

  // Step 8: Final Outcome (reconciled in Bs, expressed in Bs, UT, and reference USD)
  outcome: TaxOutcomeStatus;
  creditsCoveredTax: boolean;
  signedBalanceBs: number; // > 0 tax payable, < 0 tax credit, 0 settled
  taxPayableBs: number;
  taxPayableUt: number;
  taxPayableUsd: number | null;
  taxCreditBs: number;
  taxCreditUt: number;
  taxCreditUsd: number | null;
}

export function clampDependentCount(value: number): number {
  if (!Number.isFinite(value)) {
    return MIN_DEPENDENTS;
  }
  return Math.min(MAX_DEPENDENTS, Math.max(MIN_DEPENDENTS, Math.trunc(value)));
}

/**
 * Computes Art. 61 personal + dependent tax rebates in UT and Bs.
 * Single source of truth shared between the ISLR engine and presentation consumers.
 */
export function computeTaxRebates(
  fiscalParameters: Pick<FiscalParameters, 'utValueBs' | 'personalRebateUt' | 'dependentRebateUt'>,
  dependentCountInput: number,
): TaxRebatesSummary {
  const utValueBs = safeNonNegative(fiscalParameters.utValueBs);
  const dependentCount = clampDependentCount(dependentCountInput);

  const personalRebateUt = roundUt(safeNonNegative(fiscalParameters.personalRebateUt));
  const dependentRebateUt = roundUt(
    dependentCount * safeNonNegative(fiscalParameters.dependentRebateUt),
  );
  const totalRebatesUt = roundUt(personalRebateUt + dependentRebateUt);

  return {
    dependentCount,
    personalRebateUt,
    personalRebateBs: utToBs(personalRebateUt, utValueBs),
    dependentRebateUt,
    dependentRebateBs: utToBs(dependentRebateUt, utValueBs),
    totalRebatesUt,
    totalRebatesBs: utToBs(totalRebatesUt, utValueBs),
  };
}

/**
 * Matches the active Tarifa N° 1 progressive bracket (Art. 50 Venezuelan ISLR Law).
 * Uses half-open legal intervals `(lowerBoundUt, upperBoundUt]` and open top bracket `(lowerBoundUt, +∞)`.
 */
export function matchTarifa1Bracket(
  taxableEnrichmentUt: number,
  brackets: readonly TaxBracket[],
): TaxBracket | null {
  if (!Number.isFinite(taxableEnrichmentUt) || taxableEnrichmentUt <= 0 || brackets.length === 0) {
    return null;
  }

  for (const bracket of brackets) {
    if (bracket.upperBoundUt === null || taxableEnrichmentUt <= bracket.upperBoundUt) {
      return bracket;
    }
  }

  return brackets[brackets.length - 1] ?? null;
}

/**
 * Evaluates Art. 77 mandatory filing obligation:
 * Resident individuals must file if annual net enrichment > netThresholdUt (default 1,000 UT)
 * OR annual gross income > grossThresholdUt (default 1,500 UT).
 */
export function evaluateFilingObligation(
  annualNetEnrichmentUt: number,
  annualGrossIncomeUt: number,
  netThresholdUt: number,
  grossThresholdUt: number,
): FilingObligationStatus {
  const safeNetUt = roundUt(safeNonNegative(annualNetEnrichmentUt));
  const safeGrossUt = roundUt(safeNonNegative(annualGrossIncomeUt));
  const safeNetThresholdUt = roundUt(safeNonNegative(netThresholdUt));
  const safeGrossThresholdUt = roundUt(safeNonNegative(grossThresholdUt));

  const exceedsNetThreshold = safeNetUt > safeNetThresholdUt;
  const exceedsGrossThreshold = safeGrossUt > safeGrossThresholdUt;
  const isMandatory = exceedsNetThreshold || exceedsGrossThreshold;

  let reason: FilingObligationReason;
  if (safeNetUt <= 0 && safeGrossUt <= 0) {
    reason = 'no-income';
  } else if (exceedsNetThreshold && exceedsGrossThreshold) {
    reason = 'mandatory-both';
  } else if (exceedsNetThreshold) {
    reason = 'mandatory-net';
  } else if (exceedsGrossThreshold) {
    reason = 'mandatory-gross';
  } else {
    reason = 'below-threshold';
  }

  return {
    isMandatory,
    reason,
    exceedsNetThreshold,
    exceedsGrossThreshold,
    netThresholdUt: safeNetThresholdUt,
    grossThresholdUt: safeGrossThresholdUt,
    annualNetEnrichmentUt: safeNetUt,
    annualGrossIncomeUt: safeGrossUt,
  };
}

/**
 * Pure Venezuelan Resident Individual Annual Definitive ISLR calculation engine (Tarifa N° 1).
 * Operates in UT through Impuesto del Ejercicio (floored at 0) and reconciles the final
 * payable/credit balance in Bolívares (Bs) to avoid round-trip rounding artifacts.
 */
export function calculateIslr(input: IslrCalculationInput): IslrCalculationResult {
  const { fiscalParameters } = input;
  const utValueBs = safeNonNegative(fiscalParameters.utValueBs);
  const globalReferenceRateBs = safePositiveOrNull(input.globalReferenceRateBs);

  // Step 1: Annual Net Enrichment & Gross Income
  const annualNetEnrichmentBs = roundBs(safeNonNegative(input.annualNetEnrichmentBs));
  const annualNetEnrichmentUt = bsToUt(annualNetEnrichmentBs, utValueBs);
  const annualNetEnrichmentUsd = toReferenceUsd(annualNetEnrichmentBs, globalReferenceRateBs);

  const annualGrossIncomeBs =
    input.annualGrossIncomeBs != null
      ? roundBs(safeNonNegative(input.annualGrossIncomeBs))
      : annualNetEnrichmentBs;
  const annualGrossIncomeUt = bsToUt(annualGrossIncomeBs, utValueBs);

  const filingObligation = evaluateFilingObligation(
    annualNetEnrichmentUt,
    annualGrossIncomeUt,
    fiscalParameters.filingThresholdNetUt,
    fiscalParameters.filingThresholdGrossUt,
  );

  // Step 2: Deduction (Single by default; itemized-ready)
  const deductionRegime: DeductionRegime = input.deduction?.regime ?? 'single';
  const configuredDeductionUt = roundUt(
    safeNonNegative(
      input.deduction ? input.deduction.amountUt : fiscalParameters.singleDeductionUt,
    ),
  );
  const configuredDeductionBs =
    input.deduction?.amountBs != null
      ? roundBs(safeNonNegative(input.deduction.amountBs))
      : utToBs(configuredDeductionUt, utValueBs);

  const appliedDeductionUt = roundUt(Math.min(annualNetEnrichmentUt, configuredDeductionUt));
  const appliedDeductionBs =
    annualNetEnrichmentUt <= configuredDeductionUt
      ? annualNetEnrichmentBs
      : Math.min(annualNetEnrichmentBs, configuredDeductionBs);

  // Step 3: Taxable Net Enrichment (floored at 0)
  const taxableEnrichmentUt = roundUt(Math.max(0, annualNetEnrichmentUt - configuredDeductionUt));
  const taxableEnrichmentBs = utToBs(taxableEnrichmentUt, utValueBs);
  const taxableEnrichmentUsd = toReferenceUsd(taxableEnrichmentBs, globalReferenceRateBs);

  // Step 4: Tarifa N° 1 Progressive Tax
  const matchedBracket = matchTarifa1Bracket(taxableEnrichmentUt, fiscalParameters.brackets);
  let taxPerTariffUt = 0;
  let marginalRatePercent = 0;
  let remainingUtToNextBracket: number | null = null;

  if (matchedBracket !== null) {
    taxPerTariffUt = roundUt(
      Math.max(
        0,
        taxableEnrichmentUt * (matchedBracket.ratePercent / 100) - matchedBracket.subtrahendUt,
      ),
    );
    marginalRatePercent = matchedBracket.ratePercent;
    remainingUtToNextBracket =
      matchedBracket.upperBoundUt !== null
        ? roundUt(Math.max(0, matchedBracket.upperBoundUt - taxableEnrichmentUt))
        : null;
  }

  const taxPerTariffBs = utToBs(taxPerTariffUt, utValueBs);
  const taxPerTariffUsd = toReferenceUsd(taxPerTariffBs, globalReferenceRateBs);

  // Step 5: Tax Rebates (Art. 61 — never create refundable credit)
  const rebates = computeTaxRebates(fiscalParameters, input.dependentCount);
  const appliedRebatesUt = roundUt(Math.min(taxPerTariffUt, rebates.totalRebatesUt));
  const unusedRebatesUt = roundUt(Math.max(0, rebates.totalRebatesUt - taxPerTariffUt));
  const appliedRebatesBs = utToBs(appliedRebatesUt, utValueBs);

  // Step 6: Fiscal Year Tax (Impuesto del Ejercicio, floored at 0)
  const fiscalYearTaxUt = roundUt(Math.max(0, taxPerTariffUt - rebates.totalRebatesUt));
  const fiscalYearTaxBs = utToBs(fiscalYearTaxUt, utValueBs);
  const fiscalYearTaxUsd = toReferenceUsd(fiscalYearTaxBs, globalReferenceRateBs);
  const effectiveRatePercent =
    annualNetEnrichmentUt > 0 ? roundTo((fiscalYearTaxUt / annualNetEnrichmentUt) * 100, 2) : 0;

  // Step 7: Withholdings, Advances & Prior Fiscal Credits (reconciled in Bs)
  const withholdingsBs = roundBs(safeNonNegative(input.credits.withholdingsBs));
  const advancesBs = roundBs(safeNonNegative(input.credits.advancesBs));
  const priorCreditsBs = roundBs(safeNonNegative(input.credits.priorCreditsBs));
  const totalCreditsBs = roundBs(withholdingsBs + advancesBs + priorCreditsBs);
  const totalCreditsUt = bsToUt(totalCreditsBs, utValueBs);
  const totalCreditsUsd = toReferenceUsd(totalCreditsBs, globalReferenceRateBs);

  // Step 8: Final Outcome
  const signedBalanceBs = roundBs(fiscalYearTaxBs - totalCreditsBs);

  let outcome: TaxOutcomeStatus;
  let taxPayableBs = 0;
  let taxCreditBs = 0;
  let creditsCoveredTax = false;

  if (signedBalanceBs > 0) {
    outcome = 'tax-payable';
    taxPayableBs = signedBalanceBs;
  } else if (signedBalanceBs < 0) {
    outcome = 'tax-credit';
    taxCreditBs = roundBs(Math.abs(signedBalanceBs));
  } else {
    outcome = 'zero';
    creditsCoveredTax = fiscalYearTaxBs > 0 && totalCreditsBs > 0;
  }

  const taxPayableUt = bsToUt(taxPayableBs, utValueBs);
  const taxPayableUsd = toReferenceUsd(taxPayableBs, globalReferenceRateBs);
  const taxCreditUt = bsToUt(taxCreditBs, utValueBs);
  const taxCreditUsd = toReferenceUsd(taxCreditBs, globalReferenceRateBs);

  return {
    fiscalYear: fiscalParameters.fiscalYear,
    utValueBs,
    globalReferenceRateBs,

    annualNetEnrichmentBs,
    annualNetEnrichmentUt,
    annualNetEnrichmentUsd,
    annualGrossIncomeBs,
    annualGrossIncomeUt,
    filingObligation,

    deductionRegime,
    configuredDeductionUt,
    configuredDeductionBs,
    appliedDeductionUt,
    appliedDeductionBs,

    taxableEnrichmentUt,
    taxableEnrichmentBs,
    taxableEnrichmentUsd,

    matchedBracket,
    marginalRatePercent,
    remainingUtToNextBracket,
    taxPerTariffUt,
    taxPerTariffBs,
    taxPerTariffUsd,

    dependentCount: rebates.dependentCount,
    personalRebateUt: rebates.personalRebateUt,
    personalRebateBs: rebates.personalRebateBs,
    dependentRebateUt: rebates.dependentRebateUt,
    dependentRebateBs: rebates.dependentRebateBs,
    totalRebatesUt: rebates.totalRebatesUt,
    totalRebatesBs: rebates.totalRebatesBs,
    appliedRebatesUt,
    appliedRebatesBs,
    unusedRebatesUt,

    fiscalYearTaxUt,
    fiscalYearTaxBs,
    fiscalYearTaxUsd,
    effectiveRatePercent,

    withholdingsBs,
    advancesBs,
    priorCreditsBs,
    totalCreditsBs,
    totalCreditsUt,
    totalCreditsUsd,

    outcome,
    creditsCoveredTax,
    signedBalanceBs,
    taxPayableBs,
    taxPayableUt,
    taxPayableUsd,
    taxCreditBs,
    taxCreditUt,
    taxCreditUsd,
  };
}
