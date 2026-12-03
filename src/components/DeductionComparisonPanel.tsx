import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/text';
import type { IslrCalculationResult } from '../domain/islr';
import type {
  DeductionComparisonResult,
  DeductionRegimeSelection,
} from '../domain/itemized-deductions';
import { formatBs, formatUsd, formatUt } from '../domain/numeric';
import styles from './DeductionComparisonPanel.module.css';

export interface DeductionComparisonPanelProps {
  comparison: DeductionComparisonResult;
  hasAnyItemizedExpense: boolean;
  onSelectRegime: (selection: DeductionRegimeSelection) => void;
}

function getFinalBalanceDisplay(result: IslrCalculationResult): {
  label: string;
  bsText: string;
  utText: string;
  toneClass: string | undefined;
} {
  if (result.outcome === 'tax-payable') {
    return {
      label: 'Impuesto a pagar',
      bsText: formatBs(result.taxPayableBs),
      utText: formatUt(result.taxPayableUt, { maxDecimals: 2 }),
      toneClass: styles.valuePayable,
    };
  }
  if (result.outcome === 'tax-credit') {
    return {
      label: 'Saldo a favor',
      bsText: formatBs(result.taxCreditBs),
      utText: formatUt(result.taxCreditUt, { maxDecimals: 2 }),
      toneClass: styles.valueCredit,
    };
  }
  return {
    label: 'Sin impuesto a pagar',
    bsText: formatBs(0),
    utText: formatUt(0),
    toneClass: styles.valueNeutral,
  };
}

interface RegimeCardProps {
  regime: 'single' | 'itemized';
  title: string;
  subtitle: string;
  result: IslrCalculationResult;
  isRecommended: boolean;
  isActive: boolean;
}

function RegimeComparisonCard({
  regime,
  title,
  subtitle,
  result,
  isRecommended,
  isActive,
}: RegimeCardProps) {
  const balance = getFinalBalanceDisplay(result);

  const cardClass = [
    styles.regimeCard,
    isRecommended ? styles.regimeCardRecommended : '',
    isActive ? styles.regimeCardActive : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article
      className={cardClass}
      data-regime-card={regime}
      data-recommended={isRecommended ? 'true' : 'false'}
      data-active={isActive ? 'true' : 'false'}
    >
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleBlock}>
          <span className={styles.cardTitle}>{title}</span>
          <cr-text as="p" size="xs" tone="muted">
            {subtitle}
          </cr-text>
        </div>

        <div className={styles.cardBadges}>
          {isRecommended ? (
            <cr-badge variant="mint" size="sm" dot>
              Recomendado
            </cr-badge>
          ) : null}
          {isActive ? (
            <cr-badge variant="violet" size="sm">
              Activo
            </cr-badge>
          ) : null}
        </div>
      </div>

      <dl className={styles.metricList}>
        <div className={styles.metricRow}>
          <dt className={styles.metricTerm}>Desgravamen total</dt>
          <dd className={styles.metricValues}>
            <span className={styles.metricPrimary}>
              {formatUt(result.configuredDeductionUt, { maxDecimals: 2 })}
            </span>
            <span className={styles.metricSecondary}>{formatBs(result.configuredDeductionBs)}</span>
          </dd>
        </div>

        <div className={styles.metricRow}>
          <dt className={styles.metricTerm}>Enriquecimiento neto gravable</dt>
          <dd className={styles.metricValues}>
            <span className={styles.metricPrimary}>
              {formatUt(result.taxableEnrichmentUt, { maxDecimals: 2 })}
            </span>
            <span className={styles.metricSecondary}>{formatBs(result.taxableEnrichmentBs)}</span>
          </dd>
        </div>

        <div className={styles.metricRow}>
          <dt className={styles.metricTerm}>Impuesto del ejercicio</dt>
          <dd className={styles.metricValues}>
            <span className={styles.metricPrimary}>{formatBs(result.fiscalYearTaxBs)}</span>
            <span className={styles.metricSecondary}>
              {formatUt(result.fiscalYearTaxUt, { maxDecimals: 2 })}
            </span>
          </dd>
        </div>

        <div className={`${styles.metricRow} ${styles.metricRowFinal}`}>
          <dt className={styles.metricTerm}>
            <span>Saldo final</span>
            <span className={styles.balanceSubLabel}>{balance.label}</span>
          </dt>
          <dd className={styles.metricValues}>
            <span className={`${styles.metricPrimary} ${balance.toneClass ?? ''}`}>
              {balance.bsText}
            </span>
            <span className={styles.metricSecondary}>{balance.utText}</span>
          </dd>
        </div>
      </dl>
    </article>
  );
}

