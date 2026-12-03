import '@carlosreyesdev/ui/accordion';
import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/drawer';
import '@carlosreyesdev/ui/input';
import '@carlosreyesdev/ui/text';
import { useState } from 'react';
import {
  type EditableBracketField,
  type FiscalParameters,
  type FiscalParametersDraft,
  type FiscalParametersValidationErrors,
  type FiscalScalarField,
  formatEffectiveDateEsVe,
  OFFICIAL_FISCAL_PARAMETERS,
} from '../domain/fiscal-parameters';
import { formatBs, utToBs } from '../domain/numeric';
import styles from './FiscalParametersDrawer.module.css';

export interface FiscalParametersDrawerProps {
  open: boolean;
  parameters: FiscalParameters;
  draft: FiscalParametersDraft;
  errors: FiscalParametersValidationErrors;
  hasErrors: boolean;
  isCustomized: boolean;
  onClose: () => void;
  onChangeScalar: (field: FiscalScalarField, rawValue: string) => void;
  onChangeBracket: (index: number, field: EditableBracketField, rawValue: string) => void;
  onRestoreDefaults: () => void;
}

function readInputEventValue(event: CustomEvent<{ value: string }>): string {
  if (typeof event.detail?.value === 'string') {
    return event.detail.value;
  }
  const target = event.currentTarget as (HTMLElement & { value?: string }) | null;
  return typeof target?.value === 'string' ? target.value : '';
}

