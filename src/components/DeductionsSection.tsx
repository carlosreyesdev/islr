import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/divider';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/radio';
import '@carlosreyesdev/ui/segmented-control';
import type { SegmentedOption } from '@carlosreyesdev/ui/segmented-control';
import '@carlosreyesdev/ui/text';
import type { FiscalParameters } from '../domain/fiscal-parameters';
import type {
  DeductionComparisonResult,
  DeductionRegimeSelection,
  HousingDeductionType,
  ItemizedDeductionFieldKey,
  ItemizedDeductionsDraft,
  ResolvedItemizedDeductions,
} from '../domain/itemized-deductions';
import { formatBs, formatUt, utToBs } from '../domain/numeric';
import type { DatedMonetaryPatch } from '../hooks/useDeductions';
import { DeductionComparisonPanel } from './DeductionComparisonPanel';
import { DeductionExpenseField } from './DeductionExpenseField';
import styles from './DeductionsSection.module.css';
import { readCrEventValue } from './IncomeEntryRow';
import { TaxTermHelp } from './TaxTermHelp';

const REGIME_SEGMENT_OPTIONS: SegmentedOption[] = [
  { value: 'auto', label: 'Automático' },
  { value: 'single', label: 'Único' },
  { value: 'itemized', label: 'Detallado' },
];

export interface DeductionsSectionProps {
  fiscalParameters: FiscalParameters;
  draft: ItemizedDeductionsDraft;
  resolved: ResolvedItemizedDeductions;
  comparison: DeductionComparisonResult;
  onChangeRegimeSelection: (selection: DeductionRegimeSelection) => void;
  onChangeHousingType: (housingType: HousingDeductionType) => void;
  onUpdateField: (field: ItemizedDeductionFieldKey, patch: DatedMonetaryPatch) => void;
  onRevertFieldRate: (field: ItemizedDeductionFieldKey) => void;
}

