import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/link';
import '@carlosreyesdev/ui/text';
import type { IslrCalculationResult } from '../domain/islr';
import type { DeductionComparisonResult } from '../domain/itemized-deductions';
import { formatBs, formatPercent, formatRate, formatUsd, formatUt } from '../domain/numeric';
import styles from './TaxResultSummaryCard.module.css';

export interface TaxResultSummaryCardProps {
  result: IslrCalculationResult;
  comparison?: DeductionComparisonResult;
}

function formatSubtractionBs(value: number): string {
  return value > 0 ? `− ${formatBs(value)}` : formatBs(0);
}

function getFilingAlertContent(result: IslrCalculationResult): {
  variant: 'info' | 'warning';
  heading: string;
  body: string;
} {
  const { filingObligation, taxCreditBs } = result;
  const netUt = formatUt(filingObligation.annualNetEnrichmentUt, { maxDecimals: 2 });
  const grossUt = formatUt(filingObligation.annualGrossIncomeUt, { maxDecimals: 2 });
  const netThreshold = formatUt(filingObligation.netThresholdUt, { maxDecimals: 2 });
  const grossThreshold = formatUt(filingObligation.grossThresholdUt, { maxDecimals: 2 });

  if (!filingObligation.isMandatory) {
    const creditSuffix =
      taxCreditBs > 0
        ? ' No obstante, puedes declarar para dejar constancia de tu saldo a favor.'
        : '';

    if (filingObligation.reason === 'no-income') {
      return {
        variant: 'info',
        heading: 'Por debajo del umbral obligatorio de declaración',
        body: `Con 0 UT registradas, estás por debajo del umbral legal obligatorio (más de ${netThreshold} de enriquecimiento neto o más de ${grossThreshold} de ingresos brutos).${creditSuffix}`,
      };
    }

    return {
      variant: 'info',
      heading: 'Por debajo del umbral obligatorio de declaración',
      body: `Con ${netUt} de enriquecimiento neto y ${grossUt} de ingresos brutos, no superas el umbral legal para declarar (más de ${netThreshold} netos o más de ${grossThreshold} brutos).${creditSuffix}`,
    };
  }

  if (filingObligation.reason === 'mandatory-both') {
    return {
      variant: 'warning',
      heading: 'Obligado a declarar ISLR',
      body: `Superas los umbrales legales del Art. 77: enriquecimiento neto (${netUt} > ${netThreshold}) e ingresos brutos (${grossUt} > ${grossThreshold}).`,
    };
  }

  if (filingObligation.reason === 'mandatory-gross') {
    return {
      variant: 'warning',
      heading: 'Obligado a declarar ISLR',
      body: `Aunque tu enriquecimiento neto (${netUt}) no supera ${netThreshold}, tus ingresos brutos anuales (${grossUt}) superan el umbral de ${grossThreshold} (Art. 77).`,
    };
  }

  return {
    variant: 'warning',
    heading: 'Obligado a declarar ISLR',
    body: `Tu enriquecimiento neto anual (${netUt}) supera el umbral legal de ${netThreshold} establecido en el Art. 77.`,
  };
}

function getZeroOutcomeNote(result: IslrCalculationResult): string {
  if (result.annualNetEnrichmentBs === 0) {
    return 'Ingresa tus montos del ejercicio para calcular el resultado de ISLR en tiempo real.';
  }
  if (result.creditsCoveredTax) {
    return 'El impuesto del ejercicio fue cubierto en su totalidad por tus retenciones, anticipos y créditos fiscales.';
  }
  if (result.taxableEnrichmentUt === 0) {
    return 'El desgravamen cubre por completo tu enriquecimiento neto anual (enriquecimiento neto gravable: 0 UT).';
  }
  if (result.unusedRebatesUt > 0) {
    return `Tus rebajas cubren el impuesto según tarifa. El excedente no utilizado (${formatUt(result.unusedRebatesUt, { maxDecimals: 2 })}) no genera saldo a favor.`;
  }
  return 'Tus rebajas cubren exactamente el impuesto según tarifa (Bs. 0,00 a pagar).';
}

