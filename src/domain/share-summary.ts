import { type FiscalParameters, formatEffectiveDateEsVe } from './fiscal-parameters';
import type { ConsolidatedIncomeSummary } from './income';
import type { DeductionComparisonResult } from './itemized-deductions';
import { formatBs, formatPercent, formatRate, formatUsd, formatUt } from './numeric';
import { formatSavedTimestampEsVe } from './simulation';
import type { TaxBreakdownModel } from './tax-breakdown';

export interface FormatSummaryInput {
  simulationName: string | null;
  fiscalParameters: FiscalParameters;
  isFiscalCustomized: boolean;
  incomeSummary: ConsolidatedIncomeSummary;
  comparison: DeductionComparisonResult;
  breakdown: TaxBreakdownModel;
  generatedAt?: Date;
}

function formatTripleAmount(
  amountBs: number,
  amountUt: number,
  amountUsd: number | null,
  prefix = '',
): string {
  const base = `${prefix}${formatBs(amountBs)} | ${formatUt(amountUt, { maxDecimals: 2 })}`;
  return amountUsd !== null ? `${base} | ${formatUsd(amountUsd)}` : base;
}

function formatBcvReferenceLine(incomeSummary: ConsolidatedIncomeSummary): string {
  if (incomeSummary.globalReferenceRateBs === null) {
    return 'Tasa BCV de referencia: No disponible';
  }

  const formattedRate = `${formatRate(incomeSummary.globalReferenceRateBs)} / USD`;
  if (incomeSummary.globalReferenceRateSource === 'manual') {
    return `Tasa BCV de referencia: ${formattedRate} (Manual)`;
  }

  if (incomeSummary.globalReferenceRateDate) {
    return `Tasa BCV de referencia: ${formattedRate} (BCV ${formatEffectiveDateEsVe(incomeSummary.globalReferenceRateDate)})`;
  }

  return `Tasa BCV de referencia: ${formattedRate} (BCV oficial)`;
}

function formatFilingObligationLine(comparison: DeductionComparisonResult): string {
  const { filingObligation } = comparison.activeResult;
  if (filingObligation.reason === 'no-income') {
    return 'Obligación de declarar (Art. 77): Sin ingresos registrados';
  }
  if (filingObligation.isMandatory) {
    return 'Obligación de declarar (Art. 77): Obligado a declarar';
  }
  return 'Obligación de declarar (Art. 77): Por debajo del umbral obligatorio';
}

function formatCreditsBreakdown(comparison: DeductionComparisonResult): string {
  const { withholdingsBs, advancesBs, priorCreditsBs } = comparison.activeResult;
  const parts: string[] = [];
  if (withholdingsBs > 0) {
    parts.push(`Retenciones: ${formatBs(withholdingsBs)}`);
  }
  if (advancesBs > 0) {
    parts.push(`Anticipos: ${formatBs(advancesBs)}`);
  }
  if (priorCreditsBs > 0) {
    parts.push(`Créditos previos: ${formatBs(priorCreditsBs)}`);
  }
  return parts.length > 0 ? ` (${parts.join(' · ')})` : '';
}

function formatFinalResultLine(comparison: DeductionComparisonResult): string {
  const result = comparison.activeResult;
  if (result.outcome === 'tax-payable') {
    return `IMPUESTO A PAGAR: ${formatTripleAmount(result.taxPayableBs, result.taxPayableUt, result.taxPayableUsd)}`;
  }

  if (result.outcome === 'tax-credit') {
    return `SALDO A FAVOR (CRÉDITO FISCAL): ${formatTripleAmount(result.taxCreditBs, result.taxCreditUt, result.taxCreditUsd)}`;
  }

  const usdPart = result.globalReferenceRateBs !== null ? ` | ${formatUsd(0)}` : '';
  return `RESULTADO FINAL: Sin impuesto a pagar (${formatBs(0)} | ${formatUt(0, { maxDecimals: 2 })}${usdPart})`;
}

/**
 * Formats a clean, readable Venezuelan Spanish plain-text ISLR summary
 * suitable for clipboard sharing (WhatsApp, email, accountant review).
 */
