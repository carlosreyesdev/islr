import '@carlosreyesdev/ui/button';
import type { IslrCalculationResult } from '../domain/islr';
import type { DeductionComparisonResult } from '../domain/itemized-deductions';
import { formatBs, formatUsd } from '../domain/numeric';
import styles from './MobileStickySummaryBar.module.css';

export interface MobileStickySummaryBarProps {
  result: IslrCalculationResult;
  comparison: DeductionComparisonResult;
  visible: boolean;
  onNavigateToBreakdown: () => void;
}

function getRegimeSummaryText(comparison: DeductionComparisonResult): string {
  const activeName = comparison.activeRegime === 'itemized' ? 'Detallado' : 'Único';
  const optimalName = comparison.optimalRegime === 'itemized' ? 'Detallado' : 'Único';

  if (comparison.isTie) {
    return `Régimen: Desgravamen ${activeName.toLowerCase()}`;
  }

  if (comparison.activeRegime === comparison.optimalRegime) {
    return `Óptimo: ${optimalName}`;
  }

  return `Recomendado: ${optimalName}`;
}

export function MobileStickySummaryBar({
  result,
  comparison,
  visible,
  onNavigateToBreakdown,
}: MobileStickySummaryBarProps) {
  if (!visible) {
    return null;
  }

  const outcomeLabel =
    result.outcome === 'tax-payable'
      ? 'Impuesto a pagar'
      : result.outcome === 'tax-credit'
        ? 'Saldo a favor'
        : 'Sin impuesto a pagar';

  const primaryBs =
    result.outcome === 'tax-payable'
      ? formatBs(result.taxPayableBs)
      : result.outcome === 'tax-credit'
        ? formatBs(result.taxCreditBs)
        : formatBs(0);

  const referenceUsd =
    result.outcome === 'tax-payable'
      ? result.taxPayableUsd
      : result.outcome === 'tax-credit'
        ? result.taxCreditUsd
        : result.globalReferenceRateBs !== null
          ? 0
          : null;

  const amountToneClass =
    result.outcome === 'tax-payable'
      ? styles.amountPayable
      : result.outcome === 'tax-credit'
        ? styles.amountCredit
        : styles.amountZero;

  const regimeText = getRegimeSummaryText(comparison);

  return (
    <section
      className={`${styles.bar} no-print`}
      aria-label="Resumen rápido del resultado ISLR"
      data-testid="mobile-sticky-summary-bar"
      data-outcome={result.outcome}
    >
      <div className={styles.inner}>
        <div className={styles.readout}>
          <div className={styles.primaryRow}>
            <span className={styles.outcomeLabel}>{outcomeLabel}</span>
            <span
              className={`${styles.amountBs} ${amountToneClass}`}
              data-testid="mobile-summary-amount"
            >
              {primaryBs}
            </span>
          </div>
          <div className={styles.metaRow} data-testid="mobile-summary-regime">
            <span>{regimeText}</span>
            {referenceUsd !== null ? (
              <span className={styles.usdRef}>· {formatUsd(referenceUsd)}</span>
            ) : null}
          </div>
        </div>

        <div className={styles.actionWrap}>
          <cr-button
            variant="primary"
            size="sm"
            oncr-click={onNavigateToBreakdown}
            data-testid="mobile-summary-breakdown-btn"
          >
            Ver desglose
          </cr-button>
        </div>
      </div>
    </section>
  );
}
