import {
  type BracketVisualStatus,
  type BreakdownOperator,
  type BreakdownStepId,
  buildEngineTaxBreakdown,
  type EngineBracketRow,
  type EngineBreakdownStep,
  type NextBracketMargin,
  type TaxBreakdownReconciliation,
  type TaxRateIndicators,
} from '../engine/breakdown';
import type { FiscalParameters } from '../engine/fiscal-parameters';
import type { IslrCalculationResult } from '../engine/islr';
import { formatBs, formatNumberEsVe, formatPercent, formatUt } from './numeric';
import type { TaxTermId } from './tax-glossary';

export type {
  BracketVisualStatus,
  BreakdownOperator,
  BreakdownStepId,
  NextBracketMargin,
  TaxBreakdownReconciliation,
  TaxRateIndicators,
};

export type BreakdownTone = 'default' | 'muted' | 'highlight' | 'payable' | 'credit' | 'zero';

export interface TaxBreakdownStep extends EngineBreakdownStep {
  operatorSymbol: '' | '−' | '=' | '×';
  label: string;
  detail: string | null;
  formula: string | null;
  helpTermId: TaxTermId | null;
  tone: BreakdownTone;
}

export interface Tarifa1BracketRow extends EngineBracketRow {
  rangeLabelUt: string;
  rangeLabelBs: string;
}

export interface TaxBreakdownModel {
  steps: readonly TaxBreakdownStep[];
  brackets: readonly Tarifa1BracketRow[];
  rates: TaxRateIndicators;
  reconciliation: TaxBreakdownReconciliation;
}

const OPERATOR_SYMBOLS: Record<BreakdownOperator, '' | '−' | '=' | '×'> = {
  base: '',
  subtract: '−',
  equals: '=',
  tariff: '×',
};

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

function decorateStepEsVe(
  step: EngineBreakdownStep,
  result: IslrCalculationResult,
  effectiveRatePercent: number,
): TaxBreakdownStep {
  const operatorSymbol = OPERATOR_SYMBOLS[step.operator];
  const matchedBracket = result.taxableEnrichmentUt > 0 ? result.matchedBracket : null;

  switch (step.id) {
    case 'annual-net-enrichment':
      return {
        ...step,
        operatorSymbol,
        label: 'Enriquecimiento neto anual',
        detail:
          result.annualGrossIncomeBs !== result.annualNetEnrichmentBs
            ? `Ingresos brutos Art. 77: ${formatBs(result.annualGrossIncomeBs)} (${formatUt(result.annualGrossIncomeUt, { maxDecimals: 2 })})`
            : null,
        formula: null,
        helpTermId: 'ut',
        tone: 'default',
      };

    case 'applied-deduction':
      return {
        ...step,
        operatorSymbol,
        label: result.deductionRegime === 'single' ? 'Desgravamen único' : 'Desgravamen detallado',
        detail: buildDeductionDetail(result),
        formula: null,
        helpTermId: 'desgravamen',
        tone: 'muted',
      };

    case 'taxable-enrichment':
      return {
        ...step,
        operatorSymbol,
        label: 'Enriquecimiento neto gravable',
        detail:
          result.taxableEnrichmentUt === 0
            ? result.annualNetEnrichmentUt === 0
              ? 'Sin ingresos gravables registrados'
              : 'Exento: el desgravamen cubre el enriquecimiento neto anual'
            : null,
        formula: null,
        helpTermId: null,
        tone: 'default',
      };

    case 'tax-per-tariff':
      return {
        ...step,
        operatorSymbol,
        label: 'Impuesto según Tarifa N° 1',
        detail: matchedBracket
          ? `Tramo ${matchedBracket.id} · Alícuota ${formatPercent(matchedBracket.ratePercent)} · Sustraendo ${formatUt(matchedBracket.subtrahendUt, { maxDecimals: 2 })}`
          : 'Sin tramo gravable aplicado',
        formula: matchedBracket
          ? `${formatUt(result.taxableEnrichmentUt, { maxDecimals: 2 })} × ${formatPercent(matchedBracket.ratePercent)} − ${formatUt(matchedBracket.subtrahendUt, { maxDecimals: 2 })} = ${formatUt(result.taxPerTariffUt, { maxDecimals: 2 })}`
          : null,
        helpTermId: 'sustraendo',
        tone: 'default',
      };

    case 'applied-rebates':
      return {
        ...step,
        operatorSymbol,
        label: 'Rebajas de impuesto (Art. 61)',
        detail: buildRebatesDetail(result),
        formula: null,
        helpTermId: 'carga-familiar',
        tone: 'muted',
      };

    case 'fiscal-year-tax':
      return {
        ...step,
        operatorSymbol,
        label: 'Impuesto del ejercicio',
        detail: `Tasa efectiva: ${formatPercent(effectiveRatePercent, 2)} sobre el enriquecimiento neto anual`,
        formula: null,
        helpTermId: 'tasa-efectiva',
        tone: 'highlight',
      };

    case 'tax-credits':
      return {
        ...step,
        operatorSymbol,
        label: 'Retenciones, anticipos y créditos fiscales',
        detail: buildCreditsDetail(result),
        formula: null,
        helpTermId: null,
        tone: 'muted',
      };

    case 'final-balance': {
      if (result.outcome === 'tax-payable') {
        return {
          ...step,
          operatorSymbol,
          label: 'Impuesto a pagar',
          detail: 'Impuesto del ejercicio menos retenciones, anticipos y créditos fiscales',
          formula: null,
          helpTermId: null,
          tone: 'payable',
        };
      }

      if (result.outcome === 'tax-credit') {
        return {
          ...step,
          operatorSymbol,
          label: 'Saldo a favor (crédito fiscal)',
          detail: 'Tus retenciones, anticipos y créditos superan el impuesto del ejercicio',
          formula: null,
          helpTermId: null,
          tone: 'credit',
        };
      }

      return {
        ...step,
        operatorSymbol,
        label: 'Sin impuesto a pagar',
        detail:
          result.annualNetEnrichmentBs === 0
            ? 'Ingresa tus ingresos anuales para calcular el saldo final'
            : result.creditsCoveredTax
              ? 'Impuesto del ejercicio cubierto exactamente por retenciones, anticipos y créditos'
              : 'Sin impuesto a pagar en el ejercicio',
        formula: null,
        helpTermId: null,
        tone: 'zero',
      };
    }
  }
}

/**
 * Decorates the pure engine breakdown model with Venezuelan Spanish labels,
 * formulas, tones, and glossary term references for Web UI / report presentation.
 */
export function buildTaxBreakdownModel(
  result: IslrCalculationResult,
  fiscalParameters: FiscalParameters,
): TaxBreakdownModel {
  const engineModel = buildEngineTaxBreakdown(result, fiscalParameters);

  const steps: readonly TaxBreakdownStep[] = engineModel.steps.map((step) =>
    decorateStepEsVe(step, result, engineModel.rates.effectiveRatePercent),
  );

  const brackets: readonly Tarifa1BracketRow[] = engineModel.brackets.map((bracket) => ({
    ...bracket,
    rangeLabelUt: formatBracketRangeUt(bracket.lowerBoundUt, bracket.upperBoundUt),
    rangeLabelBs: formatBracketRangeBs(bracket.lowerBoundBs, bracket.upperBoundBs),
  }));

  return {
    steps,
    brackets,
    rates: engineModel.rates,
    reconciliation: engineModel.reconciliation,
  };
}
