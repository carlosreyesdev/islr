import type { FiscalParameters, TaxBracket } from './fiscal-parameters';
import type { IslrCalculationResult } from './islr';
import { roundBs, roundTo, roundUt, toReferenceUsd, utToBs } from './numeric';

export type BreakdownStepId =
  | 'annual-net-enrichment'
  | 'applied-deduction'
  | 'taxable-enrichment'
  | 'tax-per-tariff'
  | 'applied-rebates'
  | 'fiscal-year-tax'
  | 'tax-credits'
  | 'final-balance';

export type BreakdownOperator = 'base' | 'subtract' | 'equals' | 'tariff';
export type BracketVisualStatus = 'inactive-exempt' | 'passed' | 'active' | 'upcoming';

export interface EngineBreakdownStep {
  stepNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  id: BreakdownStepId;
  operator: BreakdownOperator;
  amountBs: number;
  amountUt: number;
  amountUsd: number | null;
  isSubtraction: boolean;
}

export interface EngineBracketRow {
  id: number;
  lowerBoundUt: number;
  upperBoundUt: number | null;
  lowerBoundBs: number;
  upperBoundBs: number | null;
  ratePercent: number;
  subtrahendUt: number;
  subtrahendBs: number;
  status: BracketVisualStatus;
  isActive: boolean;
  fillPercent: number;
}

export interface NextBracketMargin {
  remainingUt: number;
  remainingBs: number;
  remainingUsd: number | null;
  isAtUpperBoundary: boolean;
  nextBracketId: number;
  nextBracketRatePercent: number;
  currentUpperBoundUt: number;
}

export interface TaxRateIndicators {
  effectiveRatePercent: number;
  marginalRatePercent: number;
  rateSpreadPercent: number;
  effectiveShareOfMarginalPercent: number;
  activeBracketId: number | null;
  isTopBracket: boolean;
  isExemptOrNoTaxableIncome: boolean;
  exemptReason: 'no-income' | 'covered-by-deduction' | null;
  nextBracketMargin: NextBracketMargin | null;
}

export interface TaxBreakdownReconciliation {
  taxableEnrichmentDiffUt: number;
  fiscalYearTaxDiffUt: number;
  finalBalanceDiffBs: number;
}

export interface EngineTaxBreakdown {
  steps: readonly EngineBreakdownStep[];
  brackets: readonly EngineBracketRow[];
  rates: TaxRateIndicators;
  reconciliation: TaxBreakdownReconciliation;
}

function buildEngineBracketRows(
  brackets: readonly TaxBracket[],
  result: IslrCalculationResult,
): { rows: readonly EngineBracketRow[]; activeIndex: number } {
  const { taxableEnrichmentUt, utValueBs } = result;
  const activeBracketId =
    taxableEnrichmentUt > 0 && result.matchedBracket ? result.matchedBracket.id : null;
  const activeIndex =
    activeBracketId !== null ? brackets.findIndex((bracket) => bracket.id === activeBracketId) : -1;

  const rows: EngineBracketRow[] = brackets.map((bracket, index) => {
    const lowerBoundBs = utToBs(bracket.lowerBoundUt, utValueBs);
    const upperBoundBs =
      bracket.upperBoundUt !== null ? utToBs(bracket.upperBoundUt, utValueBs) : null;
    const subtrahendBs = utToBs(bracket.subtrahendUt, utValueBs);

    let status: BracketVisualStatus;
    let fillPercent = 0;
    const isActive = activeIndex === index;

    if (activeIndex < 0) {
      status = 'inactive-exempt';
      fillPercent = 0;
    } else if (index < activeIndex) {
      status = 'passed';
      fillPercent = 100;
    } else if (isActive) {
      status = 'active';
      if (bracket.upperBoundUt === null) {
        fillPercent = 100;
      } else {
        const span = bracket.upperBoundUt - bracket.lowerBoundUt;
        const rawPercent =
          span > 0 ? ((taxableEnrichmentUt - bracket.lowerBoundUt) / span) * 100 : 100;
        fillPercent = Math.min(100, Math.max(0, roundTo(rawPercent, 1)));
      }
    } else {
      status = 'upcoming';
      fillPercent = 0;
    }

    return {
      id: bracket.id,
      lowerBoundUt: bracket.lowerBoundUt,
      upperBoundUt: bracket.upperBoundUt,
      lowerBoundBs,
      upperBoundBs,
      ratePercent: bracket.ratePercent,
      subtrahendUt: bracket.subtrahendUt,
      subtrahendBs,
      status,
      isActive,
      fillPercent,
    };
  });

  return { rows, activeIndex };
}