export function formatSimulationSummaryText(input: FormatSummaryInput): string {
  const {
    simulationName,
    fiscalParameters,
    isFiscalCustomized,
    incomeSummary,
    comparison,
    breakdown,
    generatedAt = new Date(),
  } = input;

  const result = comparison.activeResult;
  const safeDate = Number.isNaN(generatedAt.getTime()) ? new Date() : generatedAt;
  const formattedGeneratedAt = formatSavedTimestampEsVe(safeDate.toISOString());

  const lines: string[] = [
    'RESUMEN DE CÁLCULO ISLR — VENEZUELA (TARIFA N° 1)',
    '================================================',
  ];

  const trimmedName = simulationName?.trim() ?? '';
  if (trimmedName.length > 0) {
    lines.push(`Simulación: ${trimmedName}`);
  }
  lines.push(`Ejercicio fiscal: ${fiscalParameters.fiscalYear}`);
  lines.push(`Fecha de generación: ${formattedGeneratedAt} (America/Caracas)`);
  lines.push('');

  lines.push('PARÁMETROS APLICADOS');
  lines.push('--------------------');
  const customTag = isFiscalCustomized ? ' (Parámetros personalizados)' : '';
  lines.push(
    `Valor de la UT: ${formatBs(fiscalParameters.utValueBs)} (${fiscalParameters.utReference.gazetteReference})${customTag}`,
  );
  lines.push(formatBcvReferenceLine(incomeSummary));
  lines.push('');

  lines.push('RESUMEN DEL CÁLCULO');
  lines.push('-------------------');
  lines.push(
    `Enriquecimiento neto anual: ${formatTripleAmount(
      result.annualNetEnrichmentBs,
      result.annualNetEnrichmentUt,
      result.annualNetEnrichmentUsd,
    )}`,
  );

  if (result.annualGrossIncomeBs !== result.annualNetEnrichmentBs) {
    lines.push(
      `Ingresos brutos anuales (Art. 77): ${formatBs(result.annualGrossIncomeBs)} | ${formatUt(result.annualGrossIncomeUt, { maxDecimals: 2 })}`,
    );
  }

  const regimeLabel =
    result.deductionRegime === 'itemized' ? 'Desgravamen detallado' : 'Desgravamen único';
  let regimeLine = `Régimen aplicado: ${regimeLabel} (${formatBs(result.appliedDeductionBs)} | ${formatUt(result.appliedDeductionUt, { maxDecimals: 2 })})`;
  if (!comparison.isTie && comparison.savingsBs > 0) {
    const alternativeLabel =
      comparison.optimalRegime === 'itemized' ? 'desgravamen único' : 'desgravamen detallado';
    if (comparison.activeRegime === comparison.optimalRegime) {
      regimeLine += ` · Ahorro vs. ${alternativeLabel}: ${formatBs(comparison.savingsBs)}`;
    } else if (comparison.manualSelectionPenaltyBs > 0) {
      const optimalLabel =
        comparison.optimalRegime === 'itemized' ? 'desgravamen detallado' : 'desgravamen único';
      regimeLine += ` · El ${optimalLabel} ahorraría ${formatBs(comparison.manualSelectionPenaltyBs)}`;
    }
  }
  lines.push(regimeLine);

  lines.push(
    `Enriquecimiento neto gravable: ${formatTripleAmount(
      result.taxableEnrichmentBs,
      result.taxableEnrichmentUt,
      result.taxableEnrichmentUsd,
    )}`,
  );

  const matchedBracket = result.taxableEnrichmentUt > 0 ? result.matchedBracket : null;
  const bracketSuffix = matchedBracket
    ? ` (Tramo ${matchedBracket.id} · Alícuota ${formatPercent(matchedBracket.ratePercent)} · Sustraendo ${formatUt(matchedBracket.subtrahendUt, { maxDecimals: 2 })})`
    : '';
  lines.push(
    `Impuesto según Tarifa N° 1: ${formatBs(result.taxPerTariffBs)} | ${formatUt(result.taxPerTariffUt, { maxDecimals: 2 })}${bracketSuffix}`,
  );

  const dependentsLabel =
    result.dependentCount === 1 ? '1 carga familiar' : `${result.dependentCount} cargas familiares`;
  lines.push(
    `Rebajas de impuesto (Art. 61): - ${formatBs(result.appliedRebatesBs)} | ${formatUt(result.appliedRebatesUt, { maxDecimals: 2 })} (Personal + ${dependentsLabel})`,
  );

  lines.push(
    `Impuesto del ejercicio: ${formatTripleAmount(
      result.fiscalYearTaxBs,
      result.fiscalYearTaxUt,
      result.fiscalYearTaxUsd,
    )}`,
  );

  lines.push(
    `Retenciones, anticipos y créditos: - ${formatBs(result.totalCreditsBs)} | ${formatUt(result.totalCreditsUt, { maxDecimals: 2 })}${formatCreditsBreakdown(comparison)}`,
  );

  lines.push(
    `Tasa efectiva: ${formatPercent(breakdown.rates.effectiveRatePercent, 2)} · Tasa marginal: ${formatPercent(breakdown.rates.marginalRatePercent, 2)}`,
  );
  lines.push(formatFilingObligationLine(comparison));
  lines.push('');

  lines.push('RESULTADO FINAL');
  lines.push('---------------');
  lines.push(formatFinalResultLine(comparison));
  lines.push('');

  lines.push(
    'Aviso: Cálculo referencial de ISLR para personas naturales residentes en Venezuela (Tarifa N° 1). No sustituye la declaración oficial ante el SENIAT ni constituye asesoría fiscal profesional.',
  );

  return lines.join('\n');
}
