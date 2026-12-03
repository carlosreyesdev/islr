import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/divider';
import '@carlosreyesdev/ui/text';
import type { IslrCalculationResult } from '../domain/islr';
import type { DeductionComparisonResult } from '../domain/itemized-deductions';
import { formatBs, formatPercent, formatUsd, formatUt } from '../domain/numeric';
import styles from './TaxResultSummaryCard.module.css';

export interface TaxResultSummaryCardProps {
  result: IslrCalculationResult;
  comparison?: DeductionComparisonResult;
  onNavigateToBreakdown?: () => void;
  onOpenSaveDialog?: () => void;
  onOpenShareDialog?: () => void;
  onCopySummary?: () => void;
}

function formatSubtractionBs(amountBs: number): string {
  if (amountBs <= 0) {
    return formatBs(0);
  }
  return `−${formatBs(amountBs)}`;
}

function getFilingMessage(result: IslrCalculationResult): {
  mandatory: boolean;
  badgeText: string;
  explanation: string;
} {
  const { filingObligation } = result;
  const netUt = formatUt(filingObligation.annualNetEnrichmentUt, { maxDecimals: 2 });
  const grossUt = formatUt(filingObligation.annualGrossIncomeUt, { maxDecimals: 2 });
  const netThreshold = formatUt(filingObligation.netThresholdUt, { maxDecimals: 0 });
  const grossThreshold = formatUt(filingObligation.grossThresholdUt, { maxDecimals: 0 });

  if (!filingObligation.isMandatory) {
    const creditSuffix =
      result.outcome === 'tax-credit' ? ' Puedes declarar para registrar tu saldo a favor.' : '';

    return {
      mandatory: false,
      badgeText: 'No obligado a declarar',
      explanation: `Por debajo del umbral legal (más de ${netThreshold} netos o ${grossThreshold} brutos).${creditSuffix}`,
    };
  }

  if (filingObligation.reason === 'mandatory-gross') {
    return {
      mandatory: true,
      badgeText: 'Obligado a declarar',
      explanation: `Tus ingresos brutos (${grossUt}) superan el umbral legal de ${grossThreshold} (Art. 77).`,
    };
  }

  return {
    mandatory: true,
    badgeText: 'Obligado a declarar',
    explanation: `Tu ingreso anual (${netUt}) supera el umbral legal de ${netThreshold} (Art. 77).`,
  };
}

function getOutcomeNote(result: IslrCalculationResult): string | null {
  if (result.outcome === 'tax-credit') {
    return 'Tus retenciones, anticipos y créditos superan el impuesto del ejercicio; la diferencia queda a tu favor.';
  }
  if (result.outcome !== 'zero') {
    return null;
  }
  if (result.annualNetEnrichmentBs === 0) {
    return 'Escribe tu ingreso anual para estimar el impuesto en tiempo real.';
  }
  if (result.creditsCoveredTax) {
    return 'El impuesto del ejercicio quedó cubierto por tus retenciones, anticipos y créditos fiscales.';
  }
  if (result.taxableEnrichmentUt === 0) {
    return 'El desgravamen cubre por completo tu ingreso anual (base gravable: 0 UT).';
  }
  if (result.unusedRebatesUt > 0) {
    return `Tus rebajas cubren el impuesto según tarifa. El excedente (${formatUt(result.unusedRebatesUt, { maxDecimals: 2 })}) no genera saldo a favor.`;
  }
  return 'Tus rebajas cubren exactamente el impuesto según tarifa.';
}

