import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/divider';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/text';
import { useMemo } from 'react';
import type { FiscalParameters } from '../domain/fiscal-parameters';
import type { IslrCalculationResult } from '../domain/islr';
import { formatBs } from '../domain/numeric';
import { buildTaxBreakdownModel } from '../domain/tax-breakdown';
import { Tarifa1BracketsTable } from './Tarifa1BracketsTable';
import styles from './TaxBreakdownSection.module.css';
import { TaxRateIndicatorsCard } from './TaxRateIndicatorsCard';
import { TaxStepBreakdownTable } from './TaxStepBreakdownTable';
import { TaxTermHelp } from './TaxTermHelp';

export interface TaxBreakdownSectionProps {
  result: IslrCalculationResult;
  fiscalParameters: FiscalParameters;
}

export function TaxBreakdownSection({ result, fiscalParameters }: TaxBreakdownSectionProps) {
  const model = useMemo(
    () => buildTaxBreakdownModel(result, fiscalParameters),
    [result, fiscalParameters],
  );

  const activeRegimeLabel =
    result.deductionRegime === 'single' ? 'Desgravamen único' : 'Desgravamen detallado';

  return (
    <section
      id="desglose-calculo"
      tabIndex={-1}
      className={styles.section}
      aria-labelledby="tax-breakdown-heading"
      data-testid="tax-breakdown-section"
    >
      <cr-card variant="outlined" padding="md">
        <div slot="header" className={styles.headerRow}>
          <div className={styles.headerCopy}>
            <div className={styles.headingLine}>
              <span className={styles.stepPrefix} aria-hidden="true">
                04
              </span>
              <cr-heading id="tax-breakdown-heading" level={2} size="md">
                Desglose del cálculo y Tarifa N° 1
              </cr-heading>
            </div>
            <cr-text as="p" size="xs" tone="muted">
              Revisa cada paso aritmético, compara tu tasa efectiva frente a tu tasa marginal y
              verifica tu tramo en la escala progresiva del Art. 50.
            </cr-text>
          </div>

          <div className={styles.headerMeta}>
            <cr-badge
              variant={result.deductionRegime === 'itemized' ? 'mint' : 'outline'}
              size="sm"
            >
              {activeRegimeLabel}
            </cr-badge>
            <span className={styles.utBadgeGroup}>
              <cr-badge variant="outline" size="sm">
                Ejercicio {result.fiscalYear} · UT {formatBs(result.utValueBs)}
              </cr-badge>
              <TaxTermHelp termId="ut" placement="bottom" align="end" />
            </span>
          </div>
        </div>

        <div className={styles.bodyStack}>
          <TaxRateIndicatorsCard rates={model.rates} />

          <cr-divider />

          <TaxStepBreakdownTable
            steps={model.steps}
            globalReferenceRateBs={result.globalReferenceRateBs}
          />

          <cr-divider />

          <Tarifa1BracketsTable
            brackets={model.brackets}
            rates={model.rates}
            taxableEnrichmentUt={result.taxableEnrichmentUt}
            taxableEnrichmentBs={result.taxableEnrichmentBs}
          />
        </div>
      </cr-card>
    </section>
  );
}
