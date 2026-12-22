import type { FiscalParameters, TaxBracket } from './fiscal-parameters.js';
import {
  bsToUt,
  roundBs,
  roundTo,
  roundUt,
  safeNonNegative,
  safePositiveOrNull,
  toReferenceUsd,
  utToBs,
} from './numeric.js';

export type DeductionRegime = 'single' | 'itemized';

export interface AppliedDeductionInput {
  regime: DeductionRegime;
  amountUt: number;
  /** Optional exact Bs amount (used by detailed deductions); falls back to utToBs(amountUt, utValueBs) */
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
  /**
   * Detailed deductions (Art. 57). The single deduction (Art. 58) is NOT subtracted:
   * it is materialized by the 0% first bracket of Tarifa N° 1.
   */
  deduction?: AppliedDeductionInput;
  credits: TaxCreditsBreakdown;
  globalReferenceRateBs: number | null;
}

export type FilingObligationReason = 'no-income' | 'below-threshold' | 'mandatory-net';

export interface FilingObligationStatus {
  isMandatory: boolean;
  reason: FilingObligationReason;
  exceedsNetThreshold: boolean;
  netThresholdUt: number;
  annualNetEnrichmentUt: number;
}

export type TaxOutcomeStatus = 'tax-payable' | 'tax-credit' | 'zero';

export interface IslrCalculationResult {
  fiscalYear: number;
  utValueBs: number;
  globalReferenceRateBs: number | null;

  // Step 1: Net Enrichment
  annualNetEnrichmentBs: number;
  annualNetEnrichmentUt: number;
  annualNetEnrichmentUsd: number | null;
  filingObligation: FilingObligationStatus;

  // Step 2: Detailed Deduction (0 for the single regime — Art. 58 uses the 0% bracket)
  deductionRegime: DeductionRegime;
  configuredDeductionUt: number;
  configuredDeductionBs: number;
  appliedDeductionUt: number;
  appliedDeductionBs: number;

  // Step 3: Taxable Net Enrichment
  taxableEnrichmentUt: number;
  taxableEnrichmentBs: number;
  taxableEnrichmentUsd: number | null;

  // Step 4: Tarifa N° 1 Progressive Calculation (first bracket 0% up to 8.400 UT)
  matchedBracket: TaxBracket | null;
  marginalRatePercent: number;
  remainingUtToNextBracket: number | null;
  taxPerTariffUt: number;
  taxPerTariffBs: number;
  taxPerTariffUsd: number | null;

  // Step 5: Fiscal Year Tax (Impuesto del Ejercicio, floored at 0)
  fiscalYearTaxUt: number;
  fiscalYearTaxBs: number;
  fiscalYearTaxUsd: number | null;
  effectiveRatePercent: number;

  // Step 6: Withholdings, Advances & Prior Fiscal Credits
  withholdingsBs: number;
  advancesBs: number;
  priorCreditsBs: number;
  totalCreditsBs: number;
  totalCreditsUt: number;
  totalCreditsUsd: number | null;

  // Step 7: Final Outcome (reconciled in Bs, expressed in Bs, UT, and reference USD)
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

/**
 * Matches the active Tarifa N° 1 progressive bracket (Art. 50 Ley de ISLR).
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
 * Evaluates Art. 75 mandatory filing obligation:
 * Resident individuals must file if annual net enrichment > 8.400 UT.
 */
export function evaluateFilingObligation(
  annualNetEnrichmentUt: number,
  netThresholdUt: number,
): FilingObligationStatus {
  const safeNetUt = roundUt(safeNonNegative(annualNetEnrichmentUt));
  const safeNetThresholdUt = roundUt(safeNonNegative(netThresholdUt));

  const exceedsNetThreshold = safeNetUt > safeNetThresholdUt;
  const isMandatory = exceedsNetThreshold;

  let reason: FilingObligationReason;
  if (safeNetUt <= 0) {
    reason = 'no-income';
  } else if (exceedsNetThreshold) {
    reason = 'mandatory-net';
  } else {
    reason = 'below-threshold';
  }

  return {
    isMandatory,
    reason,
    exceedsNetThreshold,
    netThresholdUt: safeNetThresholdUt,
    annualNetEnrichmentUt: safeNetUt,
  };
}

/**
 * Pure Venezuelan Resident Individual Annual Definitive ISLR calculation engine (Tarifa N° 1).
 * - Single deduction (Art. 58) is realized exclusively by the 0% first bracket (8.400 UT).
 * - Detailed deductions (Art. 57) are subtracted from the base before applying the tariff.
 * - Personal and dependent rebates were eliminated by the 2026 reform.
 */
export function calculateIslr(input: IslrCalculationInput): IslrCalculationResult {
  const { fiscalParameters } = input;
  const utValueBs = safeNonNegative(fiscalParameters.utValueBs);
  const globalReferenceRateBs = safePositiveOrNull(input.globalReferenceRateBs);

  // Step 1: Annual Net Enrichment
  const annualNetEnrichmentBs = roundBs(safeNonNegative(input.annualNetEnrichmentBs));
  const annualNetEnrichmentUt = bsToUt(annualNetEnrichmentBs, utValueBs);
  const annualNetEnrichmentUsd = toReferenceUsd(annualNetEnrichmentBs, globalReferenceRateBs);

  const filingObligation = evaluateFilingObligation(
    annualNetEnrichmentUt,
    fiscalParameters.filingThresholdNetUt,
  );

  // Step 2: Detailed Deduction (single regime = 0; Art. 58 works through the 0% bracket)
  const deductionRegime: DeductionRegime = input.deduction?.regime ?? 'single';
  const isItemized = deductionRegime === 'itemized';
  const configuredDeductionUt = isItemized
    ? roundUt(safeNonNegative(input.deduction?.amountUt ?? 0))
    : 0;
  const configuredDeductionBs = !isItemized
    ? 0
    : input.deduction?.amountBs != null
      ? roundBs(safeNonNegative(input.deduction.amountBs))
      : utToBs(configuredDeductionUt, utValueBs);

  const appliedDeductionUt = roundUt(Math.min(annualNetEnrichmentUt, configuredDeductionUt));
  const appliedDeductionBs =
    configuredDeductionUt <= 0
      ? 0
      : annualNetEnrichmentUt <= configuredDeductionUt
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

  // Step 5: Fiscal Year Tax (Impuesto del Ejercicio, floored at 0)
  const fiscalYearTaxUt = roundUt(Math.max(0, taxPerTariffUt));
  const fiscalYearTaxBs = utToBs(fiscalYearTaxUt, utValueBs);
  const fiscalYearTaxUsd = toReferenceUsd(fiscalYearTaxBs, globalReferenceRateBs);
  const effectiveRatePercent =
    annualNetEnrichmentUt > 0 ? roundTo((fiscalYearTaxUt / annualNetEnrichmentUt) * 100, 2) : 0;

  // Step 6: Withholdings, Advances & Prior Fiscal Credits (reconciled in Bs)
  const withholdingsBs = roundBs(safeNonNegative(input.credits.withholdingsBs));
  const advancesBs = roundBs(safeNonNegative(input.credits.advancesBs));
  const priorCreditsBs = roundBs(safeNonNegative(input.credits.priorCreditsBs));
  const totalCreditsBs = roundBs(withholdingsBs + advancesBs + priorCreditsBs);
  const totalCreditsUt = bsToUt(totalCreditsBs, utValueBs);
  const totalCreditsUsd = toReferenceUsd(totalCreditsBs, globalReferenceRateBs);

  // Step 7: Final Outcome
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