export function DeductionComparisonPanel({
  comparison,
  hasAnyItemizedExpense,
  onSelectRegime,
}: DeductionComparisonPanelProps) {
  const {
    recommendation,
    optimalRegime,
    activeRegime,
    isTie,
    isSuboptimalManualSelection,
    singleResult,
    itemizedResult,
    savingsBs,
    savingsUt,
    savingsUsd,
    manualSelectionPenaltyBs,
    manualSelectionPenaltyUt,
    manualSelectionPenaltyUsd,
  } = comparison;

  const formattedSavingsUsd = savingsUsd !== null ? formatUsd(savingsUsd) : '—';
  const formattedPenaltyUsd =
    manualSelectionPenaltyUsd !== null ? ` · ${formatUsd(manualSelectionPenaltyUsd)}` : '';

  const bannerClassName = isTie
    ? `${styles.recommendationBanner} ${styles.bannerNeutral}`
    : `${styles.recommendationBanner} ${styles.bannerRecommended}`;

  const bannerTitle =
    recommendation === 'itemized'
      ? 'Recomendado: Desgravamen detallado'
      : recommendation === 'single'
        ? 'Recomendado: Desgravamen único'
        : recommendation === 'tie-zero-tax'
          ? 'Empate sin impuesto (Bs. 0,00 en ambos regímenes)'
          : 'Empate técnico (mismo impuesto en ambos regímenes)';

  const bannerDescription = (() => {
    if (recommendation === 'itemized') {
      return 'Tus gastos deducibles comprobados superan el desgravamen único y reducen tu impuesto del ejercicio.';
    }
    if (recommendation === 'single') {
      if (!hasAnyItemizedExpense) {
        return `Sin gastos detallados registrados, el desgravamen único (${formatUt(singleResult.configuredDeductionUt, { maxDecimals: 2 })} · ${formatBs(singleResult.configuredDeductionBs)}) reduce más tu impuesto y no requiere facturas.`;
      }
      return 'El desgravamen único supera el total de gastos detallados aplicables y no requiere facturas de soporte.';
    }
    if (recommendation === 'tie-zero-tax') {
      return 'Ambos regímenes generan Bs. 0,00 de impuesto del ejercicio. No existe ahorro tributario y el desgravamen único no requiere facturas.';
    }
    return 'Ambos regímenes producen exactamente el mismo impuesto. En modo automático se prioriza el desgravamen único por no requerir facturas de soporte.';
  })();

  const optimalRegimeLabel =
    optimalRegime === 'itemized' ? 'Desgravamen detallado' : 'Desgravamen único';

  return (
    <div className={styles.panel} data-testid="deduction-comparison">
      <div className={styles.panelHeader}>
        <cr-heading level={3} size="sm">
          Comparativa: Único vs. Detallado
        </cr-heading>
        <cr-badge variant="outline" size="sm">
          Art. 59 vs. Art. 60
        </cr-badge>
      </div>

      {/* Recommendation & Savings Banner */}
      <div className={bannerClassName} data-recommendation={recommendation}>
        <div className={styles.bannerTop}>
          <div className={styles.bannerCopy}>
            <span className={styles.bannerHeading}>{bannerTitle}</span>
            <cr-text as="p" size="xs" tone="secondary">
              {bannerDescription}
            </cr-text>
          </div>
          {!isTie ? (
            <cr-badge variant="mint" size="sm" dot>
              Óptimo
            </cr-badge>
          ) : (
            <cr-badge variant="outline" size="sm">
              Sin diferencia
            </cr-badge>
          )}
        </div>

        <dl className={styles.savingsGrid}>
          <div className={styles.savingsCell}>
            <dt className={styles.savingsLabel}>Ahorro en Bs</dt>
            <dd className={styles.savingsValue} data-testid="comparison-savings-bs">
              {formatBs(savingsBs)}
            </dd>
          </div>
          <div className={styles.savingsCell}>
            <dt className={styles.savingsLabel}>Ahorro en UT</dt>
            <dd className={styles.savingsValue} data-testid="comparison-savings-ut">
              {formatUt(savingsUt, { maxDecimals: 2 })}
            </dd>
          </div>
          <div className={styles.savingsCell}>
            <dt className={styles.savingsLabel}>Ahorro ref. USD</dt>
            <dd className={styles.savingsValue} data-testid="comparison-savings-usd">
              {formattedSavingsUsd}
            </dd>
          </div>
        </dl>
      </div>

      {/* Suboptimal Manual Override Warning */}
      {isSuboptimalManualSelection ? (
        <cr-alert
          variant="warning"
          live="off"
          heading="Selección manual con mayor impuesto"
          data-testid="suboptimal-regime-warning"
        >
          <div className={styles.warningContent}>
            <span>
              Elegiste manualmente un régimen que genera{' '}
              <strong>
                +{formatBs(manualSelectionPenaltyBs)} (
                {formatUt(manualSelectionPenaltyUt, { maxDecimals: 2 })}
                {formattedPenaltyUsd})
              </strong>{' '}
              adicionales frente a <strong>{optimalRegimeLabel}</strong>.
            </span>
            <div>
              <cr-button variant="outline" size="sm" oncr-click={() => onSelectRegime('auto')}>
                Usar automático
              </cr-button>
            </div>
          </div>
        </cr-alert>
      ) : null}

      {/* Side-by-Side Comparison Cards */}
      <div className={styles.cardsGrid}>
        <RegimeComparisonCard
          regime="single"
          title="Desgravamen único"
          subtitle="Art. 60 · Sin comprobantes"
          result={singleResult}
          isRecommended={!isTie && optimalRegime === 'single'}
          isActive={activeRegime === 'single'}
        />

        <RegimeComparisonCard
          regime="itemized"
          title="Desgravamen detallado"
          subtitle="Art. 59 · Requiere facturas"
          result={itemizedResult}
          isRecommended={!isTie && optimalRegime === 'itemized'}
          isActive={activeRegime === 'itemized'}
        />
      </div>
    </div>
  );
}
