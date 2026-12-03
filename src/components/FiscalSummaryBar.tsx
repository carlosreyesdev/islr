import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/text';
import {
  type FiscalParameters,
  formatEffectiveDateEsVe,
  OFFICIAL_FISCAL_PARAMETERS,
} from '../domain/fiscal-parameters';
import { formatBs, formatUt, utToBs } from '../domain/numeric';
import styles from './FiscalSummaryBar.module.css';
import { TaxTermHelp } from './TaxTermHelp';

export interface FiscalSummaryBarProps {
  parameters: FiscalParameters;
  isCustomized: boolean;
  hasErrors: boolean;
  onOpenDrawer: () => void;
  onRestoreDefaults: () => void;
}

export function FiscalSummaryBar({
  parameters,
  isCustomized,
  hasErrors,
  onOpenDrawer,
  onRestoreDefaults,
}: FiscalSummaryBarProps) {
  const singleDeductionBs = utToBs(parameters.singleDeductionUt, parameters.utValueBs);
  const formattedEffectiveDate = formatEffectiveDateEsVe(parameters.utReference.effectiveDate);
  const isUtModified = parameters.utValueBs !== OFFICIAL_FISCAL_PARAMETERS.utValueBs;

  return (
    <section aria-label="Resumen de parámetros fiscales" className={styles.strip}>
      <div className={styles.bar}>
        <div className={styles.infoColumn}>
          <div className={styles.metricsRow}>
            <div className={styles.metricItem}>
              <span className={styles.metricLabel}>UT vigente</span>
              <TaxTermHelp termId="ut" placement="bottom" align="start" />
              <span className={`${styles.metricValue} ${styles.metricAccent}`}>
                {formatBs(parameters.utValueBs)}
              </span>
            </div>

            <span className={styles.metricSeparator} aria-hidden="true" />

            <div className={styles.metricItem}>
              <span className={styles.metricLabel}>Desgravamen único</span>
              <span className={styles.metricValue}>
                {formatUt(parameters.singleDeductionUt)} · {formatBs(singleDeductionBs)}
              </span>
            </div>

            <div className={styles.badgesGroup}>
              {isCustomized ? (
                <cr-badge variant="warning" size="sm" dot>
                  Parámetros personalizados
                </cr-badge>
              ) : (
                <cr-badge variant="outline" size="sm">
                  Valores oficiales
                </cr-badge>
              )}
              {hasErrors ? (
                <cr-badge variant="danger" size="sm" dot>
                  Valores con error
                </cr-badge>
              ) : null}
            </div>
          </div>

          <cr-text as="p" size="xs" tone="muted" className={styles.referenceText}>
            {parameters.utReference.gazetteReference} — Vigente desde {formattedEffectiveDate}
            {isUtModified ? ' (valor de UT ajustado manualmente)' : ''}
          </cr-text>
        </div>

        <div className={styles.actionsColumn}>
          {isCustomized || hasErrors ? (
            <cr-button variant="ghost" size="sm" oncr-click={onRestoreDefaults}>
              Restaurar
            </cr-button>
          ) : null}
          <cr-button variant="outline" size="sm" oncr-click={onOpenDrawer}>
            Configurar parámetros
          </cr-button>
        </div>
      </div>
    </section>
  );
}
