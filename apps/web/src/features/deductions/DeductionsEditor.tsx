import type {
  DeductionRegimeSelection,
  HousingDeductionType,
  IslrSimulationOutput,
  ResolvedDeductionCategoryTotals,
} from '@carlosreyesdev/islr-engine';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatBs, formatUsd, formatUt } from '../../core/format';
import { type DeductionCategoryField, useCalculatorStore } from '../../core/store';
import { AppMeter } from '../../ui/meter';
import { MoneyField } from '../../ui/money-field';
import { Segmented } from '../../ui/segmented';
import { SwitchField } from '../../ui/switch-field';

const REGIME_OPTIONS: readonly { value: DeductionRegimeSelection; label: string }[] = [
  { value: 'auto', label: 'Automático' },
  { value: 'single', label: 'Único (Art. 58)' },
  { value: 'itemized', label: 'Detallado (Art. 57)' },
];

const HOUSING_OPTIONS: readonly { value: HousingDeductionType; label: string }[] = [
  { value: 'none', label: 'Sin vivienda' },
  { value: 'mortgage', label: 'Hipoteca' },
  { value: 'rent', label: 'Alquiler' },
];

function categoryRatio(category: ResolvedDeductionCategoryTotals): number {
  if (category.capUt <= 0) {
    return category.enteredUt > 0 ? 100 : 0;
  }
  return Math.min(100, Math.round((category.allowedUt / category.capUt) * 100));
}

interface CategoryFieldProps {
  field: DeductionCategoryField;
  label: string;
  hint: string;
  helpText: string;
  category: ResolvedDeductionCategoryTotals;
  simulation: IslrSimulationOutput;
}

