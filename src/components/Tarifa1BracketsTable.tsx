import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/text';
import { formatBs, formatPercent, formatUt } from '../domain/numeric';
import type { Tarifa1BracketRow, TaxRateIndicators } from '../domain/tax-breakdown';
import styles from './Tarifa1BracketsTable.module.css';
import { TaxTermHelp } from './TaxTermHelp';

export interface Tarifa1BracketsTableProps {
  brackets: readonly Tarifa1BracketRow[];
  rates: TaxRateIndicators;
  taxableEnrichmentUt: number;
  taxableEnrichmentBs: number;
}

function getStatusBadge(status: Tarifa1BracketRow['status']): {
  label: string;
  variant: 'mint' | 'violet' | 'outline' | 'default';
  dot?: boolean;
} {
  switch (status) {
    case 'active':
      return { label: 'Tramo activo', variant: 'mint', dot: true };
    case 'passed':
      return { label: 'Superado', variant: 'default' };
    case 'upcoming':
      return { label: 'Siguiente', variant: 'outline' };
    case 'inactive-exempt':
      return { label: 'Exento', variant: 'outline' };
  }
}

export function Tarifa1BracketsTable({
  brackets,
  rates,
  taxableEnrichmentUt,
  taxableEnrichmentBs,
}: Tarifa1BracketsTableProps) {
  const margin = rates.nextBracketMargin;

  return (
    <div className={styles.subsection}>
      <div className={styles.subsectionHeader}>
        <div className={styles.headerCopy}>
          <cr-heading level={3} size="sm">
            Escala progresiva — Tarifa N° 1 (Art. 50)
          </cr-heading>
          <cr-text as="p" size="xs" tone="muted">
            Tramos aplicables a personas naturales residentes según enriquecimiento neto gravable en
            Unidades Tributarias (UT).
          </cr-text>
        </div>

        {rates.activeBracketId !== null ? (
          <cr-badge variant="mint" size="sm" dot>
            Tramo {rates.activeBracketId} · {formatPercent(rates.marginalRatePercent)}
          </cr-badge>
        ) : (
          <cr-badge variant="outline" size="sm">
            Sin tramo gravable
          </cr-badge>
        )}
      </div>

      {rates.isExemptOrNoTaxableIncome ? (
        <cr-alert
          variant="info"
          live="off"
          heading="Exento / Sin enriquecimiento neto gravable (0 UT)"
          data-testid="tarifa1-exempt-alert"
        >
          {rates.exemptReason === 'covered-by-deduction'
            ? 'Tu desgravamen cubre la totalidad del enriquecimiento neto anual. Ningún tramo de la Tarifa N° 1 resulta gravado en este escenario.'
            : 'Aún no registras enriquecimiento neto gravable positivo. Ningún tramo de la Tarifa N° 1 se encuentra activo.'}
        </cr-alert>
      ) : rates.isTopBracket ? (
        <div className={styles.statusStrip} data-testid="tarifa1-status-strip">
          <div className={styles.statusGroup}>
            <span className={styles.statusLabel}>Enriquecimiento gravable</span>
            <span className={styles.statusValue}>
              {formatUt(taxableEnrichmentUt, { maxDecimals: 2 })} · {formatBs(taxableEnrichmentBs)}
            </span>
          </div>
          <div className={styles.statusGroup}>
            <span className={styles.statusLabel}>Posición en escala</span>
            <span className={styles.statusValueAccent}>
              Tramo {rates.activeBracketId} ({formatPercent(rates.marginalRatePercent)}) · Tramo
              máximo de la Tarifa N° 1
            </span>
          </div>
        </div>
      ) : margin ? (
        <div className={styles.statusStrip} data-testid="tarifa1-status-strip">
          <div className={styles.statusGroup}>
            <span className={styles.statusLabel}>Enriquecimiento gravable</span>
            <span className={styles.statusValue}>
              {formatUt(taxableEnrichmentUt, { maxDecimals: 2 })} · {formatBs(taxableEnrichmentBs)}
            </span>
          </div>
          <div className={styles.statusGroup}>
            <span className={styles.statusLabel}>Margen hacia el Tramo {margin.nextBracketId}</span>
            <span className={styles.statusValueAccent}>
              {margin.isAtUpperBoundary
                ? `En el límite superior (${formatUt(margin.currentUpperBoundUt, { maxDecimals: 2 })}) · Próximo tramo: ${formatPercent(margin.nextBracketRatePercent)}`
                : `Faltan ${formatUt(margin.remainingUt, { maxDecimals: 2 })} (${formatBs(margin.remainingBs)}) para alcanzar el Tramo ${margin.nextBracketId} (${formatPercent(margin.nextBracketRatePercent)})`}
            </span>
          </div>
        </div>
      ) : null}

      <section
        className={styles.tableScrollRegion}
        aria-label="Tabla de tramos de la Tarifa N° 1"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard-scrollable overflow container (WCAG 2.1.1)
        tabIndex={0}
        data-testid="tarifa1-brackets-table"
      >
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col" className={styles.colBracket}>
                Tramo
              </th>
              <th scope="col" className={styles.colRange}>
                Rango gravable (UT / Bs)
              </th>
              <th scope="col" className={styles.colNumeric}>
                Tasa
              </th>
              <th scope="col" className={styles.colNumeric}>
                <span className={styles.thWithHelp}>
                  <span>Sustraendo</span>
                  <TaxTermHelp termId="sustraendo" placement="top" align="end" />
                </span>
              </th>
              <th scope="col" className={styles.colStatus}>
                Estado
              </th>
            </tr>
          </thead>
          <tbody>
            {brackets.map((row) => {
              const badge = getStatusBadge(row.status);
              const rowClass = row.isActive
                ? `${styles.row} ${styles.rowActive}`
                : row.status === 'passed'
                  ? `${styles.row} ${styles.rowPassed}`
                  : styles.row;

              return (
                <tr
                  key={row.id}
                  className={rowClass}
                  data-bracket-id={row.id}
                  data-active={row.isActive ? 'true' : 'false'}
                  aria-current={row.isActive ? 'true' : undefined}
                >
                  <td className={styles.colBracket}>
                    <span className={row.isActive ? styles.bracketNumActive : styles.bracketNum}>
                      Tramo {row.id}
                    </span>
                  </td>
                  <td className={styles.colRange}>
                    <div className={styles.rangeCell}>
                      <span className={styles.rangeUt}>{row.rangeLabelUt}</span>
                      <span className={styles.rangeBs}>{row.rangeLabelBs}</span>
                    </div>
                  </td>
                  <td className={`${styles.colNumeric} ${styles.rateCell}`}>
                    {formatPercent(row.ratePercent)}
                  </td>
                  <td className={styles.colNumeric}>
                    <div className={styles.subtrahendCell}>
                      <span className={styles.subtrahendUt}>
                        {formatUt(row.subtrahendUt, { maxDecimals: 2 })}
                      </span>
                      <span className={styles.subtrahendBs}>{formatBs(row.subtrahendBs)}</span>
                    </div>
                  </td>
                  <td className={styles.colStatus}>
                    <div className={styles.statusCell}>
                      <div className={styles.miniBarTrack} aria-hidden="true">
                        <div
                          className={
                            row.isActive
                              ? `${styles.miniBarFill} ${styles.miniBarFillActive}`
                              : styles.miniBarFill
                          }
                          style={{ width: `${row.fillPercent}%` }}
                        />
                      </div>
                      <cr-badge variant={badge.variant} size="sm" dot={badge.dot}>
                        {badge.label}
                      </cr-badge>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