/**
 * Pure, locale-free analytical breakdown model derived from `IslrCalculationResult`
 * and active `FiscalParameters`. Suitable for Web UIs, TUIs, CLIs, MCP servers, and APIs.
 */
export function buildEngineTaxBreakdown(
  result: IslrCalculationResult,
  fiscalParameters: FiscalParameters,
): EngineTaxBreakdown {
  const referenceRateBs = result.globalReferenceRateBs;
  const effectiveRatePercent =
    result.annualNetEnrichmentUt > 0 && Number.isFinite(result.effectiveRatePercent)
      ? Math.max(0, roundTo(result.effectiveRatePercent, 2))
      : 0;

  const appliedDeductionUsd = toReferenceUsd(result.appliedDeductionBs, referenceRateBs);
  const appliedRebatesUsd = toReferenceUsd(result.appliedRebatesBs, referenceRateBs);

  const finalBalanceBs =
    result.outcome === 'tax-payable'
      ? result.taxPayableBs
      : result.outcome === 'tax-credit'
        ? result.taxCreditBs
        : 0;
  const finalBalanceUt =
    result.outcome === 'tax-payable'
      ? result.taxPayableUt
      : result.outcome === 'tax-credit'
        ? result.taxCreditUt
        : 0;
  const finalBalanceUsd =
    result.outcome === 'tax-payable'
      ? result.taxPayableUsd
      : result.outcome === 'tax-credit'
        ? result.taxCreditUsd
        : toReferenceUsd(0, referenceRateBs);

  const step1: EngineBreakdownStep = {
    stepNumber: 1,
    id: 'annual-net-enrichment',
    operator: 'base',
    amountBs: result.annualNetEnrichmentBs,
    amountUt: result.annualNetEnrichmentUt,
    amountUsd: result.annualNetEnrichmentUsd,
    isSubtraction: false,
  };

  const step2: EngineBreakdownStep = {
    stepNumber: 2,
    id: 'applied-deduction',
    operator: 'subtract',
    amountBs: result.appliedDeductionBs,
    amountUt: result.appliedDeductionUt,
    amountUsd: appliedDeductionUsd,
    isSubtraction: true,
  };

  const step3: EngineBreakdownStep = {
    stepNumber: 3,
    id: 'taxable-enrichment',
    operator: 'equals',
    amountBs: result.taxableEnrichmentBs,
    amountUt: result.taxableEnrichmentUt,
    amountUsd: result.taxableEnrichmentUsd,
    isSubtraction: false,
  };

  const step4: EngineBreakdownStep = {
    stepNumber: 4,
    id: 'tax-per-tariff',
    operator: 'tariff',
    amountBs: result.taxPerTariffBs,
    amountUt: result.taxPerTariffUt,
    amountUsd: result.taxPerTariffUsd,
    isSubtraction: false,
  };

  const step5: EngineBreakdownStep = {
    stepNumber: 5,
    id: 'applied-rebates',
    operator: 'subtract',
    amountBs: result.appliedRebatesBs,
    amountUt: result.appliedRebatesUt,
    amountUsd: appliedRebatesUsd,
    isSubtraction: true,
  };

  const step6: EngineBreakdownStep = {
    stepNumber: 6,
    id: 'fiscal-year-tax',
    operator: 'equals',
    amountBs: result.fiscalYearTaxBs,
    amountUt: result.fiscalYearTaxUt,
    amountUsd: result.fiscalYearTaxUsd,
    isSubtraction: false,
  };

  const step7: EngineBreakdownStep = {
    stepNumber: 7,
    id: 'tax-credits',
    operator: 'subtract',
    amountBs: result.totalCreditsBs,
    amountUt: result.totalCreditsUt,
    amountUsd: result.totalCreditsUsd,
    isSubtraction: true,
  };

  const step8: EngineBreakdownStep = {
    stepNumber: 8,
    id: 'final-balance',
    operator: 'equals',
    amountBs: finalBalanceBs,
    amountUt: finalBalanceUt,
    amountUsd: finalBalanceUsd,
    isSubtraction: false,
  };

  const steps: readonly EngineBreakdownStep[] = [
    step1,
    step2,
    step3,
    step4,
    step5,
    step6,
    step7,
    step8,
  ];

  const { rows: brackets, activeIndex } = buildEngineBracketRows(fiscalParameters.brackets, result);
  const matchedBracket = result.taxableEnrichmentUt > 0 ? result.matchedBracket : null;

  const isExemptOrNoTaxableIncome = matchedBracket === null || activeIndex < 0;
  const exemptReason: TaxRateIndicators['exemptReason'] = !isExemptOrNoTaxableIncome
    ? null
    : result.annualNetEnrichmentUt <= 0
      ? 'no-income'
      : 'covered-by-deduction';

  const marginalRatePercent = matchedBracket ? matchedBracket.ratePercent : 0;
  const rateSpreadPercent = roundTo(Math.max(0, marginalRatePercent - effectiveRatePercent), 2);
  const effectiveShareOfMarginalPercent =
    marginalRatePercent > 0
      ? Math.min(100, Math.max(0, roundTo((effectiveRatePercent / marginalRatePercent) * 100, 1)))
      : 0;
  const isTopBracket = matchedBracket !== null && matchedBracket.upperBoundUt === null;

  let nextBracketMargin: NextBracketMargin | null = null;
  if (matchedBracket !== null && matchedBracket.upperBoundUt !== null && activeIndex >= 0) {
    const nextBracket = fiscalParameters.brackets[activeIndex + 1];
    if (nextBracket) {
      const remainingUt = roundUt(
        Math.max(
          0,
          result.remainingUtToNextBracket ??
            matchedBracket.upperBoundUt - result.taxableEnrichmentUt,
        ),
      );
      const remainingBs = utToBs(remainingUt, result.utValueBs);
      nextBracketMargin = {
        remainingUt,
        remainingBs,
        remainingUsd: toReferenceUsd(remainingBs, referenceRateBs),
        isAtUpperBoundary: remainingUt === 0,
        nextBracketId: nextBracket.id,
        nextBracketRatePercent: nextBracket.ratePercent,
        currentUpperBoundUt: matchedBracket.upperBoundUt,
      };
    }
  }

  const rates: TaxRateIndicators = {
    effectiveRatePercent,
    marginalRatePercent,
    rateSpreadPercent,
    effectiveShareOfMarginalPercent,
    activeBracketId: matchedBracket?.id ?? null,
    isTopBracket,
    isExemptOrNoTaxableIncome,
    exemptReason,
    nextBracketMargin,
  };

  const reconciliation: TaxBreakdownReconciliation = {
    taxableEnrichmentDiffUt: roundUt(step1.amountUt - step2.amountUt - step3.amountUt),
    fiscalYearTaxDiffUt: roundUt(step4.amountUt - step5.amountUt - step6.amountUt),
    finalBalanceDiffBs: roundBs(step6.amountBs - step7.amountBs - result.signedBalanceBs),
  };

  return {
    steps,
    brackets,
    rates,
    reconciliation,
  };
}
