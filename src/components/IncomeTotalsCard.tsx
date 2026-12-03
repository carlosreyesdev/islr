import type { ConsolidatedIncomeSummary } from '../domain/income';
import { formatBs, formatRate, formatUsd, formatUt } from '../domain/numeric';
import styles from './IncomeTotalsCard.module.css';

export interface IncomeTotalsCardProps {
  summary: ConsolidatedIncomeSummary;
  utValueBs: number;
}

export function IncomeTotalsCard({ summary, utValueBs }: IncomeTotalsCardProps) {
  const entryCount = summary.activeEntries.length;
  const entryCountLabel = entryCount === 1 ? '1 registro' : `${entryCount} registros`;

  const bsHint =
    summary.mode === 'itemized'
      ? entryCount === 1
        ? '1 registro consolidado en bolívares'
        : `${entryCount} registros consolidados en bolívares`
      : 'Total consolidado del ejercicio fiscal';

  const usdValue = summary.referenceTotalUsd !== null ? formatUsd(summary.referenceTotalUsd) : '—';

  const usdHint =
    summary.globalReferenceRateBs !== null
      ? `Tasa ref. ${formatRate(summary.globalReferenceRateBs)}`
      : 'Define una tasa BCV de referencia';

  return (
    <section className={styles.wrapper} aria-label="Totales consolidados de ingresos">
      <dl className={styles.ledgerGrid}>
        <div className={`${styles.ledgerCell} ${styles.ledgerCellPrimary}`}>
          <dt className={styles.ledgerLabel}>Ingresos anuales (Bs)</dt>
          <dd
            className={`${styles.ledgerValue} ${styles.ledgerValueAccent}`}
            data-testid="income-total-bs"
          >
            {formatBs(summary.totalIncomeBs)}
          </dd>
          <dd className={styles.ledgerHint}>{bsHint}</dd>
        </div>

        <div className={styles.ledgerCell}>
          <dt className={styles.ledgerLabel}>Equivalente en UT</dt>
          <dd className={styles.ledgerValue} data-testid="income-total-ut">
            {formatUt(summary.totalIncomeUt, { maxDecimals: 2 })}
          </dd>
          <dd className={styles.ledgerHint}>UT activa: {formatBs(utValueBs)}</dd>
        </div>

        <div className={styles.ledgerCell}>
          <dt className={styles.ledgerLabel}>Equivalente referencial (USD)</dt>
          <dd className={styles.ledgerValue} data-testid="income-total-usd">
            {usdValue}
          </dd>
          <dd className={styles.ledgerHint}>{usdHint}</dd>
        </div>
      </dl>

      {summary.mode === 'itemized' ? (
        <div className={styles.breakdownBar}>
          <span className={styles.breakdownItem}>
            <span className={styles.breakdownLabel}>Registros:</span> {entryCountLabel}
          </span>
          <span className={styles.breakdownSeparator} aria-hidden="true">
            ·
          </span>
          <span className={styles.breakdownItem}>
            <span className={styles.breakdownLabel}>Directo en Bs:</span>{' '}
            {formatBs(summary.totalDirectBsEntriesBs)}
          </span>
          <span className={styles.breakdownSeparator} aria-hidden="true">
            ·
          </span>
          <span className={styles.breakdownItem}>
            <span className={styles.breakdownLabel}>Convertido desde USD:</span>{' '}
            {formatBs(summary.totalConvertedUsdEntriesBs)} (
            {formatUsd(summary.totalOriginalUsdAmount)})
          </span>
        </div>
      ) : null}
    </section>
  );
}
