import type { FiscalParameters, TaxBracket } from './fiscal-parameters';
import type { IslrCalculationResult } from './islr';
import {
  bsToUsd,
  formatBs,
  formatNumberEsVe,
  formatPercent,
  formatUt,
  roundBs,
  roundTo,
  roundUt,
  utToBs,
} from './numeric';
import type { TaxTermId } from './tax-glossary';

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
export type BreakdownTone = 'default' | 'muted' | 'highlight' | 'payable' | 'credit' | 'zero';

export interface TaxBreakdownStep {
  stepNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  id: BreakdownStepId;
  operator: BreakdownOperator;
  operatorSymbol: '' | '−' | '=' | '×';
  label: string;
  detail: string | null;
  formula: string | null;
  helpTermId: TaxTermId | null;
  amountBs: number;
  amountUt: number;
  amountUsd: number | null;
  isSubtraction: boolean;
  tone: BreakdownTone;
}

export type BracketVisualStatus = 'inactive-exempt' | 'passed' | 'active' | 'upcoming';

export interface Tarifa1BracketRow {
  id: number;
  lowerBoundUt: number;
  upperBoundUt: number | null;
  lowerBoundBs: number;
  upperBoundBs: number | null;
  rangeLabelUt: string;
  rangeLabelBs: string;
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

export interface TaxBreakdownModel {
  steps: readonly TaxBreakdownStep[];
  brackets: readonly Tarifa1BracketRow[];
  rates: TaxRateIndicators;
  reconciliation: TaxBreakdownReconciliation;
}

function toReferenceUsd(amountBs: number, referenceRateBs: number | null): number | null {
  if (referenceRateBs === null || !Number.isFinite(referenceRateBs) || referenceRateBs <= 0) {
    return null;
  }
  return bsToUsd(amountBs, referenceRateBs);
}

function formatBracketRangeUt(lowerBoundUt: number, upperBoundUt: number | null): string {
  if (lowerBoundUt === 0 && upperBoundUt !== null) {
    return `Hasta ${formatUt(upperBoundUt, { maxDecimals: 2 })}`;
  }
  if (upperBoundUt !== null) {
    return `Más de ${formatNumberEsVe(lowerBoundUt, { maxDecimals: 2 })} hasta ${formatUt(upperBoundUt, { maxDecimals: 2 })}`;
  }
  return `Más de ${formatUt(lowerBoundUt, { maxDecimals: 2 })}`;
}

function formatBracketRangeBs(lowerBoundBs: number, upperBoundBs: number | null): string {
  if (lowerBoundBs === 0 && upperBoundBs !== null) {
    return `Hasta ${formatBs(upperBoundBs)}`;
  }
  if (upperBoundBs !== null) {
    return `Más de ${formatBs(lowerBoundBs)} hasta ${formatBs(upperBoundBs)}`;
  }
  return `Más de ${formatBs(lowerBoundBs)}`;
}

function buildDeductionDetail(result: IslrCalculationResult): string {
  const regimeRef =
    result.deductionRegime === 'single'
      ? `Art. 60 · Configurado: ${formatUt(result.configuredDeductionUt, { maxDecimals: 2 })}`
      : `Art. 59 · Configurado: ${formatUt(result.configuredDeductionUt, { maxDecimals: 2 })}`;

  if (result.annualNetEnrichmentUt <= 0) {
    return `${regimeRef} · Sin enriquecimiento neto que deducir`;
  }

  if (result.appliedDeductionUt < result.configuredDeductionUt) {
    return `${regimeRef} · Limitado al enriquecimiento neto anual`;
  }

  return regimeRef;
}

function buildRebatesDetail(result: IslrCalculationResult): string {
  const dependentLabel =
    result.dependentCount === 0
      ? 'sin cargas familiares'
      : result.dependentCount === 1
        ? `1 carga familiar (${formatUt(result.dependentRebateUt, { maxDecimals: 2 })})`
        : `${result.dependentCount} cargas familiares (${formatUt(result.dependentRebateUt, { maxDecimals: 2 })})`;

  const composition = `Personal (${formatUt(result.personalRebateUt, { maxDecimals: 2 })}) + ${dependentLabel}`;

  if (result.taxPerTariffUt === 0) {
    return `${composition} · Sin impuesto según tarifa que rebajar`;
  }

  if (result.unusedRebatesUt > 0) {
    return `${composition} · Tope aplicado al impuesto; el excedente (${formatUt(result.unusedRebatesUt, { maxDecimals: 2 })}) no genera saldo a favor`;
  }

  return composition;
}

function buildCreditsDetail(result: IslrCalculationResult): string {
  const parts: string[] = [];
  if (result.withholdingsBs > 0) {
    parts.push(`Retenciones: ${formatBs(result.withholdingsBs)}`);
  }
  if (result.advancesBs > 0) {
    parts.push(`Anticipos: ${formatBs(result.advancesBs)}`);
  }
  if (result.priorCreditsBs > 0) {
    parts.push(`Créditos previos: ${formatBs(result.priorCreditsBs)}`);
  }

  return parts.length > 0
    ? parts.join(' · ')
    : 'Sin retenciones, anticipos ni créditos registrados';
}

function buildFinalBalanceStep(
  result: IslrCalculationResult,
  referenceRateBs: number | null,
): TaxBreakdownStep {
  if (result.outcome === 'tax-payable') {
    return {
      stepNumber: 8,
      id: 'final-balance',
      operator: 'equals',
      operatorSymbol: '=',
      label: 'Impuesto a pagar',
      detail: 'Impuesto del ejercicio menos retenciones, anticipos y créditos fiscales',
      formula: null,
      helpTermId: null,
      amountBs: result.taxPayableBs,
      amountUt: result.taxPayableUt,
      amountUsd: result.taxPayableUsd,
      isSubtraction: false,
      tone: 'payable',
    };
  }

  if (result.outcome === 'tax-credit') {
    return {
      stepNumber: 8,
      id: 'final-balance',
      operator: 'equals',
      operatorSymbol: '=',
      label: 'Saldo a favor (crédito fiscal)',
      detail: 'Tus retenciones, anticipos y créditos superan el impuesto del ejercicio',
      formula: null,
      helpTermId: null,
      amountBs: result.taxCreditBs,
      amountUt: result.taxCreditUt,
      amountUsd: result.taxCreditUsd,
      isSubtraction: false,
      tone: 'credit',
    };
  }

  const zeroDetail =
    result.annualNetEnrichmentBs === 0
      ? 'Ingresa tus ingresos anuales para calcular el saldo final'
      : result.creditsCoveredTax
        ? 'Impuesto del ejercicio cubierto exactamente por retenciones, anticipos y créditos'
        : 'Sin impuesto a pagar en el ejercicio';

  return {
    stepNumber: 8,
    id: 'final-balance',
    operator: 'equals',
    operatorSymbol: '=',
    label: 'Sin impuesto a pagar',
    detail: zeroDetail,
    formula: null,
    helpTermId: null,
    amountBs: 0,
    amountUt: 0,
    amountUsd: toReferenceUsd(0, referenceRateBs),
    isSubtraction: false,
    tone: 'zero',
  };
}

function buildBracketRows(
  brackets: readonly TaxBracket[],
  result: IslrCalculationResult,
): { rows: Tarifa1BracketRow[]; activeIndex: number } {
  const { matchedBracket, taxableEnrichmentUt, utValueBs } = result;
  const activeIndex =
    matchedBracket !== null && taxableEnrichmentUt > 0
      ? brackets.findIndex((bracket) => bracket.id === matchedBracket.id)
      : -1;

  const rows: Tarifa1BracketRow[] = brackets.map((bracket, index) => {
    const lowerBoundBs = utToBs(bracket.lowerBoundUt, utValueBs);
    const upperBoundBs =
      bracket.upperBoundUt !== null ? utToBs(bracket.upperBoundUt, utValueBs) : null;
    const subtrahendBs = utToBs(bracket.subtrahendUt, utValueBs);

    let status: BracketVisualStatus;
    let isActive = false;
    let fillPercent = 0;

    if (activeIndex < 0) {
      status = 'inactive-exempt';
      fillPercent = 0;
    } else if (index < activeIndex) {
      status = 'passed';
      fillPercent = 100;
    } else if (index === activeIndex) {
      status = 'active';
      isActive = true;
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
      rangeLabelUt: formatBracketRangeUt(bracket.lowerBoundUt, bracket.upperBoundUt),
      rangeLabelBs: formatBracketRangeBs(lowerBoundBs, upperBoundBs),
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
 * Derives the complete, UI-agnostic breakdown model from `IslrCalculationResult`
 * and active `FiscalParameters` (reusable in both UI tables and US-008 exports).
 */
export function buildTaxBreakdownModel(
  result: IslrCalculationResult,
  fiscalParameters: FiscalParameters,
): TaxBreakdownModel {
  const referenceRateBs = result.globalReferenceRateBs;
  const effectiveRatePercent =
    result.annualNetEnrichmentUt > 0 && Number.isFinite(result.effectiveRatePercent)
      ? Math.max(0, roundTo(result.effectiveRatePercent, 2))
      : 0;

  const appliedDeductionUsd = toReferenceUsd(result.appliedDeductionBs, referenceRateBs);
  const appliedRebatesUsd = toReferenceUsd(result.appliedRebatesBs, referenceRateBs);

  const step1Detail =
    result.annualGrossIncomeBs !== result.annualNetEnrichmentBs
      ? `Ingresos brutos Art. 77: ${formatBs(result.annualGrossIncomeBs)} (${formatUt(result.annualGrossIncomeUt, { maxDecimals: 2 })})`
      : null;

  const step3Detail =
    result.taxableEnrichmentUt === 0
      ? result.annualNetEnrichmentUt === 0
        ? 'Sin ingresos gravables registrados'
        : 'Exento: el desgravamen cubre el enriquecimiento neto anual'
      : null;

  const matchedBracket = result.taxableEnrichmentUt > 0 ? result.matchedBracket : null;

  const step4Detail = matchedBracket
    ? `Tramo ${matchedBracket.id} · Alícuota ${formatPercent(matchedBracket.ratePercent)} · Sustraendo ${formatUt(matchedBracket.subtrahendUt, { maxDecimals: 2 })}`
    : 'Sin tramo gravable aplicado';

  const step4Formula = matchedBracket
    ? `${formatUt(result.taxableEnrichmentUt, { maxDecimals: 2 })} × ${formatPercent(matchedBracket.ratePercent)} − ${formatUt(matchedBracket.subtrahendUt, { maxDecimals: 2 })} = ${formatUt(result.taxPerTariffUt, { maxDecimals: 2 })}`
    : null;

  const step1: TaxBreakdownStep = {
    stepNumber: 1,
    id: 'annual-net-enrichment',
    operator: 'base',
    operatorSymbol: '',
    label: 'Enriquecimiento neto anual',
    detail: step1Detail,
    formula: null,
    helpTermId: 'ut',
    amountBs: result.annualNetEnrichmentBs,
    amountUt: result.annualNetEnrichmentUt,
    amountUsd: result.annualNetEnrichmentUsd,
    isSubtraction: false,
    tone: 'default',
  };

  const step2: TaxBreakdownStep = {
    stepNumber: 2,
    id: 'applied-deduction',
    operator: 'subtract',
    operatorSymbol: '−',
    label: result.deductionRegime === 'single' ? 'Desgravamen único' : 'Desgravamen detallado',
    detail: buildDeductionDetail(result),
    formula: null,
    helpTermId: 'desgravamen',
    amountBs: result.appliedDeductionBs,
    amountUt: result.appliedDeductionUt,
    amountUsd: appliedDeductionUsd,
    isSubtraction: true,
    tone: 'muted',
  };

  const step3: TaxBreakdownStep = {
    stepNumber: 3,
    id: 'taxable-enrichment',
    operator: 'equals',
    operatorSymbol: '=',
    label: 'Enriquecimiento neto gravable',
    detail: step3Detail,
    formula: null,
    helpTermId: null,
    amountBs: result.taxableEnrichmentBs,
    amountUt: result.taxableEnrichmentUt,
    amountUsd: result.taxableEnrichmentUsd,
    isSubtraction: false,
    tone: 'default',
  };

  const step4: TaxBreakdownStep = {
    stepNumber: 4,
    id: 'tax-per-tariff',
    operator: 'tariff',
    operatorSymbol: '×',
    label: 'Impuesto según Tarifa N° 1',
    detail: step4Detail,
    formula: step4Formula,
    helpTermId: 'sustraendo',
    amountBs: result.taxPerTariffBs,
    amountUt: result.taxPerTariffUt,
    amountUsd: result.taxPerTariffUsd,
    isSubtraction: false,
    tone: 'default',
  };

  const step5: TaxBreakdownStep = {
    stepNumber: 5,
    id: 'applied-rebates',
    operator: 'subtract',
    operatorSymbol: '−',
    label: 'Rebajas de impuesto (Art. 61)',
    detail: buildRebatesDetail(result),
    formula: null,
    helpTermId: 'carga-familiar',
    amountBs: result.appliedRebatesBs,
    amountUt: result.appliedRebatesUt,
    amountUsd: appliedRebatesUsd,
    isSubtraction: true,
    tone: 'muted',
  };

  const step6: TaxBreakdownStep = {
    stepNumber: 6,
    id: 'fiscal-year-tax',
    operator: 'equals',
    operatorSymbol: '=',
    label: 'Impuesto del ejercicio',
    detail: `Tasa efectiva: ${formatPercent(effectiveRatePercent, 2)} sobre el enriquecimiento neto anual`,
    formula: null,
    helpTermId: 'tasa-efectiva',
    amountBs: result.fiscalYearTaxBs,
    amountUt: result.fiscalYearTaxUt,
    amountUsd: result.fiscalYearTaxUsd,
    isSubtraction: false,
    tone: 'highlight',
  };

  const step7: TaxBreakdownStep = {
    stepNumber: 7,
    id: 'tax-credits',
    operator: 'subtract',
    operatorSymbol: '−',
    label: 'Retenciones, anticipos y créditos fiscales',
    detail: buildCreditsDetail(result),
    formula: null,
    helpTermId: null,
    amountBs: result.totalCreditsBs,
    amountUt: result.totalCreditsUt,
    amountUsd: result.totalCreditsUsd,
    isSubtraction: true,
    tone: 'muted',
  };

  const step8 = buildFinalBalanceStep(result, referenceRateBs);

  const steps: readonly TaxBreakdownStep[] = [
    step1,
    step2,
    step3,
    step4,
    step5,
    step6,
    step7,
    step8,
  ];

  const { rows: brackets, activeIndex } = buildBracketRows(fiscalParameters.brackets, result);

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
