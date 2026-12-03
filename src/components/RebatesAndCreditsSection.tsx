import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/divider';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/icon-button';
import '@carlosreyesdev/ui/input';
import '@carlosreyesdev/ui/switch';
import type { CrSwitch } from '@carlosreyesdev/ui/switch';
import '@carlosreyesdev/ui/text';
import type { FiscalParameters } from '../domain/fiscal-parameters';
import { formatBs, formatUt, utToBs } from '../domain/numeric';
import {
  MAX_DEPENDENTS,
  MIN_DEPENDENTS,
  type ResolvedTaxAdjustments,
  type TaxAdjustmentsDraft,
  type TaxCreditFieldKey,
} from '../domain/tax-adjustments';
import type { MonetaryAdjustmentPatch } from '../hooks/useTaxAdjustments';
import { CurrencyAmountField } from './CurrencyAmountField';
import { readCrEventValue } from './IncomeEntryRow';
import styles from './RebatesAndCreditsSection.module.css';
import { TaxTermHelp } from './TaxTermHelp';

export interface RebatesAndCreditsSectionProps {
  fiscalParameters: FiscalParameters;
  annualNetEnrichmentBs: number;
  globalReferenceRateBs: number | null;
  draft: TaxAdjustmentsDraft;
  resolved: ResolvedTaxAdjustments;
  onChangeDependentCount: (rawValue: string) => void;
  onIncrementDependents: () => void;
  onDecrementDependents: () => void;
  onUpdateCreditField: (field: TaxCreditFieldKey, patch: MonetaryAdjustmentPatch) => void;
  onRevertCreditFieldRate: (field: TaxCreditFieldKey) => void;
  onToggleGrossIncomeOverride: (enabled: boolean) => void;
  onUpdateGrossIncomeOverride: (patch: MonetaryAdjustmentPatch) => void;
  onRevertGrossIncomeOverrideRate: () => void;
}

