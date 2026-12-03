import { type FiscalParameters, formatEffectiveDateEsVe } from '../domain/fiscal-parameters';
import type { ConsolidatedIncomeSummary, IncomeStateDraft } from '../domain/income';
import type {
  DeductionComparisonResult,
  ItemizedDeductionsDraft,
  ResolvedItemizedDeductions,
} from '../domain/itemized-deductions';
import {
  formatBs,
  formatPercent,
  formatRate,
  formatUsd,
  formatUt,
  utToBs,
} from '../domain/numeric';
import { formatSavedTimestampEsVe } from '../domain/simulation';
import type { ResolvedTaxAdjustments, TaxAdjustmentsDraft } from '../domain/tax-adjustments';
import type { TaxBreakdownModel } from '../domain/tax-breakdown';

export interface PrintableTaxReportProps {
  simulationName: string | null;
  isSharedPreview: boolean;
  generatedAt: Date;
  fiscalParameters: FiscalParameters;
  isFiscalCustomized: boolean;
  incomeState: IncomeStateDraft;
  incomeSummary: ConsolidatedIncomeSummary;
  deductionsDraft: ItemizedDeductionsDraft;
  resolvedDeductions: ResolvedItemizedDeductions;
  adjustmentsDraft: TaxAdjustmentsDraft;
  resolvedAdjustments: ResolvedTaxAdjustments;
  comparison: DeductionComparisonResult;
  breakdown: TaxBreakdownModel;
}

function getOutcomeDisplay(comparison: DeductionComparisonResult): {
  title: string;
  amountBs: string;
  amountUt: string;
  amountUsd: string | null;
} {
  const result = comparison.activeResult;
  if (result.outcome === 'tax-payable') {
    return {
      title: 'Impuesto a pagar',
      amountBs: formatBs(result.taxPayableBs),
      amountUt: formatUt(result.taxPayableUt, { maxDecimals: 2 }),
      amountUsd: result.taxPayableUsd !== null ? formatUsd(result.taxPayableUsd) : null,
    };
  }

  if (result.outcome === 'tax-credit') {
    return {
      title: 'Saldo a favor (crédito fiscal)',
      amountBs: formatBs(result.taxCreditBs),
      amountUt: formatUt(result.taxCreditUt, { maxDecimals: 2 }),
      amountUsd: result.taxCreditUsd !== null ? formatUsd(result.taxCreditUsd) : null,
    };
  }

  return {
    title: 'Sin impuesto a pagar',
    amountBs: formatBs(0),
    amountUt: formatUt(0, { maxDecimals: 2 }),
    amountUsd: result.globalReferenceRateBs !== null ? formatUsd(0) : null,
  };
}

function formatBcvSummary(incomeSummary: ConsolidatedIncomeSummary): string {
  if (incomeSummary.globalReferenceRateBs === null) {
    return 'No disponible';
  }
  const rateText = `${formatRate(incomeSummary.globalReferenceRateBs)} / USD`;
  if (incomeSummary.globalReferenceRateSource === 'manual') {
    return `${rateText} (Manual)`;
  }
  if (incomeSummary.globalReferenceRateDate) {
    return `${rateText} (BCV ${formatEffectiveDateEsVe(incomeSummary.globalReferenceRateDate)})`;
  }
  return `${rateText} (BCV oficial)`;
}

function getFilingStatusLabel(comparison: DeductionComparisonResult): string {
  const { filingObligation } = comparison.activeResult;
  if (filingObligation.reason === 'no-income') {
    return 'Sin ingresos registrados';
  }
  if (filingObligation.isMandatory) {
    return 'Obligado a declarar (Art. 77)';
  }
  return 'Por debajo del umbral obligatorio (Art. 77)';
}

function formatStepAmount(value: string, isSubtraction: boolean): string {
  return isSubtraction ? `− ${value}` : value;
}