export function TaxResultSummaryCard({ result, comparison }: TaxResultSummaryCardProps) {
  const filingAlert = getFilingAlertContent(result);

  const regimeModeLabel = comparison
    ? comparison.regimeSelection === 'auto'
      ? 'Automático'
      : 'Manual'
    : null;

  const regimeBadgeText =
    result.deductionRegime === 'single'
      ? `Desgravamen único (${formatUt(result.configuredDeductionUt, { maxDecimals: 2 })})`
      : `Desgravamen detallado (${formatUt(result.configuredDeductionUt, { maxDecimals: 2 })})`;

  const showItemizedSavingsCallout =
    Boolean(comparison) &&
    !comparison?.isTie &&
    (comparison?.savingsBs ?? 0) > 0 &&
    comparison?.activeRegime === 'itemized' &&
    !comparison?.isSuboptimalManualSelection;

  const showSuboptimalManualCallout = Boolean(comparison?.isSuboptimalManualSelection);

  const heroClassName =
    result.outcome === 'tax-payable'
      ? `${styles.heroBlock} ${styles.heroPayable}`
      : result.outcome === 'tax-credit'
        ? `${styles.heroBlock} ${styles.heroCredit}`
        : `${styles.heroBlock} ${styles.heroZero}`;

  const primaryAmountClassName =
    result.outcome === 'tax-payable'
      ? `${styles.heroPrimaryFigure} ${styles.heroPrimaryPayable}`
      : result.outcome === 'tax-credit'
        ? `${styles.heroPrimaryFigure} ${styles.heroPrimaryCredit}`
        : styles.heroPrimaryFigure;

  const heroLabel =
    result.outcome === 'tax-payable'
      ? 'Impuesto a pagar'
      : result.outcome === 'tax-credit'
        ? 'Saldo a favor'
        : 'Sin impuesto a pagar';

  const heroPrimaryBs =
    result.outcome === 'tax-payable'
      ? formatBs(result.taxPayableBs)
      : result.outcome === 'tax-credit'
        ? formatBs(result.taxCreditBs)
        : formatBs(0);

  const heroSecondaryUt =
    result.outcome === 'tax-payable'
      ? formatUt(result.taxPayableUt, { maxDecimals: 2 })
      : result.outcome === 'tax-credit'
        ? formatUt(result.taxCreditUt, { maxDecimals: 2 })
        : formatUt(0);

  const heroSecondaryUsd =
    result.outcome === 'tax-payable'
      ? result.taxPayableUsd !== null
        ? formatUsd(result.taxPayableUsd)
        : '—'
      : result.outcome === 'tax-credit'
        ? result.taxCreditUsd !== null
          ? formatUsd(result.taxCreditUsd)
          : '—'
        : result.globalReferenceRateBs !== null
          ? formatUsd(0)
          : '—';

  const rebateDetailText =
    result.dependentCount === 0
      ? 'Personal'
      : result.dependentCount === 1
        ? 'Personal + 1 carga'
        : `Personal + ${result.dependentCount} cargas`;

  const focalFrameClass =
    result.outcome === 'tax-payable'
      ? `${styles.focalFrame} ${styles.focalFramePayable}`
      : `${styles.focalFrame} ${styles.focalFrameAccent}`;

  return (
    <aside className={styles.aside} aria-label="Resumen del cálculo de ISLR">
      <div className={focalFrameClass}>
        <cr-card variant="elevated" padding="sm">
          <div slot="header" className={styles.headerRow}>
            <cr-heading level={2} size="md">
              Resultado estimado ISLR
            </cr-heading>
            <div className={styles.headerBadges}>
              {regimeModeLabel ? (
                <cr-badge
                  variant={comparison?.regimeSelection === 'auto' ? 'mint' : 'violet'}
                  size="sm"
                >
                  {regimeModeLabel}
                </cr-badge>
              ) : null}
              <cr-badge variant="outline" size="sm">
                {regimeBadgeText}
              </cr-badge>
            </div>
          </div>

          <div className={styles.bodyStack}>
            {/* Art. 77 Mandatory Filing Status */}
            <cr-alert variant={filingAlert.variant} live="off" heading={filingAlert.heading}>
              {filingAlert.body}
            </cr-alert>

            {/* Compact Regime Comparison Callouts */}
            {showItemizedSavingsCallout && comparison ? (
              <div className={styles.savingsCallout} data-testid="summary-savings-callout">
                <span className={styles.calloutLabel}>Ahorro con desgravamen detallado</span>
                <span className={styles.calloutValue}>
                  {formatBs(comparison.savingsBs)} ·{' '}
                  {formatUt(comparison.savingsUt, { maxDecimals: 2 })}
                  {comparison.savingsUsd !== null ? ` · ${formatUsd(comparison.savingsUsd)}` : ''}
                </span>
              </div>
            ) : null}

            {showSuboptimalManualCallout && comparison ? (
              <div className={styles.suboptimalCallout} data-testid="summary-suboptimal-callout">
                <span className={styles.calloutLabel}>Selección manual</span>
                <span className={styles.calloutValueWarning}>
                  +{formatBs(comparison.manualSelectionPenaltyBs)} sobre el régimen óptimo
                </span>
              </div>
            ) : null}

            {/* Hero Final Outcome */}
            <div className={heroClassName} data-outcome={result.outcome}>
              <div className={styles.heroTopRow}>
                <span className={styles.heroLabel}>{heroLabel}</span>
                {result.outcome === 'tax-payable' ? (
                  <cr-badge variant="danger" size="sm" dot>
                    Saldo a pagar
                  </cr-badge>
                ) : result.outcome === 'tax-credit' ? (
                  <cr-badge variant="mint" size="sm" dot>
                    Crédito fiscal
                  </cr-badge>
                ) : (
                  <cr-badge variant="mint" size="sm" dot>
                    Exento / Saldado
                  </cr-badge>
                )}
              </div>

              <div className={primaryAmountClassName}>{heroPrimaryBs}</div>

              <div className={styles.heroSecondaryRow}>
                <div className={styles.heroMetricCell}>
                  <span className={styles.heroMetricLabel}>Equivalente UT</span>
                  <span className={styles.heroMetricValue}>{heroSecondaryUt}</span>
                </div>
                <div className={styles.heroMetricCell}>
                  <span className={styles.heroMetricLabel}>Referencia USD</span>
                  <span className={styles.heroMetricValue}>{heroSecondaryUsd}</span>
                </div>
              </div>

              {result.outcome === 'tax-credit' ? (
                <cr-text as="p" size="xs" tone="muted">
                  Tus retenciones, anticipos y créditos superan el impuesto del ejercicio; el
                  excedente queda como crédito fiscal / saldo a favor.
                </cr-text>
              ) : result.outcome === 'zero' ? (
                <cr-text as="p" size="xs" tone="muted">
                  {getZeroOutcomeNote(result)}
                </cr-text>
              ) : null}
            </div>

            {/* Compact Reactive Summary Lines */}
            <dl className={styles.summaryList} aria-label="Desglose resumido del cálculo">
              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>Enriquecimiento neto anual</dt>
                <dd className={styles.summaryValues}>
                  <span className={styles.valueBs}>{formatBs(result.annualNetEnrichmentBs)}</span>
                  <span className={styles.valueUt}>
                    {formatUt(result.annualNetEnrichmentUt, { maxDecimals: 2 })}
                  </span>
                </dd>
              </div>

              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>
                  <span>
                    Menos:{' '}
                    {result.deductionRegime === 'single'
                      ? 'Desgravamen único'
                      : 'Desgravamen detallado'}
                  </span>
                </dt>
                <dd className={styles.summaryValues}>
                  <span className={`${styles.valueBs} ${styles.valueBsSubtraction}`}>
                    {formatSubtractionBs(result.appliedDeductionBs)}
                  </span>
                  <span className={styles.valueUt}>
                    {formatUt(result.appliedDeductionUt, { maxDecimals: 2 })}
                  </span>
                </dd>
              </div>

              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>Enriquecimiento neto gravable</dt>
                <dd className={styles.summaryValues}>
                  <span className={styles.valueBs}>{formatBs(result.taxableEnrichmentBs)}</span>
                  <span className={styles.valueUt}>
                    {formatUt(result.taxableEnrichmentUt, { maxDecimals: 2 })}
                  </span>
                </dd>
              </div>

              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>
                  <span>Impuesto según Tarifa N° 1</span>
                  <div className={styles.termMeta}>
                    {result.matchedBracket ? (
                      <cr-badge variant="violet" size="sm">
                        Tramo {result.matchedBracket.id} ·{' '}
                        {formatPercent(result.matchedBracket.ratePercent)}
                      </cr-badge>
                    ) : (
                      <cr-badge variant="outline" size="sm">
                        Sin impuesto
                      </cr-badge>
                    )}
                  </div>
                </dt>
                <dd className={styles.summaryValues}>
                  <span className={styles.valueBs}>{formatBs(result.taxPerTariffBs)}</span>
                  <span className={styles.valueUt}>
                    {formatUt(result.taxPerTariffUt, { maxDecimals: 2 })}
                  </span>
                </dd>
              </div>

              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>
                  <span>Menos: Rebajas ({rebateDetailText})</span>
                  {result.unusedRebatesUt > 0 && result.taxPerTariffUt > 0 ? (
                    <cr-text as="span" size="xs" tone="muted">
                      Tope aplicado (de {formatUt(result.totalRebatesUt, { maxDecimals: 2 })})
                    </cr-text>
                  ) : null}
                </dt>
                <dd className={styles.summaryValues}>
                  <span className={`${styles.valueBs} ${styles.valueBsSubtraction}`}>
                    {formatSubtractionBs(result.appliedRebatesBs)}
                  </span>
                  <span className={styles.valueUt}>
                    {formatUt(result.appliedRebatesUt, { maxDecimals: 2 })}
                  </span>
                </dd>
              </div>

              <div className={`${styles.summaryRow} ${styles.summaryRowHighlight}`}>
                <dt className={`${styles.summaryTerm} ${styles.summaryTermStrong}`}>
                  <span>Impuesto del ejercicio</span>
                  {result.fiscalYearTaxUt > 0 ? (
                    <cr-text as="span" size="xs" tone="muted">
                      Tasa efectiva: {formatPercent(result.effectiveRatePercent, 2)}
                    </cr-text>
                  ) : null}
                </dt>
                <dd className={styles.summaryValues}>
                  <span className={`${styles.valueBs} ${styles.valueBsStrong}`}>
                    {formatBs(result.fiscalYearTaxBs)}
                  </span>
                  <span className={styles.valueUt}>
                    {formatUt(result.fiscalYearTaxUt, { maxDecimals: 2 })}
                  </span>
                </dd>
              </div>

              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>Menos: Retenciones, anticipos y créditos</dt>
                <dd className={styles.summaryValues}>
                  <span className={`${styles.valueBs} ${styles.valueBsSubtraction}`}>
                    {formatSubtractionBs(result.totalCreditsBs)}
                  </span>
                  <span className={styles.valueUt}>
                    {formatUt(result.totalCreditsUt, { maxDecimals: 2 })}
                  </span>
                </dd>
              </div>
            </dl>

            <div className={styles.footnote}>
              <div className={styles.quickJumpRow}>
                <cr-link href="#desglose-calculo" variant="accent" underline="hover">
                  Ver desglose paso a paso y Tarifa N° 1
                </cr-link>
              </div>
              <cr-text as="p" size="xs" tone="muted">
                Ejercicio {result.fiscalYear} · UT activa: {formatBs(result.utValueBs)}
                {result.globalReferenceRateBs !== null
                  ? ` · Referencia USD: ${formatRate(result.globalReferenceRateBs)}`
                  : ' · Sin tasa USD de referencia'}
              </cr-text>
            </div>
          </div>
        </cr-card>
      </div>
    </aside>
  );
}
