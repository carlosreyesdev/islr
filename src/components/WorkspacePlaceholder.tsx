import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/stat';
import '@carlosreyesdev/ui/text';
import type { FiscalParameters } from '../domain/fiscal-parameters';
import { formatBs, formatPercent, formatUt, utToBs } from '../domain/numeric';
import styles from '../styles/layout.module.css';

export interface WorkspacePlaceholderProps {
  parameters: FiscalParameters;
}

export function WorkspacePlaceholder({ parameters }: WorkspacePlaceholderProps) {
  const { utValueBs, brackets } = parameters;
  const minRate = brackets.reduce(
    (acc, bracket) => Math.min(acc, bracket.ratePercent),
    brackets[0]?.ratePercent ?? 0,
  );
  const maxRate = brackets.reduce(
    (acc, bracket) => Math.max(acc, bracket.ratePercent),
    brackets[0]?.ratePercent ?? 0,
  );
  const maxSubtrahend = brackets.reduce((acc, bracket) => Math.max(acc, bracket.subtrahendUt), 0);

  return (
    <cr-card variant="outlined" padding="lg">
      <div slot="header" className={styles.cardHeaderRow}>
        <cr-heading level={2} size="md">
          Declaración Definitiva Anual — Ejercicio {parameters.fiscalYear}
        </cr-heading>
        <cr-badge variant="outline" size="sm">
          Art. 50 · Ley de ISLR
        </cr-badge>
      </div>

      <div className={styles.cardBodyStack}>
        <cr-text as="p" size="base" tone="secondary" measure="wide">
          Vista reactiva de los parámetros vigentes aplicados al simulador del Impuesto Sobre la
          Renta anual para personas naturales residentes en Venezuela.
        </cr-text>

        <div className={styles.statsGrid}>
          <cr-stat
            label="Unidad Tributaria (UT)"
            value={formatBs(utValueBs)}
            hint={`Ejercicio fiscal ${parameters.fiscalYear}`}
          />

          <cr-stat
            label="Desgravamen único"
            value={formatBs(utToBs(parameters.singleDeductionUt, utValueBs))}
            hint={`${formatUt(parameters.singleDeductionUt)} · Art. 60`}
          />

          <cr-stat
            label="Umbral neto obligatorio"
            value={formatBs(utToBs(parameters.filingThresholdNetUt, utValueBs))}
            hint={`${formatUt(parameters.filingThresholdNetUt)} · Bruto ${formatUt(parameters.filingThresholdGrossUt)} (${formatBs(utToBs(parameters.filingThresholdGrossUt, utValueBs))})`}
          />

          <cr-stat
            label="Rebajas (personal / carga)"
            value={`${formatUt(parameters.personalRebateUt)} / ${formatUt(parameters.dependentRebateUt)}`}
            hint={`${formatBs(utToBs(parameters.personalRebateUt, utValueBs))} · ${formatBs(utToBs(parameters.dependentRebateUt, utValueBs))}`}
          />

          <cr-stat
            label="Topes de vivienda"
            value={`${formatUt(parameters.mortgageInterestCapUt)} / ${formatUt(parameters.rentCapUt)}`}
            hint={`Intereses ${formatBs(utToBs(parameters.mortgageInterestCapUt, utValueBs))} · Alquiler ${formatBs(utToBs(parameters.rentCapUt, utValueBs))}`}
          />

          <cr-stat
            label={`Tarifa N° 1 (${brackets.length} tramos)`}
            value={`${formatPercent(minRate)} – ${formatPercent(maxRate)}`}
            hint={`Sustraendo máx. ${formatUt(maxSubtrahend)}`}
          />
        </div>
      </div>
    </cr-card>
  );
}