export function PrintableTaxReport({
  simulationName,
  isSharedPreview,
  generatedAt,
  fiscalParameters,
  isFiscalCustomized,
  incomeState,
  incomeSummary,
  deductionsDraft,
  resolvedDeductions,
  adjustmentsDraft,
  resolvedAdjustments,
  comparison,
  breakdown,
}: PrintableTaxReportProps) {
  const result = comparison.activeResult;
  const outcome = getOutcomeDisplay(comparison);
  const safeDate = Number.isNaN(generatedAt.getTime()) ? new Date() : generatedAt;
  const formattedGeneratedAt = formatSavedTimestampEsVe(safeDate.toISOString());

  const simulationLabel = simulationName?.trim()
    ? simulationName.trim()
    : isSharedPreview
      ? 'Simulación compartida'
      : 'Borrador local';

  const activeRegimeLabel =
    result.deductionRegime === 'itemized'
      ? `Desgravamen detallado (${formatUt(result.appliedDeductionUt, { maxDecimals: 2 })})`
      : `Desgravamen único (${formatUt(result.appliedDeductionUt, { maxDecimals: 2 })})`;

  const singleDeductionBs = utToBs(fiscalParameters.singleDeductionUt, fiscalParameters.utValueBs);

  const itemizedDeductionRows: Array<{
    key: string;
    label: string;
    enteredBs: number;
    capText: string;
    allowedBs: number;
    allowedUt: number;
  }> = [];

  if (resolvedDeductions.education.amountBs > 0) {
    itemizedDeductionRows.push({
      key: 'education',
      label: 'Educación',
      enteredBs: resolvedDeductions.education.amountBs,
      capText: 'Sin tope',
      allowedBs: resolvedDeductions.education.amountBs,
      allowedUt: resolvedDeductions.education.amountUt,
    });
  }
  if (resolvedDeductions.hcmInsurance.amountBs > 0) {
    itemizedDeductionRows.push({
      key: 'hcm',
      label: 'Seguro HCM (hospitalización, cirugía y maternidad)',
      enteredBs: resolvedDeductions.hcmInsurance.amountBs,
      capText: 'Sin tope',
      allowedBs: resolvedDeductions.hcmInsurance.amountBs,
      allowedUt: resolvedDeductions.hcmInsurance.amountUt,
    });
  }
  if (resolvedDeductions.medicalServices.amountBs > 0) {
    itemizedDeductionRows.push({
      key: 'medical',
      label: 'Servicios médicos, odontológicos y de hospitalización',
      enteredBs: resolvedDeductions.medicalServices.amountBs,
      capText: 'Sin tope',
      allowedBs: resolvedDeductions.medicalServices.amountBs,
      allowedUt: resolvedDeductions.medicalServices.amountUt,
    });
  }
  if (resolvedDeductions.housing.type !== 'none' && resolvedDeductions.housing.enteredBs > 0) {
    itemizedDeductionRows.push({
      key: 'housing',
      label:
        resolvedDeductions.housing.type === 'mortgage'
          ? 'Intereses de crédito hipotecario (vivienda principal)'
          : 'Alquiler de vivienda principal',
      enteredBs: resolvedDeductions.housing.enteredBs,
      capText: `Máx. ${formatUt(resolvedDeductions.housing.capUt, { maxDecimals: 2 })} (${formatBs(resolvedDeductions.housing.capBs)})`,
      allowedBs: resolvedDeductions.housing.allowedBs,
      allowedUt: resolvedDeductions.housing.allowedUt,
    });
  }

  return (
    <article
      className="print-report"
      aria-label="Reporte imprimible de cálculo ISLR"
      data-testid="printable-tax-report"
    >
      <div className="print-masthead">
        <div className="print-masthead-main">
          <p className="print-eyebrow">República Bolivariana de Venezuela · ISLR</p>
          <h1 className="print-title">
            Reporte de Cálculo ISLR — Persona Natural Residente (Tarifa N° 1)
          </h1>
        </div>
        <div className="print-masthead-meta">
          <div className="print-meta-item">
            <span className="print-meta-label">Simulación</span>
            <span className="print-meta-value">{simulationLabel}</span>
          </div>
          <div className="print-meta-item">
            <span className="print-meta-label">Ejercicio fiscal:</span>
            <span className="print-meta-value">{fiscalParameters.fiscalYear}</span>
          </div>
          <div className="print-meta-item">
            <span className="print-meta-label">Generado</span>
            <span className="print-meta-value">{formattedGeneratedAt} (America/Caracas)</span>
          </div>
          <div className="print-meta-item">
            <span className="print-pill">
              {isFiscalCustomized ? 'Parámetros personalizados' : 'Valores oficiales'}
            </span>
          </div>
        </div>
      </div>

      <section className="print-section print-avoid-break">
        <h2 className="print-section-title">Resultado ejecutivo</h2>
        <div className="print-outcome-grid">
          <div className="print-outcome-primary">
            <span className="print-kpi-label">{outcome.title}</span>
            <span className="print-kpi-value">{outcome.amountBs}</span>
            <span className="print-kpi-sub">
              {outcome.amountUt}
              {outcome.amountUsd ? ` · ${outcome.amountUsd}` : ''}
            </span>
          </div>

          <div className="print-outcome-metrics">
            <div className="print-metric-cell">
              <span className="print-kpi-label">Régimen aplicado</span>
              <span className="print-metric-value">{activeRegimeLabel}</span>
              {!comparison.isTie && comparison.savingsBs > 0 ? (
                <span className="print-metric-note">
                  {comparison.activeRegime === comparison.optimalRegime
                    ? `Ahorro fiscal: ${formatBs(comparison.savingsBs)}`
                    : `Régimen óptimo ahorraría ${formatBs(comparison.manualSelectionPenaltyBs)}`}
                </span>
              ) : null}
            </div>
            <div className="print-metric-cell">
              <span className="print-kpi-label">Tasa efectiva / marginal</span>
              <span className="print-metric-value">
                {formatPercent(breakdown.rates.effectiveRatePercent, 2)} /{' '}
                {formatPercent(breakdown.rates.marginalRatePercent, 2)}
              </span>
              <span className="print-metric-note">
                {breakdown.rates.activeBracketId !== null
                  ? `Tramo ${breakdown.rates.activeBracketId} de Tarifa N° 1`
                  : 'Sin tramo gravable activo'}
              </span>
            </div>
            <div className="print-metric-cell">
              <span className="print-kpi-label">Obligación de declarar</span>
              <span className="print-metric-value">{getFilingStatusLabel(comparison)}</span>
              <span className="print-metric-note">
                Umbral neto {formatUt(fiscalParameters.filingThresholdNetUt, { maxDecimals: 0 })} ·
                Bruto {formatUt(fiscalParameters.filingThresholdGrossUt, { maxDecimals: 0 })}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="print-section print-avoid-break">
        <h2 className="print-section-title">Parámetros fiscales y referencia cambiaria</h2>
        <dl className="print-params-grid">
          <div className="print-param-item">
            <dt>Unidad Tributaria (UT)</dt>
            <dd>
              {formatBs(fiscalParameters.utValueBs)} ·{' '}
              {fiscalParameters.utReference.gazetteReference}
            </dd>
          </div>
          <div className="print-param-item">
            <dt>Tasa BCV de referencia</dt>
            <dd>{formatBcvSummary(incomeSummary)}</dd>
          </div>
          <div className="print-param-item">
            <dt>Desgravamen único (Art. 60)</dt>
            <dd>
              {formatUt(fiscalParameters.singleDeductionUt, { maxDecimals: 2 })} (
              {formatBs(singleDeductionBs)})
            </dd>
          </div>
          <div className="print-param-item">
            <dt>Rebajas de impuesto (Art. 61)</dt>
            <dd>
              Personal {formatUt(fiscalParameters.personalRebateUt, { maxDecimals: 2 })} · Por carga{' '}
              {formatUt(fiscalParameters.dependentRebateUt, { maxDecimals: 2 })}
            </dd>
          </div>
          <div className="print-param-item">
            <dt>Topes de vivienda (Art. 59)</dt>
            <dd>
              Hipoteca {formatUt(fiscalParameters.mortgageInterestCapUt, { maxDecimals: 2 })} ·
              Alquiler {formatUt(fiscalParameters.rentCapUt, { maxDecimals: 2 })}
            </dd>
          </div>
          <div className="print-param-item">
            <dt>Modalidad de desgravamen elegida</dt>
            <dd>
              {deductionsDraft.regimeSelection === 'auto'
                ? 'Automática (menor impuesto)'
                : deductionsDraft.regimeSelection === 'itemized'
                  ? 'Manual: Desgravamen detallado'
                  : 'Manual: Desgravamen único'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="print-section">
        <h2 className="print-section-title">Resumen de datos ingresados</h2>

        {incomeState.mode === 'itemized' && incomeSummary.activeEntries.length > 0 ? (
          <div className="print-subsection">
            <h3 className="print-subtitle">
              Ingresos detallados ({incomeSummary.activeEntries.length}{' '}
              {incomeSummary.activeEntries.length === 1 ? 'partida' : 'partidas'})
            </h3>
            <table className="print-table">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Concepto</th>
                  <th scope="col" className="print-num">
                    Monto original
                  </th>
                  <th scope="col" className="print-num">
                    Tasa aplicada
                  </th>
                  <th scope="col" className="print-num">
                    Equivalente Bs.
                  </th>
                </tr>
              </thead>
              <tbody>
                {incomeSummary.activeEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="print-mono">{formatEffectiveDateEsVe(entry.date)}</td>
                    <td>{entry.description.trim() || 'Ingreso registrado'}</td>
                    <td className="print-num print-mono">
                      {entry.currency === 'USD'
                        ? formatUsd(entry.originalAmount)
                        : formatBs(entry.originalAmount)}
                    </td>
                    <td className="print-num print-mono">
                      {entry.currency === 'USD' && entry.effectiveRateBs !== null
                        ? `${formatRate(entry.effectiveRateBs)}${entry.rateSource === 'manual' ? ' (Manual)' : ''}`
                        : '—'}
                    </td>
                    <td className="print-num print-mono">{formatBs(entry.amountBs)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="print-row-total">
                  <th scope="row" colSpan={4}>
                    Total enriquecimiento neto anual
                  </th>
                  <td className="print-num print-mono">
                    {formatBs(incomeSummary.totalIncomeBs)} (
                    {formatUt(incomeSummary.totalIncomeUt, { maxDecimals: 2 })})
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="print-subsection print-avoid-break">
            <h3 className="print-subtitle">Ingreso anual consolidado (monto único)</h3>
            <dl className="print-inline-summary">
              <div>
                <dt>Enriquecimiento neto anual:</dt>
                <dd className="print-mono">
                  {formatBs(incomeSummary.totalIncomeBs)} ·{' '}
                  {formatUt(incomeSummary.totalIncomeUt, { maxDecimals: 2 })}
                  {incomeSummary.referenceTotalUsd !== null
                    ? ` · ${formatUsd(incomeSummary.referenceTotalUsd)}`
                    : ''}
                </dd>
              </div>
              {incomeState.lumpSum.currency === 'USD' &&
              incomeSummary.activeEntries[0]?.effectiveRateBs ? (
                <div>
                  <dt>Conversión aplicada:</dt>
                  <dd className="print-mono">
                    {formatUsd(incomeSummary.activeEntries[0].originalAmount)} a{' '}
                    {formatRate(incomeSummary.activeEntries[0].effectiveRateBs)} / USD (
                    {formatEffectiveDateEsVe(incomeState.lumpSum.date)})
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        )}

        {itemizedDeductionRows.length > 0 ? (
          <div className="print-subsection print-avoid-break">
            <h3 className="print-subtitle">Desgravámenes detallados (Art. 59)</h3>
            <table className="print-table">
              <thead>
                <tr>
                  <th scope="col">Categoría</th>
                  <th scope="col" className="print-num">
                    Monto ingresado
                  </th>
                  <th scope="col">Tope legal</th>
                  <th scope="col" className="print-num">
                    Deducible (Bs.)
                  </th>
                  <th scope="col" className="print-num">
                    Deducible (UT)
                  </th>
                </tr>
              </thead>
              <tbody>
                {itemizedDeductionRows.map((row) => (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    <td className="print-num print-mono">{formatBs(row.enteredBs)}</td>
                    <td>{row.capText}</td>
                    <td className="print-num print-mono">{formatBs(row.allowedBs)}</td>
                    <td className="print-num print-mono">
                      {formatUt(row.allowedUt, { maxDecimals: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="print-row-total">
                  <th scope="row" colSpan={3}>
                    Total desgravamen detallado admitido
                  </th>
                  <td className="print-num print-mono">
                    {formatBs(resolvedDeductions.totalAllowedBs)}
                  </td>
                  <td className="print-num print-mono">
                    {formatUt(resolvedDeductions.totalAllowedUt, { maxDecimals: 2 })}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : null}

        <div className="print-subsection print-avoid-break">
          <h3 className="print-subtitle">Rebajas familiares, retenciones y créditos fiscales</h3>
          <dl className="print-inline-summary">
            <div>
              <dt>Cargas familiares:</dt>
              <dd className="print-mono">{resolvedAdjustments.dependentCount}</dd>
            </div>
            <div>
              <dt>Retenciones de ISLR:</dt>
              <dd className="print-mono">{formatBs(resolvedAdjustments.withholdings.amountBs)}</dd>
            </div>
            <div>
              <dt>Anticipos pagados:</dt>
              <dd className="print-mono">{formatBs(resolvedAdjustments.advances.amountBs)}</dd>
            </div>
            <div>
              <dt>Créditos de ejercicios previos:</dt>
              <dd className="print-mono">{formatBs(resolvedAdjustments.priorCredits.amountBs)}</dd>
            </div>
            {adjustmentsDraft.grossIncomeOverride.enabled &&
            result.annualGrossIncomeBs !== result.annualNetEnrichmentBs ? (
              <div>
                <dt>Ingresos brutos anuales (Art. 77):</dt>
                <dd className="print-mono">
                  {formatBs(result.annualGrossIncomeBs)} (
                  {formatUt(result.annualGrossIncomeUt, { maxDecimals: 2 })})
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </section>

      <section className="print-section print-avoid-break">
        <h2 className="print-section-title">Desglose paso a paso del cálculo</h2>
        <table className="print-table">
          <thead>
            <tr>
              <th scope="col" className="print-step-col">
                Paso
              </th>
              <th scope="col">Concepto y fórmula</th>
              <th scope="col" className="print-num">
                UT
              </th>
              <th scope="col" className="print-num">
                Bs.
              </th>
              <th scope="col" className="print-num">
                USD ref.
              </th>
            </tr>
          </thead>
          <tbody>
            {breakdown.steps.map((step) => {
              const rowClass =
                step.stepNumber === 8
                  ? 'print-row-final'
                  : step.stepNumber === 6
                    ? 'print-row-highlight'
                    : undefined;
              return (
                <tr key={step.id} className={rowClass}>
                  <td className="print-mono print-step-col">
                    {step.stepNumber}
                    {step.operatorSymbol ? ` ${step.operatorSymbol}` : ''}
                  </td>
                  <td>
                    <div className="print-cell-title">{step.label}</div>
                    {step.detail ? <div className="print-cell-detail">{step.detail}</div> : null}
                    {step.formula ? (
                      <div className="print-cell-formula print-mono">{step.formula}</div>
                    ) : null}
                  </td>
                  <td className="print-num print-mono">
                    {formatStepAmount(
                      formatUt(step.amountUt, { maxDecimals: 2 }),
                      step.isSubtraction,
                    )}
                  </td>
                  <td className="print-num print-mono">
                    {formatStepAmount(formatBs(step.amountBs), step.isSubtraction)}
                  </td>
                  <td className="print-num print-mono">
                    {step.amountUsd !== null
                      ? formatStepAmount(formatUsd(step.amountUsd), step.isSubtraction)
                      : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="print-section print-avoid-break">
        <h2 className="print-section-title">Escala progresiva — Tarifa N° 1 (Art. 50)</h2>
        <table className="print-table">
          <thead>
            <tr>
              <th scope="col">Tramo</th>
              <th scope="col">Rango en UT</th>
              <th scope="col">Rango en Bs.</th>
              <th scope="col" className="print-num">
                Alícuota
              </th>
              <th scope="col" className="print-num">
                Sustraendo
              </th>
            </tr>
          </thead>
          <tbody>
            {breakdown.brackets.map((bracket) => (
              <tr
                key={bracket.id}
                className={bracket.isActive ? 'print-bracket-active' : undefined}
                data-active={bracket.isActive ? 'true' : undefined}
              >
                <td className="print-mono">
                  Tramo {bracket.id}
                  {bracket.isActive ? ' (Aplicado)' : ''}
                </td>
                <td className="print-mono">{bracket.rangeLabelUt}</td>
                <td className="print-mono">{bracket.rangeLabelBs}</td>
                <td className="print-num print-mono">{formatPercent(bracket.ratePercent)}</td>
                <td className="print-num print-mono">
                  {formatUt(bracket.subtrahendUt, { maxDecimals: 2 })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="print-disclaimer print-avoid-break" data-testid="print-legal-disclaimer">
        <strong>Aviso referencial:</strong> Este reporte resume una simulación calculada localmente
        en el navegador según la Tarifa N° 1 del Decreto-Ley de ISLR de Venezuela y los parámetros
        fiscales mostrados arriba. No constituye asesoría fiscal ni contable profesional, ni
        sustituye la declaración oficial ante el SENIAT.
      </div>
    </article>
  );
}
