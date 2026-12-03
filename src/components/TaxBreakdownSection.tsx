import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/divider';
import '@carlosreyesdev/ui/text';
import { useMemo } from 'react';
import type { FiscalParameters } from '../domain/fiscal-parameters';
import type { IslrCalculationResult } from '../domain/islr';
import { formatBs } from '../domain/numeric';
import { buildTaxBreakdownModel, type TaxBreakdownModel } from '../domain/tax-breakdown';
import { Tarifa1BracketsTable } from './Tarifa1BracketsTable';
import styles from './TaxBreakdownSection.module.css';
import { TaxRateIndicatorsCard } from './TaxRateIndicatorsCard';
import { TaxStepBreakdownTable } from './TaxStepBreakdownTable';
import { TaxTermHelp } from './TaxTermHelp';

export interface TaxBreakdownSectionProps {
  result: IslrCalculationResult;
  fiscalParameters: FiscalParameters;
  /** Optional precomputed breakdown model from workspace state to avoid redundant calculation */
  model?: TaxBreakdownModel;
}

export function TaxBreakdownSection({
  result,
  fiscalParameters,
  model: providedModel,
}: TaxBreakdownSectionProps) {
  const model = useMemo(
    () => providedModel ?? buildTaxBreakdownModel(result, fiscalParameters),
    [providedModel, result, fiscalParameters],
  );

  const activeRegimeLabel =
    result.deductionRegime === 'single' ? 'Desgravamen único' : 'Desgravamen detallado';

  return (
    <div className={styles.section} data-testid="tax-breakdown-section">
      <div className={styles.metaRow}>
        <cr-text as="p" size="xs" tone="muted">
          Escala progresiva del Art. 50 y conciliación aritmética paso a paso.
        </cr-text>

        <div className={styles.badgesGroup}>
          <cr-badge variant={result.deductionRegime === 'itemized' ? 'mint' : 'outline'} size="sm">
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
  );
}