export function TaxResultSummaryCard({
  result,
  comparison,
  onNavigateToBreakdown,
  onOpenSaveDialog,
  onOpenShareDialog,
  onCopySummary,
}: TaxResultSummaryCardProps) {
  const filing = getFilingMessage(result);
  const outcomeNote = getOutcomeNote(result);

  const showItemizedSavingsCallout =
    Boolean(comparison) &&
    !comparison?.isTie &&
    (comparison?.savingsBs ?? 0) > 0 &&
    comparison?.activeRegime === 'itemized' &&
    !comparison?.isSuboptimalManualSelection;

  const showSuboptimalManualCallout = Boolean(comparison?.isSuboptimalManualSelection);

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

  const primaryFigureClass =
    result.outcome === 'tax-payable'
      ? `${styles.heroFigure} ${styles.figurePayable}`
      : result.outcome === 'tax-credit'
        ? `${styles.heroFigure} ${styles.figureCredit}`
        : styles.heroFigure;

  const rebateDetailText =
    result.dependentCount === 0
      ? 'Personal'
      : result.dependentCount === 1
        ? 'Personal + 1 carga'
        : `Personal + ${result.dependentCount} cargas`;

  const hasQuickActions = Boolean(onOpenSaveDialog || onOpenShareDialog || onCopySummary);

  return (
    <section
      aria-label="Resumen del cálculo de ISLR"
      data-outcome={result.outcome}
      data-testid="tax-result-summary-card"
    >
      <cr-card variant="elevated" padding="md">
        <div slot="header" className={styles.headerRow}>
          <cr-text as="span" size="sm" weight="medium" tone="secondary">
            {heroLabel}
          </cr-text>

          <div className={styles.badgesRow}>
            {result.outcome === 'tax-credit' ? (
              <cr-badge variant="mint" size="sm" dot>
                Crédito fiscal
              </cr-badge>
            ) : null}
            <cr-badge
              variant={filing.mandatory ? 'warning' : 'outline'}
              size="sm"
              dot={filing.mandatory}
              data-testid="filing-status-badge"
            >
              {filing.badgeText}
            </cr-badge>
          </div>
        </div>

        <div className={styles.bodyStack}>
          <div className={styles.heroStack}>
            <div className={primaryFigureClass} data-testid="result-primary-bs">
              {heroPrimaryBs}
            </div>

            <div className={styles.metricsLine}>
              <cr-text as="span" size="sm" weight="medium" mono>
                {heroSecondaryUt}
              </cr-text>
              <span className={styles.metricItem}>
                <cr-text as="span" size="xs" tone="muted">
                  Ref.
                </cr-text>
                <cr-text as="span" size="sm" weight="medium" mono>
                  {heroSecondaryUsd}
                </cr-text>
              </span>
              {result.fiscalYearTaxUt > 0 ? (
                <span className={styles.metricItem}>
                  <cr-text as="span" size="xs" tone="muted">
                    Tasa efectiva
                  </cr-text>
                  <cr-text as="span" size="sm" weight="medium" mono>
                    {formatPercent(result.effectiveRatePercent, 2)}
                  </cr-text>
                </span>
              ) : null}
            </div>
          </div>

          <cr-alert
            variant={filing.mandatory ? 'warning' : 'info'}
            live="off"
            data-testid="filing-status-explanation"
          >
            {filing.explanation}
          </cr-alert>

          {outcomeNote ? (
            <cr-text as="p" size="xs" tone="muted">
              {outcomeNote}
            </cr-text>
          ) : null}

          {showItemizedSavingsCallout && comparison ? (
            <cr-alert variant="success" live="off" data-testid="summary-savings-callout">
              Ahorro con gastos deducibles: <strong>{formatBs(comparison.savingsBs)}</strong> (
              {formatUt(comparison.savingsUt, { maxDecimals: 2 })})
            </cr-alert>
          ) : null}

          {showSuboptimalManualCallout && comparison ? (
            <cr-alert variant="warning" live="off" data-testid="summary-suboptimal-callout">
              Régimen manual seleccionado:{' '}
              <strong>+{formatBs(comparison.manualSelectionPenaltyBs)}</strong> frente al óptimo
            </cr-alert>
          ) : null}

          <cr-divider />

          <dl className={styles.summaryList} aria-label="Resumen del cálculo">
            <div className={styles.summaryRow}>
              <dt className={styles.summaryTerm}>
                <cr-text as="span" size="xs" tone="secondary">
                  Ingreso anual
                </cr-text>
              </dt>
              <dd className={styles.summaryValues}>
                <cr-text as="span" size="xs" weight="medium" mono>
                  {formatBs(result.annualNetEnrichmentBs)}
                </cr-text>
                <span className={styles.valueUt}>
                  <cr-text as="span" size="xs" tone="muted" mono>
                    {formatUt(result.annualNetEnrichmentUt, { maxDecimals: 2 })}
                  </cr-text>
                </span>
              </dd>
            </div>

            <div className={styles.summaryRow}>
              <dt className={styles.summaryTerm}>
                <cr-text as="span" size="xs" tone="secondary">
                  {result.deductionRegime === 'single'
                    ? 'Desgravamen único'
                    : 'Gastos deducibles (detallado)'}
                </cr-text>
              </dt>
              <dd className={styles.summaryValues}>
                <cr-text as="span" size="xs" tone="secondary" mono>
                  {formatSubtractionBs(result.appliedDeductionBs)}
                </cr-text>
                <span className={styles.valueUt}>
                  <cr-text as="span" size="xs" tone="muted" mono>
                    {formatUt(result.appliedDeductionUt, { maxDecimals: 2 })}
                  </cr-text>
                </span>
              </dd>
            </div>

            <div className={styles.summaryRow}>
              <dt className={styles.summaryTerm}>
                <cr-text as="span" size="xs" tone="secondary">
                  Impuesto según Tarifa N° 1
                </cr-text>
                {result.matchedBracket ? (
                  <cr-badge variant="violet" size="sm">
                    Tramo {result.matchedBracket.id} ·{' '}
                    {formatPercent(result.matchedBracket.ratePercent)}
                  </cr-badge>
                ) : (
                  <cr-badge variant="outline" size="sm">
                    Exento
                  </cr-badge>
                )}
              </dt>
              <dd className={styles.summaryValues}>
                <cr-text as="span" size="xs" weight="medium" mono>
                  {formatBs(result.taxPerTariffBs)}
                </cr-text>
                <span className={styles.valueUt}>
                  <cr-text as="span" size="xs" tone="muted" mono>
                    {formatUt(result.taxPerTariffUt, { maxDecimals: 2 })}
                  </cr-text>
                </span>
              </dd>
            </div>

            {result.taxPerTariffUt > 0 || result.dependentCount > 0 ? (
              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>
                  <cr-text as="span" size="xs" tone="secondary">
                    Rebajas ({rebateDetailText})
                  </cr-text>
                </dt>
                <dd className={styles.summaryValues}>
                  <cr-text as="span" size="xs" tone="secondary" mono>
                    {formatSubtractionBs(result.appliedRebatesBs)}
                  </cr-text>
                  <span className={styles.valueUt}>
                    <cr-text as="span" size="xs" tone="muted" mono>
                      {formatUt(result.appliedRebatesUt, { maxDecimals: 2 })}
                    </cr-text>
                  </span>
                </dd>
              </div>
            ) : null}

            {result.totalCreditsBs > 0 ? (
              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>
                  <cr-text as="span" size="xs" tone="secondary">
                    Retenciones, anticipos y créditos
                  </cr-text>
                </dt>
                <dd className={styles.summaryValues}>
                  <cr-text as="span" size="xs" tone="secondary" mono>
                    {formatSubtractionBs(result.totalCreditsBs)}
                  </cr-text>
                  <span className={styles.valueUt}>
                    <cr-text as="span" size="xs" tone="muted" mono>
                      {formatUt(result.totalCreditsUt, { maxDecimals: 2 })}
                    </cr-text>
                  </span>
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        {hasQuickActions || onNavigateToBreakdown ? (
          <div slot="footer" className={styles.footerRow}>
            <div className={styles.quickActions}>
              {onOpenSaveDialog ? (
                <cr-button variant="ghost" size="sm" oncr-click={onOpenSaveDialog}>
                  Guardar
                </cr-button>
              ) : null}
              {onOpenShareDialog ? (
                <cr-button variant="ghost" size="sm" oncr-click={onOpenShareDialog}>
                  Compartir
                </cr-button>
              ) : null}
              {onCopySummary ? (
                <cr-button variant="ghost" size="sm" oncr-click={onCopySummary}>
                  Copiar
                </cr-button>
              ) : null}
            </div>

            {onNavigateToBreakdown ? (
              <cr-button
                variant="ghost"
                size="sm"
                oncr-click={onNavigateToBreakdown}
                data-testid="result-breakdown-link"
              >
                Ver desglose completo
              </cr-button>
            ) : null}
          </div>
        ) : null}
      </cr-card>
    </section>
  );
}