export function DeductionsSection({
  fiscalParameters,
  draft,
  resolved,
  comparison,
  onChangeRegimeSelection,
  onChangeHousingType,
  onUpdateField,
  onRevertFieldRate,
}: DeductionsSectionProps) {
  const singleDeductionUt = fiscalParameters.singleDeductionUt;
  const singleDeductionBs = utToBs(singleDeductionUt, fiscalParameters.utValueBs);

  const handleRegimeChange = (event: CustomEvent<{ value: string }>) => {
    const next = readCrEventValue(event);
    if (next === 'auto' || next === 'single' || next === 'itemized') {
      onChangeRegimeSelection(next);
    }
  };

  const handleHousingTypeChange = (event: CustomEvent<{ value: string }>) => {
    const next = readCrEventValue(event);
    if (next === 'none' || next === 'mortgage' || next === 'rent') {
      onChangeHousingType(next);
    }
  };

  const thresholdDeltaText =
    comparison.deductionDeltaUt > 0
      ? `Supera el único por +${formatUt(comparison.deductionDeltaUt, { maxDecimals: 2 })}`
      : comparison.deductionDeltaUt < 0
        ? `Faltan ${formatUt(Math.abs(comparison.deductionDeltaUt), { maxDecimals: 2 })} para superar el único`
        : 'Iguala el desgravamen único';

  const activeHousingCapInfo =
    resolved.housing.type !== 'none'
      ? {
          capUt: resolved.housing.capUt,
          capBs: resolved.housing.capBs,
          enteredUt: resolved.housing.enteredUt,
          enteredBs: resolved.housing.enteredBs,
          allowedUt: resolved.housing.allowedUt,
          allowedBs: resolved.housing.allowedBs,
          excessUt: resolved.housing.excessUt,
          excessBs: resolved.housing.excessBs,
          isCapped: resolved.housing.isCapped,
        }
      : undefined;

  return (
    <section id="seccion-desgravamenes" tabIndex={-1} aria-labelledby="deductions-section-heading">
      <cr-card variant="outlined" padding="md">
        <div slot="header" className={styles.headerRow}>
          <div className={styles.headerCopy}>
            <div className={styles.headingWithHelp}>
              <span className={styles.stepPrefix} aria-hidden="true">
                02
              </span>
              <cr-heading id="deductions-section-heading" level={2} size="md">
                Desgravámenes (Art. 59 y 60)
              </cr-heading>
              <TaxTermHelp termId="desgravamen" placement="bottom" align="start" />
            </div>
            <cr-text as="p" size="xs" tone="muted">
              Registra tus gastos deducibles en Bs o USD y compara automáticamente contra el
              desgravamen único ({formatUt(singleDeductionUt, { maxDecimals: 2 })}).
            </cr-text>
          </div>

          <div className={styles.regimeControlWrap}>
            <span className={styles.controlLabel}>Régimen activo</span>
            <cr-segmented-control
              label="Régimen de desgravamen"
              size="sm"
              options={REGIME_SEGMENT_OPTIONS}
              value={draft.regimeSelection}
              oncr-change={handleRegimeChange}
            />
          </div>
        </div>

        <div className={styles.bodyStack}>
          {/* Documentation Reminder (Art. 59 vs. Art. 60) */}
          <cr-alert variant="info" live="off" heading="Respaldo documental">
            El <strong>desgravamen detallado (Art. 59)</strong> requiere conservar facturas fiscales
            emitidas en Venezuela. El{' '}
            <strong>
              desgravamen único ({formatUt(singleDeductionUt, { maxDecimals: 2 })} ·{' '}
              {formatBs(singleDeductionBs)})
            </strong>{' '}
            no requiere presentar ni resguardar comprobantes.
          </cr-alert>

          {/* Itemized Deductions Subsection (Art. 59) */}
          <div className={styles.subsection}>
            <div className={styles.subsectionHeader}>
              <cr-heading level={3} size="sm">
                Desgravamen detallado (Art. 59)
              </cr-heading>
              <span className={styles.legalRef}>Anexo DPN-R-25</span>
            </div>

            <div className={styles.summaryStrip} data-testid="itemized-summary-strip">
              <div className={styles.summaryStripGroup}>
                <span className={styles.summaryStripLabel}>Total detallado aplicable</span>
                <span className={styles.summaryStripValue}>
                  {formatBs(resolved.totalAllowedBs)} ·{' '}
                  {formatUt(resolved.totalAllowedUt, { maxDecimals: 2 })}
                </span>
              </div>
              <span
                className={
                  comparison.deductionDeltaUt > 0
                    ? `${styles.thresholdDelta} ${styles.thresholdDeltaPositive}`
                    : styles.thresholdDelta
                }
              >
                {thresholdDeltaText}
              </span>
            </div>

            <div className={styles.fieldsList}>
              <DeductionExpenseField
                name="education"
                label="Institutos docentes en Venezuela"
                hint="Matrículas y mensualidades del contribuyente y descendientes menores de 25 años en institutos docentes del país."
                draft={draft.education}
                resolved={resolved.education}
                onUpdate={(patch) => onUpdateField('education', patch)}
                onRevertRate={() => onRevertFieldRate('education')}
              />

              <DeductionExpenseField
                name="hcmInsurance"
                label="Primas de seguros HCM"
                hint="Primas de seguro de hospitalización, cirugía y maternidad pagadas a empresas domiciliadas en Venezuela."
                draft={draft.hcmInsurance}
                resolved={resolved.hcmInsurance}
                onUpdate={(patch) => onUpdateField('hcmInsurance', patch)}
                onRevertRate={() => onRevertFieldRate('hcmInsurance')}
              />

              <DeductionExpenseField
                name="medicalServices"
                label="Servicios médicos, odontológicos y de hospitalización"
                hint="Gastos médicos, odontológicos y de hospitalización prestados en el país no reembolsados por el seguro."
                draft={draft.medicalServices}
                resolved={resolved.medicalServices}
                onUpdate={(patch) => onUpdateField('medicalServices', patch)}
                onRevertRate={() => onRevertFieldRate('medicalServices')}
              />

              {/* Primary Residence Housing Block (Mutually Exclusive) */}
              <div className={styles.housingBlock} data-testid="housing-deduction-block">
                <div className={styles.housingHeader}>
                  <span className={styles.housingTitle}>
                    Vivienda principal (mutuamente excluyente)
                  </span>
                  <span className={styles.legalRef}>Elige una sola opción</span>
                </div>

                <cr-radio-group
                  name="housingType"
                  label="Selecciona el tipo de gasto de vivienda principal"
                  value={draft.housingType}
                  orientation="vertical"
                  oncr-change={handleHousingTypeChange}
                >
                  <cr-radio class={styles.housingRadio} value="none">
                    No declarar gastos de vivienda principal
                  </cr-radio>
                  <cr-radio class={styles.housingRadio} value="mortgage">
                    Intereses de préstamo hipotecario de vivienda principal (tope{' '}
                    {formatUt(fiscalParameters.mortgageInterestCapUt, { maxDecimals: 2 })})
                  </cr-radio>
                  <cr-radio class={styles.housingRadio} value="rent">
                    Alquiler de vivienda principal (tope{' '}
                    {formatUt(fiscalParameters.rentCapUt, { maxDecimals: 2 })})
                  </cr-radio>
                </cr-radio-group>

                <cr-text as="p" size="xs" tone="muted">
                  Solo puedes deducir intereses hipotecarios o alquiler de vivienda principal, nunca
                  ambos en el mismo ejercicio (Art. 59).
                </cr-text>

                {draft.housingType === 'mortgage' && resolved.housing.activeField ? (
                  <div className={styles.nestedFieldWrap}>
                    <DeductionExpenseField
                      name="mortgage"
                      label="Intereses de préstamo hipotecario de vivienda principal"
                      hint={`Intereses pagados por adquisición de vivienda principal en Venezuela. Tope legal activo: ${formatUt(resolved.housing.capUt, { maxDecimals: 2 })} (${formatBs(resolved.housing.capBs)}).`}
                      draft={draft.mortgage}
                      resolved={resolved.housing.activeField}
                      capInfo={activeHousingCapInfo}
                      onUpdate={(patch) => onUpdateField('mortgage', patch)}
                      onRevertRate={() => onRevertFieldRate('mortgage')}
                    />
                  </div>
                ) : null}

                {draft.housingType === 'rent' && resolved.housing.activeField ? (
                  <div className={styles.nestedFieldWrap}>
                    <DeductionExpenseField
                      name="rent"
                      label="Alquiler de vivienda principal"
                      hint={`Cánones de arrendamiento pagados por vivienda principal del contribuyente. Tope legal activo: ${formatUt(resolved.housing.capUt, { maxDecimals: 2 })} (${formatBs(resolved.housing.capBs)}).`}
                      draft={draft.rent}
                      resolved={resolved.housing.activeField}
                      capInfo={activeHousingCapInfo}
                      onUpdate={(patch) => onUpdateField('rent', patch)}
                      onRevertRate={() => onRevertFieldRate('rent')}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <cr-divider />

          {/* Reactive Single vs. Itemized Comparison */}
          <DeductionComparisonPanel
            comparison={comparison}
            hasAnyItemizedExpense={resolved.hasAnyEnteredAmount}
            onSelectRegime={onChangeRegimeSelection}
          />
        </div>
      </cr-card>
    </section>
  );
}