function CategoryField({ field, label, hint, helpText, category, simulation }: CategoryFieldProps) {
  const draftField = useCalculatorStore((state) => state.draft.deductions[field]);
  const updateDeduction = useCalculatorStore((state) => state.updateDeduction);

  return (
    <div className="flex flex-col gap-2.5">
      <MoneyField
        dated
        label={label}
        hint={hint}
        helpText={helpText}
        draft={draftField}
        resolved={simulation.deductions[field]}
        onChange={(patch) => updateDeduction(field, patch)}
      />

      {category.enteredUt > 0 || category.capUt > 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-subtle p-3.5 text-xs tabular-nums">
          <AppMeter
            label={`Uso del tope de ${label.toLowerCase()}`}
            value={categoryRatio(category)}
            valueText={`${formatUt(category.allowedUt)} / ${formatUt(category.capUt)}`}
            tone={category.isCapped ? 'warning' : 'accent'}
          />
          {category.isCapped ? (
            <p className="font-medium text-warning">
              Excedente no deducible: {formatBs(category.excessBs)} ({formatUt(category.excessUt)}).
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function DeductionsEditor({ simulation }: { simulation: IslrSimulationOutput }) {
  const deductions = useCalculatorStore((state) => state.draft.deductions);
  const setRegimeSelection = useCalculatorStore((state) => state.setRegimeSelection);
  const setCatastrophicHealth = useCalculatorStore((state) => state.setCatastrophicHealth);
  const setHousingType = useCalculatorStore((state) => state.setHousingType);
  const updateHousing = useCalculatorStore((state) => state.updateHousing);

  const { comparison, fiscalParameters, result } = simulation;
  const totals = simulation.deductions.totals;
  const housingTotals = totals.housing;
  const globalCapRatio =
    totals.globalCapUt > 0
      ? Math.min(100, Math.round((totals.totalAllowedUt / totals.globalCapUt) * 100))
      : 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted">Régimen aplicado</span>
        <Segmented
          ariaLabel="Régimen de desgravámenes"
          size="sm"
          value={deductions.regimeSelection}
          onValueChange={setRegimeSelection}
          options={REGIME_OPTIONS}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className={`rounded-xl border p-3.5 ${
            comparison.activeRegime === 'single'
              ? 'border-accent bg-accent-soft'
              : 'border-border bg-surface-subtle'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-muted">Único (Art. 58)</span>
            {comparison.activeRegime === 'single' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Activo
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 font-mono text-sm font-semibold text-ink tabular-nums">
            {formatUt(fiscalParameters.exemptBaseUt)}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            Exención de base vía tramo 0% · sin comprobantes
          </p>
          <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
            Impuesto: {formatBs(comparison.singleResult.fiscalYearTaxBs)}
          </p>
        </div>

        <div
          className={`rounded-xl border p-3.5 ${
            comparison.activeRegime === 'itemized'
              ? 'border-accent bg-accent-soft'
              : 'border-border bg-surface-subtle'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-muted">Detallado (Art. 57)</span>
            {comparison.activeRegime === 'itemized' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Activo
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 font-mono text-sm font-semibold text-ink tabular-nums">
            {formatUt(totals.totalAllowedUt)}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">Gastos con factura legal y tope global</p>
          <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
            Impuesto: {formatBs(comparison.itemizedResult.fiscalYearTaxBs)}
          </p>
        </div>
      </div>

      {comparison.savingsBs > 0 && !comparison.isSuboptimalManualSelection ? (
        <p className="rounded-xl border border-credit-border bg-credit-soft px-3.5 py-2.5 text-xs font-medium text-credit tabular-nums">
          Ahorro estimado con régimen{' '}
          {comparison.optimalRegime === 'itemized' ? 'detallado' : 'único'}:{' '}
          <strong className="font-mono">{formatBs(comparison.savingsBs)}</strong>
          {comparison.savingsUsd !== null ? ` (${formatUsd(comparison.savingsUsd)})` : ''}.
        </p>
      ) : null}

      {comparison.isSuboptimalManualSelection ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-soft px-3.5 py-2.5 text-xs text-warning tabular-nums"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            La selección manual aumenta tu impuesto en{' '}
            <strong className="font-mono">{formatBs(comparison.manualSelectionPenaltyBs)}</strong>{' '}
            frente al régimen {comparison.optimalRegime === 'itemized' ? 'detallado' : 'único'}.
          </span>
        </div>
      ) : null}

      <div className="flex flex-col gap-5 border-t border-border pt-4">
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-subtle p-3.5 text-xs tabular-nums">
          <AppMeter
            label="Límite global de desgravámenes (Art. 57)"
            value={globalCapRatio}
            valueText={`${formatUt(totals.totalAllowedUt)} / ${formatUt(totals.globalCapUt)}`}
            tone={totals.globalCapApplied ? 'warning' : 'accent'}
          />
          <p className="text-ink-muted">
            Tope global: menor entre{' '}
            <strong className="font-mono text-ink">{formatUt(totals.statutoryGlobalCapUt)}</strong>{' '}
            y {fiscalParameters.globalDeductionGrossIncomeCapPercent}% de tus ingresos brutos (
            <span className="font-mono">{formatBs(totals.grossIncomeGlobalCapBs)}</span>).
            {totals.isGlobalCapLimitedByGrossIncome
              ? ' En tu caso manda el porcentaje de ingresos brutos.'
              : ''}
          </p>
          {totals.globalCapApplied ? (
            <p className="font-medium text-warning">
              Excedente no deducible por límite global: {formatBs(totals.globalExcessBs)} (
              {formatUt(totals.globalExcessUt)}).
            </p>
          ) : null}
        </div>

        <CategoryField
          field="education"
          label="Educación"
          hint={`Tope: ${formatUt(fiscalParameters.educationCapUt)} (Art. 57 num. 1).`}
          helpText="Matrícula, mensualidades, útiles y textos escolares para ti o tus descendientes dependientes hasta 25 años (o educación especial sin límite de edad), con factura legal."
          category={totals.education}
          simulation={simulation}
        />

        <div className="flex flex-col gap-3">
          <CategoryField
            field="health"
            label="Salud y medicina asistencial"
            hint={`Tope: ${
              totals.catastrophicHealth
                ? formatUt(fiscalParameters.catastrophicHealthCapUt)
                : formatUt(fiscalParameters.healthCapUt)
            } (Art. 57 num. 2).`}
            helpText="Primas HCM, medicina prepagada, servicios médicos, odontológicos, psicológicos, hospitalización y medicamentos prescritos para ti y tus cargas familiares, con factura legal."
            category={totals.health}
            simulation={simulation}
          />

          <SwitchField
            label="Incluye enfermedades catastróficas, raras, huérfanas o de alta complejidad"
            description="Certificadas por la autoridad sanitaria: eleva el tope de salud y el tope global a 3 veces la fracción básica exenta (25.200 UT)."
            checked={deductions.catastrophicHealth}
            onCheckedChange={setCatastrophicHealth}
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="text-sm font-medium text-ink">Vivienda</span>
              <span className="text-xs text-ink-muted">
                Tope: {formatUt(fiscalParameters.housingCapUt)} · intereses hipotecarios o alquiler
                + condominio (Art. 57 num. 3).
              </span>
            </div>
            <Segmented
              ariaLabel="Tipo de gasto de vivienda"
              size="sm"
              value={deductions.housingType}
              onValueChange={setHousingType}
              options={HOUSING_OPTIONS}
            />
          </div>

          {deductions.housingType !== 'none' && simulation.deductions.housingField ? (
            <>
              <MoneyField
                dated
                label={
                  deductions.housingType === 'mortgage'
                    ? 'Intereses hipotecarios'
                    : 'Alquiler y condominio de vivienda principal'
                }
                helpText={
                  deductions.housingType === 'mortgage'
                    ? 'Intereses pagados por préstamo destinado a la adquisición, construcción o remodelación de tu vivienda principal, con factura legal.'
                    : 'Cánones de arrendamiento y gasto de condominio de tu vivienda permanente, con factura legal.'
                }
                draft={deductions.housing}
                resolved={simulation.deductions.housingField}
                onChange={updateHousing}
              />

              <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-subtle p-3.5 text-xs tabular-nums">
                <AppMeter
                  label="Uso del tope legal de vivienda"
                  value={
                    housingTotals.capUt > 0
                      ? Math.min(
                          100,
                          Math.round((housingTotals.allowedUt / housingTotals.capUt) * 100),
                        )
                      : 0
                  }
                  valueText={`${formatUt(housingTotals.allowedUt)} / ${formatUt(housingTotals.capUt)}`}
                  tone={housingTotals.isCapped ? 'warning' : 'accent'}
                />
                {housingTotals.isCapped ? (
                  <p className="font-medium text-warning">
                    Excedente no deducible: {formatBs(housingTotals.excessBs)}.
                  </p>
                ) : null}
              </div>
            </>
          ) : null}
        </div>

        <CategoryField
          field="food"
          label="Alimentación"
          hint={`Tope: ${formatUt(fiscalParameters.foodCapUt)} (Art. 57 num. 4).`}
          helpText="Productos alimenticios de consumo humano para ti y tu grupo familiar dependiente, adquiridos en proveedores formalizados e inscritos en el RIF, con factura legal."
          category={totals.food}
          simulation={simulation}
        />

        <CategoryField
          field="clothing"
          label="Vestimenta"
          hint={`Tope: ${formatUt(fiscalParameters.clothingCapUt)} (Art. 57 num. 5).`}
          helpText="Prendas de vestir y calzado de uso personal para ti y tus cargas familiares, con factura legal."
          category={totals.clothing}
          simulation={simulation}
        />

        <p className="text-xs leading-relaxed text-ink-muted">
          Todos los desgravámenes detallados requieren factura legal con tu RIF, descripción del
          bien o servicio y pago efectuado en el ejercicio. El impuesto estimado con el régimen
          activo es{' '}
          <strong className="font-mono text-ink">{formatBs(result.fiscalYearTaxBs)}</strong>.
        </p>
      </div>
    </div>
  );
}
