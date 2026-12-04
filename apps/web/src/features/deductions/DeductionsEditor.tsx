import type {
  DeductionRegimeSelection,
  HousingDeductionType,
  IslrSimulationOutput,
} from '@carlosreyesdev/islr-engine';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatBs, formatUsd, formatUt } from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { AppMeter } from '../../ui/meter';
import { MoneyField } from '../../ui/money-field';
import { Segmented } from '../../ui/segmented';

const REGIME_OPTIONS: readonly { value: DeductionRegimeSelection; label: string }[] = [
  { value: 'auto', label: 'Automático' },
  { value: 'single', label: 'Único (Art. 60)' },
  { value: 'itemized', label: 'Detallado (Art. 59)' },
];

const HOUSING_OPTIONS: readonly { value: HousingDeductionType; label: string }[] = [
  { value: 'none', label: 'Sin vivienda' },
  { value: 'mortgage', label: 'Hipoteca' },
  { value: 'rent', label: 'Alquiler' },
];

export function DeductionsEditor({ simulation }: { simulation: IslrSimulationOutput }) {
  const deductions = useCalculatorStore((state) => state.draft.deductions);
  const setRegimeSelection = useCalculatorStore((state) => state.setRegimeSelection);
  const updateDeduction = useCalculatorStore((state) => state.updateDeduction);
  const setHousingType = useCalculatorStore((state) => state.setHousingType);
  const updateHousing = useCalculatorStore((state) => state.updateHousing);

  const { comparison, fiscalParameters } = simulation;
  const housingTotals = simulation.deductions.totals.housing;
  const housingCapRatio =
    housingTotals.capUt > 0
      ? Math.min(100, Math.round((housingTotals.allowedUt / housingTotals.capUt) * 100))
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
            <span className="text-xs font-semibold text-ink-muted">Único (Art. 60)</span>
            {comparison.activeRegime === 'single' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Activo
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 font-mono text-sm font-semibold text-ink tabular-nums">
            {formatUt(comparison.singleResult.configuredDeductionUt)}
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
            <span className="text-xs font-semibold text-ink-muted">Detallado (Art. 59)</span>
            {comparison.activeRegime === 'itemized' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Activo
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 font-mono text-sm font-semibold text-ink tabular-nums">
            {formatUt(simulation.deductions.totals.totalAllowedUt)}
          </p>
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
        <MoneyField
          dated
          label="Institutos docentes en el país"
          hint="Sin tope legal (Art. 59 num. 1)."
          helpText="Matrículas y mensualidades pagadas a colegios o universidades en Venezuela para ti o tus descendientes menores de 25 años."
          draft={deductions.education}
          resolved={simulation.deductions.education}
          onChange={(patch) => updateDeduction('education', patch)}
        />

        <MoneyField
          dated
          label="Primas de seguro HCM"
          hint="Hospitalización, cirugía y maternidad en Venezuela (Art. 59 num. 2)."
          helpText="Monto anual pagado a empresas de seguros domiciliadas en Venezuela por pólizas de hospitalización, cirugía y maternidad."
          draft={deductions.hcmInsurance}
          resolved={simulation.deductions.hcmInsurance}
          onChange={(patch) => updateDeduction('hcmInsurance', patch)}
        />

        <MoneyField
          dated
          label="Servicios médicos y odontológicos"
          hint="Gastos no reembolsados prestados en el país (Art. 59 num. 3)."
          helpText="Consultas, exámenes, intervenciones y odontología pagados con factura fiscal en el país que no te haya reembolsado un seguro."
          draft={deductions.medicalServices}
          resolved={simulation.deductions.medicalServices}
          onChange={(patch) => updateDeduction('medicalServices', patch)}
        />

        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="text-sm font-medium text-ink">Vivienda principal</span>
              <span className="text-xs text-ink-muted">
                Tope: {formatUt(fiscalParameters.mortgageInterestCapUt)} hipoteca o{' '}
                {formatUt(fiscalParameters.rentCapUt)} alquiler.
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
                    : 'Alquiler de vivienda principal'
                }
                helpText={
                  deductions.housingType === 'mortgage'
                    ? 'Intereses pagados por préstamo destinado a la adquisición de tu vivienda principal, hasta el tope legal en UT.'
                    : 'Cánones de arrendamiento pagados durante el año por tu vivienda permanente, hasta el tope legal en UT.'
                }
                draft={deductions.housing}
                resolved={simulation.deductions.housingField}
                onChange={updateHousing}
              />

              <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-subtle p-3.5 text-xs tabular-nums">
                <AppMeter
                  label="Uso del tope legal de vivienda"
                  value={housingCapRatio}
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
      </div>
    </div>
  );
}