export function RebatesAndCreditsSection({
  fiscalParameters,
  annualNetEnrichmentBs,
  globalReferenceRateBs,
  draft,
  resolved,
  onChangeDependentCount,
  onIncrementDependents,
  onDecrementDependents,
  onUpdateCreditField,
  onRevertCreditFieldRate,
  onToggleGrossIncomeOverride,
  onUpdateGrossIncomeOverride,
  onRevertGrossIncomeOverrideRate,
}: RebatesAndCreditsSectionProps) {
  const { utValueBs, personalRebateUt, dependentRebateUt } = fiscalParameters;

  const personalRebateBs = utToBs(personalRebateUt, utValueBs);
  const dependentRebateTotalUt = resolved.dependentCount * dependentRebateUt;
  const dependentRebateTotalBs = utToBs(dependentRebateTotalUt, utValueBs);
  const totalRebatesUt = personalRebateUt + dependentRebateTotalUt;
  const totalRebatesBs = utToBs(totalRebatesUt, utValueBs);

  const grossResolved = resolved.grossIncomeOverride.resolved;
  const showGrossLessThanNetWarning =
    draft.grossIncomeOverride.enabled &&
    draft.grossIncomeOverride.amountDraft.trim().length > 0 &&
    Boolean(grossResolved?.isValid) &&
    grossResolved !== null &&
    grossResolved.amountBs < annualNetEnrichmentBs;

  const handleGrossSwitchChange = (event: CustomEvent<{ checked: boolean }>) => {
    const nextChecked =
      typeof event.detail?.checked === 'boolean'
        ? event.detail.checked
        : Boolean((event.currentTarget as CrSwitch | null)?.checked);
    onToggleGrossIncomeOverride(nextChecked);
  };

  return (
    <section id="seccion-rebajas" tabIndex={-1} aria-labelledby="rebates-credits-heading">
      <cr-card variant="outlined" padding="md">
        <div slot="header" className={styles.headerGroup}>
          <div className={styles.headingLine}>
            <span className={styles.stepPrefix} aria-hidden="true">
              03
            </span>
            <cr-heading id="rebates-credits-heading" level={2} size="md">
              Rebajas, retenciones y créditos
            </cr-heading>
          </div>
          <cr-text as="p" size="xs" tone="muted">
            Aplica rebajas personales y familiares (Art. 61) y descuenta retenciones, anticipos o
            saldos a favor previos.
          </cr-text>
        </div>

        <div className={styles.bodyStack}>
          {/* Subsection 1: Tax Rebates (Art. 61) */}
          <div className={styles.subsection}>
            <div className={styles.subsectionHeader}>
              <div className={styles.headingWithHelp}>
                <cr-heading level={3} size="sm">
                  Rebajas de impuesto
                </cr-heading>
                <TaxTermHelp termId="carga-familiar" placement="bottom" align="start" />
              </div>
              <span className={styles.legalRef}>Art. 61 · Ley de ISLR</span>
            </div>

            <div className={styles.personalRebateRow}>
              <div className={styles.personalRebateInfo}>
                <span className={styles.rowLabel}>Rebaja personal (persona natural residente)</span>
                <cr-text as="p" size="xs" tone="muted">
                  Se aplica automáticamente a todo contribuyente persona natural residente.
                </cr-text>
              </div>
              <span className={styles.monoValue}>
                {formatUt(personalRebateUt)} · {formatBs(personalRebateBs)}
              </span>
            </div>

            <div className={styles.dependentsBlock}>
              <div className={styles.dependentsControlRow}>
                <div className={styles.dependentsInputWrap}>
                  <cr-input
                    name="dependentCount"
                    label="Cargas familiares"
                    type="text"
                    inputMode="numeric"
                    enterKeyHint="done"
                    autocomplete="off"
                    placeholder="0"
                    value={draft.dependentCountDraft}
                    error={resolved.dependentCountError ?? ''}
                    oncr-input={(event) => onChangeDependentCount(readCrEventValue(event))}
                  />
                </div>

                <div className={styles.stepperCol}>
                  <span className={styles.stepperLabel} aria-hidden="true">
                    Ajuste
                  </span>
                  <div className={styles.stepperGroup}>
                    <cr-icon-button
                      label="Reducir carga familiar"
                      variant="outline"
                      size="md"
                      disabled={resolved.dependentCount <= MIN_DEPENDENTS}
                      oncr-click={onDecrementDependents}
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="square"
                        aria-hidden="true"
                      >
                        <path d="M5 12h14" />
                      </svg>
                    </cr-icon-button>

                    <cr-icon-button
                      label="Agregar carga familiar"
                      variant="outline"
                      size="md"
                      disabled={resolved.dependentCount >= MAX_DEPENDENTS}
                      oncr-click={onIncrementDependents}
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="square"
                        aria-hidden="true"
                      >
                        <path d="M12 5v14" />
                        <path d="M5 12h14" />
                      </svg>
                    </cr-icon-button>
                  </div>
                </div>
              </div>

              <cr-text as="p" size="xs" tone="muted">
                Cónyuge no separado de bienes, ascendientes o descendientes directos (0 a 50).
              </cr-text>

              <div className={styles.dependentsSummaryBar} data-testid="dependents-summary-bar">
                <span className={styles.monoMuted}>
                  Cargas: {resolved.dependentCount} × {formatUt(dependentRebateUt)} ={' '}
                  {formatUt(dependentRebateTotalUt)} ({formatBs(dependentRebateTotalBs)})
                </span>
                <span className={styles.monoValue}>
                  Total rebajas: {formatUt(totalRebatesUt)} · {formatBs(totalRebatesBs)}
                </span>
              </div>
            </div>

            <cr-text as="p" size="xs" tone="muted">
              Las rebajas reducen el impuesto del ejercicio hasta Bs. 0,00; el excedente de rebajas
              no utilizado no genera saldo a favor ni crédito fiscal.
            </cr-text>
          </div>

          <cr-divider />

          {/* Subsection 2: Withholdings, Advances & Prior Fiscal Credits */}
          <div className={styles.subsection}>
            <div className={styles.subsectionHeader}>
              <cr-heading level={3} size="sm">
                Retenciones, anticipos y créditos fiscales
              </cr-heading>
              <span className={styles.legalRef}>DPN-R-25</span>
            </div>

            <div className={styles.creditsList}>
              <CurrencyAmountField
                name="withholdings"
                label="Retenciones de ISLR del ejercicio"
                hint="Ej. total retenido en nómina según comprobante AR-C o retenciones de clientes."
                draft={draft.withholdings}
                resolved={resolved.withholdings}
                globalReferenceRateBs={globalReferenceRateBs}
                onUpdate={(patch) => onUpdateCreditField('withholdings', patch)}
                onRevertRate={() => onRevertCreditFieldRate('withholdings')}
              />

              <CurrencyAmountField
                name="advances"
                label="Anticipos pagados / declaración estimada"
                hint="Pagos adelantados durante el año fiscal o anticipo por enajenación de inmuebles."
                draft={draft.advances}
                resolved={resolved.advances}
                globalReferenceRateBs={globalReferenceRateBs}
                onUpdate={(patch) => onUpdateCreditField('advances', patch)}
                onRevertRate={() => onRevertCreditFieldRate('advances')}
              />

              <CurrencyAmountField
                name="priorCredits"
                label="Créditos fiscales de ejercicios anteriores"
                hint="Saldo a favor pendiente de declaraciones definitivas previas."
                draft={draft.priorCredits}
                resolved={resolved.priorCredits}
                globalReferenceRateBs={globalReferenceRateBs}
                onUpdate={(patch) => onUpdateCreditField('priorCredits', patch)}
                onRevertRate={() => onRevertCreditFieldRate('priorCredits')}
              />
            </div>

            <div className={styles.subtotalBar}>
              <span className={styles.subtotalLabel}>Total créditos aplicables</span>
              <span className={styles.monoValue}>
                {formatBs(resolved.totalCreditsBs)} ·{' '}
                {formatUt(resolved.totalCreditsUt, { maxDecimals: 2 })}
              </span>
            </div>
          </div>

          <cr-divider />

          {/* Subsection 3: Optional Art. 77 Gross Income Override */}
          <div className={styles.subsection}>
            <div className={styles.subsectionHeader}>
              <cr-heading level={3} size="sm">
                Umbral de ingresos brutos (opcional)
              </cr-heading>
              <span className={styles.legalRef}>
                Art. 77 · {formatUt(fiscalParameters.filingThresholdGrossUt)}
              </span>
            </div>

            <div className={styles.switchRow}>
              <cr-switch
                name="grossIncomeOverrideEnabled"
                checked={draft.grossIncomeOverride.enabled}
                oncr-change={handleGrossSwitchChange}
              >
                ¿Tus ingresos brutos anuales fueron mayores al enriquecimiento neto?
              </cr-switch>

              <cr-text as="p" size="xs" tone="muted">
                Para asalariados el ingreso bruto coincide con el enriquecimiento neto. Activa esta
                opción si tuviste costos o gastos deducibles antes de tu enriquecimiento neto.
              </cr-text>
            </div>

            {draft.grossIncomeOverride.enabled && grossResolved ? (
              <div className={styles.grossOverrideWrap}>
                <CurrencyAmountField
                  name="grossIncomeOverride"
                  label="Ingresos brutos anuales"
                  hint="Aplica principalmente a trabajadores independientes con costos o gastos deducibles antes del enriquecimiento neto."
                  draft={draft.grossIncomeOverride}
                  resolved={grossResolved}
                  globalReferenceRateBs={globalReferenceRateBs}
                  onUpdate={onUpdateGrossIncomeOverride}
                  onRevertRate={onRevertGrossIncomeOverrideRate}
                />

                {showGrossLessThanNetWarning ? (
                  <cr-alert variant="warning" live="off" heading="Ingresos brutos menores al neto">
                    El monto ingresado ({formatBs(grossResolved.amountBs)}) es inferior al
                    enriquecimiento neto anual ({formatBs(annualNetEnrichmentBs)}). Verifica si los
                    ingresos brutos corresponden a tus ingresos totales antes de costos y gastos.
                  </cr-alert>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </cr-card>
    </section>
  );
}
