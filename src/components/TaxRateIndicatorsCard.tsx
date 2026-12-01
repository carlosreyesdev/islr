import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/text';
import { formatBs, formatPercent, formatUsd, formatUt } from '../domain/numeric';
import type { TaxRateIndicators } from '../domain/tax-breakdown';
import styles from './TaxRateIndicatorsCard.module.css';
import { TaxTermHelp } from './TaxTermHelp';

export interface TaxRateIndicatorsCardProps {
  rates: TaxRateIndicators;
}

export function TaxRateIndicatorsCard({ rates }: TaxRateIndicatorsCardProps) {
  const effectiveRateLabel = formatPercent(rates.effectiveRatePercent, 2);
  const marginalRateLabel = formatPercent(rates.marginalRatePercent);
  const spreadLabel = formatPercent(rates.rateSpreadPercent, 2);

  const margin = rates.nextBracketMargin;

  let marginPrimaryValue: string;
  let marginDetailText: string;
  let marginBadgeVariant: 'mint' | 'violet' | 'warning' | 'outline' = 'outline';
  let marginBadgeText: string;

  if (rates.isExemptOrNoTaxableIncome) {
    marginPrimaryValue = 'Exento';
    marginDetailText =
      rates.exemptReason === 'covered-by-deduction'
        ? 'El desgravamen cubre por completo tu enriquecimiento neto anual (0 UT gravables).'
        : 'Ingresa tus ingresos anuales para calcular el margen hacia el siguiente tramo.';
    marginBadgeVariant = 'mint';
    marginBadgeText = '0 UT gravables';
  } else if (rates.isTopBracket) {
    marginPrimaryValue = 'Tramo máximo';
    marginDetailText = `Alícuota máxima de la Tarifa N° 1 (${marginalRateLabel}); no existe un tramo superior.`;
    marginBadgeVariant = 'violet';
    marginBadgeText = `Tramo ${rates.activeBracketId ?? 8}`;
  } else if (margin) {
    marginPrimaryValue = formatUt(margin.remainingUt, { maxDecimals: 2 });
    const bsAndUsd =
      margin.remainingUsd !== null
        ? `${formatBs(margin.remainingBs)} · ${formatUsd(margin.remainingUsd)}`
        : formatBs(margin.remainingBs);

    if (margin.isAtUpperBoundary) {
      marginDetailText = `Límite superior del tramo (${formatUt(margin.currentUpperBoundUt, { maxDecimals: 2 })}). Cualquier ingreso adicional entra al Tramo ${margin.nextBracketId} (${formatPercent(margin.nextBracketRatePercent)}).`;
      marginBadgeVariant = 'warning';
      marginBadgeText = `Límite Tramo ${margin.nextBracketId}`;
    } else {
      marginDetailText = `${bsAndUsd} disponibles antes de pasar al Tramo ${margin.nextBracketId} (${formatPercent(margin.nextBracketRatePercent)}).`;
      marginBadgeVariant = 'mint';
      marginBadgeText = `Hacia Tramo ${margin.nextBracketId}`;
    }
  } else {
    marginPrimaryValue = '—';
    marginDetailText = 'Sin tramo superior configurado.';
    marginBadgeVariant = 'outline';
    marginBadgeText = 'Sin tramo';
  }

  return (
    <div className={styles.wrapper} data-testid="tax-rate-indicators">
      <div className={styles.kpiGrid}>
        {/* Effective Tax Rate KPI */}
        <div
          className={`${styles.kpiCard} ${styles.kpiCardAccent}`}
          data-testid="kpi-effective-rate"
        >
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabelGroup}>
              <span className={styles.kpiLabel}>Tasa efectiva</span>
              <TaxTermHelp termId="tasa-efectiva" />
            </span>
            <cr-badge variant="mint" size="sm">
              Carga real
            </cr-badge>
          </div>
          <div className={`${styles.kpiValue} ${styles.kpiValueAccent}`}>{effectiveRateLabel}</div>
          <cr-text as="p" size="xs" tone="muted">
            Impuesto del ejercicio ÷ Enriquecimiento neto anual
          </cr-text>
        </div>

        {/* Marginal Tax Rate KPI */}
        <div className={styles.kpiCard} data-testid="kpi-marginal-rate">
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabelGroup}>
              <span className={styles.kpiLabel}>Tasa marginal</span>
              <TaxTermHelp termId="tasa-marginal" />
            </span>
            {rates.activeBracketId !== null ? (
              <cr-badge variant="violet" size="sm">
                Tramo {rates.activeBracketId}
              </cr-badge>
            ) : (
              <cr-badge variant="outline" size="sm">
                Sin tramo
              </cr-badge>
            )}
          </div>
          <div className={styles.kpiValue}>{marginalRateLabel}</div>
          <cr-text as="p" size="xs" tone="muted">
            {rates.activeBracketId !== null
              ? `Alícuota aplicada a la última fracción gravable (Tarifa N° 1)`
              : 'Sin tramo gravable activo en la Tarifa N° 1'}
          </cr-text>
        </div>

        {/* Next Bracket Margin KPI */}
        <div className={styles.kpiCard} data-testid="kpi-next-bracket-margin">
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Margen al siguiente tramo</span>
            <cr-badge variant={marginBadgeVariant} size="sm">
              {marginBadgeText}
            </cr-badge>
          </div>
          <div className={styles.kpiValue}>{marginPrimaryValue}</div>
          <cr-text as="p" size="xs" tone="muted">
            {marginDetailText}
          </cr-text>
        </div>
      </div>

      {/* Compact Effective vs. Marginal Rate Comparison Bar */}
      <div className={styles.comparisonBarCard} data-testid="rate-comparison-bar">
        <div className={styles.comparisonHeader}>
          <span className={styles.comparisonTitle}>
            Comparativa tasa efectiva vs. tasa marginal
          </span>
          <span className={styles.comparisonValues}>
            Efectiva <strong>{effectiveRateLabel}</strong> · Marginal{' '}
            <strong>{marginalRateLabel}</strong>
            {rates.marginalRatePercent > 0 ? ` (−${spreadLabel} pts)` : ''}
          </span>
        </div>

        <div
          className={styles.barTrack}
          role="img"
          aria-label={`Tasa efectiva de ${effectiveRateLabel} frente a una tasa marginal de ${marginalRateLabel}`}
        >
          <div
            className={styles.barFill}
            style={{ width: `${rates.effectiveShareOfMarginalPercent}%` }}
          />
        </div>

        <cr-text as="p" size="xs" tone="muted">
          {rates.marginalRatePercent > 0
            ? `Gracias al desgravamen, el sustraendo progresivo y las rebajas, tu tasa efectiva (${effectiveRateLabel}) es ${spreadLabel} puntos porcentuales menor que tu tasa marginal (${marginalRateLabel}).`
            : 'Sin enriquecimiento neto gravable: tanto tu tasa efectiva (0,00%) como tu tasa marginal (0%) se mantienen en cero.'}
        </cr-text>
      </div>
    </div>
  );
}