export function FiscalParametersDrawer({
  open,
  parameters,
  draft,
  errors,
  hasErrors,
  isCustomized,
  onClose,
  onChangeScalar,
  onChangeBracket,
  onRestoreDefaults,
}: FiscalParametersDrawerProps) {
  const [openGroups, setOpenGroups] = useState({
    ut: true,
    deductions: true,
    brackets: true,
  });

  const formattedEffectiveDate = formatEffectiveDateEsVe(parameters.utReference.effectiveDate);

  const handleToggleGroup =
    (group: keyof typeof openGroups) => (event: CustomEvent<{ open: boolean }>) => {
      const nextOpen =
        typeof event.detail?.open === 'boolean' ? event.detail.open : !openGroups[group];
      setOpenGroups((prev) => ({ ...prev, [group]: nextOpen }));
    };

  const handleScalarInput =
    (field: FiscalScalarField) => (event: CustomEvent<{ value: string }>) => {
      onChangeScalar(field, readInputEventValue(event));
    };

  const handleBracketInput =
    (index: number, field: EditableBracketField) => (event: CustomEvent<{ value: string }>) => {
      onChangeBracket(index, field, readInputEventValue(event));
    };

  const formatUtBsHint = (amountUt: number) =>
    `Equivalente actual: ${formatBs(utToBs(amountUt, parameters.utValueBs))}`;

  return (
    <cr-drawer
      className={styles.drawer}
      open={open}
      placement="right"
      heading="Parámetros fiscales"
      closeLabel="Cerrar panel"
      oncr-close={onClose}
    >
      <div className={styles.content}>
        <div className={styles.alertsStack}>
          <cr-alert variant="info" live="off" heading="Referencia oficial precargada">
            Unidad Tributaria oficial: {formatBs(OFFICIAL_FISCAL_PARAMETERS.utValueBs)} (
            {parameters.utReference.gazetteReference}, vigente desde {formattedEffectiveDate}).
            Verifica si el SENIAT ha publicado una Gaceta Oficial más reciente y ajusta el valor si
            corresponde.
          </cr-alert>

          {hasErrors ? (
            <cr-alert variant="danger" heading="Revisa los campos marcados">
              Los valores con error no se aplican a los cálculos activos; se conservan los últimos
              parámetros válidos hasta corregirlos.
            </cr-alert>
          ) : null}

          {isCustomized && !hasErrors ? (
            <cr-alert variant="warning" heading="Parámetros personalizados activos">
              Estás simulando con valores distintos a los parámetros legales oficiales precargados.
            </cr-alert>
          ) : null}
        </div>

        <cr-accordion multiple data-testid="fiscal-parameters-accordion">
          <cr-accordion-item
            heading="Unidad Tributaria y umbrales de declaración"
            open={openGroups.ut}
            oncr-toggle={handleToggleGroup('ut')}
            data-testid="fiscal-group-ut"
          >
            <div className={styles.section}>
              <cr-text as="p" size="xs" tone="muted">
                Define el año fiscal, el valor de la UT en bolívares y los umbrales del Art. 77 de
                la Ley de ISLR.
              </cr-text>

              <div className={styles.fieldGrid}>
                <cr-input
                  name="fiscalYear"
                  label="Ejercicio fiscal"
                  type="text"
                  inputMode="numeric"
                  enterKeyHint="next"
                  autocomplete="off"
                  value={draft.fiscalYear}
                  hint="Año entero entre 1995 y 2100"
                  error={errors.fields.fiscalYear ?? ''}
                  oncr-input={handleScalarInput('fiscalYear')}
                />

                <cr-input
                  name="utValueBs"
                  label="Valor de la Unidad Tributaria (UT)"
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autocomplete="off"
                  value={draft.utValueBs}
                  hint={`Valor oficial vigente: ${formatBs(OFFICIAL_FISCAL_PARAMETERS.utValueBs)}`}
                  error={errors.fields.utValueBs ?? ''}
                  oncr-input={handleScalarInput('utValueBs')}
                >
                  <span slot="suffix" className={styles.unitTag}>
                    Bs.
                  </span>
                </cr-input>

                <cr-input
                  name="filingThresholdNetUt"
                  label="Umbral enriquecimiento neto obligatorio (UT)"
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autocomplete="off"
                  value={draft.filingThresholdNetUt}
                  hint={formatUtBsHint(parameters.filingThresholdNetUt)}
                  error={errors.fields.filingThresholdNetUt ?? ''}
                  oncr-input={handleScalarInput('filingThresholdNetUt')}
                >
                  <span slot="suffix" className={styles.unitTag}>
                    UT
                  </span>
                </cr-input>

                <cr-input
                  name="filingThresholdGrossUt"
                  label="Umbral ingresos brutos obligatorio (UT)"
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autocomplete="off"
                  value={draft.filingThresholdGrossUt}
                  hint={formatUtBsHint(parameters.filingThresholdGrossUt)}
                  error={errors.fields.filingThresholdGrossUt ?? ''}
                  oncr-input={handleScalarInput('filingThresholdGrossUt')}
                >
                  <span slot="suffix" className={styles.unitTag}>
                    UT
                  </span>
                </cr-input>
              </div>
            </div>
          </cr-accordion-item>

          <cr-accordion-item
            heading="Desgravámenes, topes de vivienda y rebajas"
            open={openGroups.deductions}
            oncr-toggle={handleToggleGroup('deductions')}
            data-testid="fiscal-group-deductions"
          >
            <div className={styles.section}>
              <cr-text as="p" size="xs" tone="muted">
                Valores en Unidades Tributarias conforme a los artículos 59, 60 y 61 de la Ley de
                ISLR.
              </cr-text>

              <div className={styles.fieldGrid}>
                <cr-input
                  name="singleDeductionUt"
                  label="Desgravamen único (UT)"
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autocomplete="off"
                  value={draft.singleDeductionUt}
                  hint={formatUtBsHint(parameters.singleDeductionUt)}
                  error={errors.fields.singleDeductionUt ?? ''}
                  oncr-input={handleScalarInput('singleDeductionUt')}
                >
                  <span slot="suffix" className={styles.unitTag}>
                    UT
                  </span>
                </cr-input>

                <cr-input
                  name="mortgageInterestCapUt"
                  label="Tope intereses vivienda principal (UT)"
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autocomplete="off"
                  value={draft.mortgageInterestCapUt}
                  hint={formatUtBsHint(parameters.mortgageInterestCapUt)}
                  error={errors.fields.mortgageInterestCapUt ?? ''}
                  oncr-input={handleScalarInput('mortgageInterestCapUt')}
                >
                  <span slot="suffix" className={styles.unitTag}>
                    UT
                  </span>
                </cr-input>

                <cr-input
                  name="rentCapUt"
                  label="Tope alquiler vivienda principal (UT)"
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autocomplete="off"
                  value={draft.rentCapUt}
                  hint={formatUtBsHint(parameters.rentCapUt)}
                  error={errors.fields.rentCapUt ?? ''}
                  oncr-input={handleScalarInput('rentCapUt')}
                >
                  <span slot="suffix" className={styles.unitTag}>
                    UT
                  </span>
                </cr-input>

                <cr-input
                  name="personalRebateUt"
                  label="Rebaja personal (UT)"
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autocomplete="off"
                  value={draft.personalRebateUt}
                  hint={formatUtBsHint(parameters.personalRebateUt)}
                  error={errors.fields.personalRebateUt ?? ''}
                  oncr-input={handleScalarInput('personalRebateUt')}
                >
                  <span slot="suffix" className={styles.unitTag}>
                    UT
                  </span>
                </cr-input>

                <cr-input
                  name="dependentRebateUt"
                  label="Rebaja por carga familiar (UT)"
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autocomplete="off"
                  value={draft.dependentRebateUt}
                  hint={formatUtBsHint(parameters.dependentRebateUt)}
                  error={errors.fields.dependentRebateUt ?? ''}
                  oncr-input={handleScalarInput('dependentRebateUt')}
                >
                  <span slot="suffix" className={styles.unitTag}>
                    UT
                  </span>
                </cr-input>
              </div>
            </div>
          </cr-accordion-item>

          <cr-accordion-item
            heading="Tarifa N° 1 — Tramos progresivos (Art. 50)"
            open={openGroups.brackets}
            oncr-toggle={handleToggleGroup('brackets')}
            data-testid="fiscal-group-brackets"
          >
            <div className={styles.section}>
              <cr-text as="p" size="xs" tone="muted">
                8 tramos progresivos expresados en UT. El límite inferior de cada tramo se vincula
                automáticamente con el límite superior del tramo anterior.
              </cr-text>

              <div className={styles.bracketsList}>
                {draft.brackets.map((bracket, index) => {
                  const isLast = index === draft.brackets.length - 1;
                  const bracketError = errors.brackets[index];
                  const lowerBoundText =
                    index === 0 ? 'Desde 0 UT' : `Más de ${bracket.lowerBoundUt || '—'} UT`;

                  return (
                    <fieldset
                      key={bracket.id}
                      className={styles.bracketRow}
                      aria-label={`Tramo ${bracket.id}`}
                    >
                      <div className={styles.bracketHeader}>
                        <span className={styles.bracketTitle}>Tramo {bracket.id}</span>
                        <span className={styles.bracketLower}>{lowerBoundText}</span>
                      </div>

                      {bracketError?.lowerBoundUt ? (
                        <span className={styles.bracketLowerError} role="alert">
                          {bracketError.lowerBoundUt}
                        </span>
                      ) : null}

                      <div className={styles.bracketFields}>
                        {isLast ? (
                          <div className={styles.unboundedBox}>
                            <span className={styles.unboundedLabel}>Hasta (UT)</span>
                            <span className={styles.unboundedValue}>En adelante</span>
                          </div>
                        ) : (
                          <cr-input
                            size="sm"
                            name={`bracket-${bracket.id}-upper`}
                            label="Hasta (UT)"
                            type="text"
                            inputMode="decimal"
                            enterKeyHint="next"
                            autocomplete="off"
                            value={bracket.upperBoundUt}
                            error={bracketError?.upperBoundUt ?? ''}
                            oncr-input={handleBracketInput(index, 'upperBoundUt')}
                          />
                        )}

                        <cr-input
                          size="sm"
                          name={`bracket-${bracket.id}-rate`}
                          label="Tasa (%)"
                          type="text"
                          inputMode="decimal"
                          enterKeyHint="next"
                          autocomplete="off"
                          value={bracket.ratePercent}
                          error={bracketError?.ratePercent ?? ''}
                          oncr-input={handleBracketInput(index, 'ratePercent')}
                        />

                        <cr-input
                          size="sm"
                          name={`bracket-${bracket.id}-subtrahend`}
                          label="Sustraendo (UT)"
                          type="text"
                          inputMode="decimal"
                          enterKeyHint="done"
                          autocomplete="off"
                          value={bracket.subtrahendUt}
                          error={bracketError?.subtrahendUt ?? ''}
                          oncr-input={handleBracketInput(index, 'subtrahendUt')}
                        />
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            </div>
          </cr-accordion-item>
        </cr-accordion>
      </div>

      <div slot="footer" className={styles.footerActions}>
        <cr-button
          variant="outline"
          disabled={!isCustomized && !hasErrors}
          oncr-click={onRestoreDefaults}
        >
          Restaurar valores oficiales
        </cr-button>
        <cr-button variant="primary" oncr-click={onClose}>
          Cerrar
        </cr-button>
      </div>
    </cr-drawer>
  );
}
