import '@carlosreyesdev/ui/stat';
import '@carlosreyesdev/ui/text';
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
      ? `${entryCountLabel} consolidados en bolívares`
      : 'Total consolidado del ejercicio fiscal';

  const usdValue = summary.referenceTotalUsd !== null ? formatUsd(summary.referenceTotalUsd) : '—';

  const usdHint =
    summary.globalReferenceRateBs !== null
      ? `Tasa ref. ${formatRate(summary.globalReferenceRateBs)}`
      : 'Define una tasa BCV de referencia';

  return (
    <section className={styles.wrapper} aria-label="Totales consolidados de ingresos">
      <div className={styles.kpiGrid}>
        <cr-stat
          label="Ingresos anuales (Bs)"
          value={formatBs(summary.totalIncomeBs)}
          hint={bsHint}
        />

        <cr-stat
          label="Equivalente en UT"
          value={formatUt(summary.totalIncomeUt, { maxDecimals: 2 })}
          hint={`UT activa: ${formatBs(utValueBs)}`}
        />

        <cr-stat label="Equivalente referencial (USD)" value={usdValue} hint={usdHint} />
      </div>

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
