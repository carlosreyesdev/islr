import {
  type FiscalParameters,
  type IslrSimulationOutput,
  isFiscalParametersCustomized,
  OFFICIAL_FISCAL_PARAMETERS,
} from '@carlosreyesdev/islr-engine';
import { RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { formatBs, formatIsoDate, formatRate, parseOptionalPositiveRate } from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { AppButton } from '../../ui/button';
import { SideDrawer } from '../../ui/drawer';
import { OptionalStepperField, StepperField } from '../../ui/stepper-field';
import { appToast } from '../../ui/toast';

export interface FiscalParamsDrawerProps {
  simulation: IslrSimulationOutput;
  bcvSource: 'live' | 'snapshot' | 'empty';
  bcvFetching: boolean;
  onRefreshBcv: () => void;
}

export function FiscalParamsDrawer({
  simulation,
  bcvSource,
  bcvFetching,
  onRefreshBcv,
}: FiscalParamsDrawerProps) {
  const customParams = useCalculatorStore((state) => state.draft.fiscalParameters);
  const globalManualRate = useCalculatorStore((state) => state.draft.globalManualRate);
  const setFiscalParameters = useCalculatorStore((state) => state.setFiscalParameters);
  const resetFiscalParameters = useCalculatorStore((state) => state.resetFiscalParameters);
  const setGlobalManualRate = useCalculatorStore((state) => state.setGlobalManualRate);

  const activeParams = customParams ?? OFFICIAL_FISCAL_PARAMETERS;
  const isCustomized = isFiscalParametersCustomized(activeParams);
  const parsedGlobalRate = parseOptionalPositiveRate(globalManualRate);

  const handleGlobalRateChange = (next: number | null, reason?: string) => {
    if (next === null) {
      setGlobalManualRate('');
      return;
    }

    if (
      parsedGlobalRate.value === null &&
      reason === 'increment-press' &&
      simulation.referenceRate.rateBs !== null
    ) {
      setGlobalManualRate(String(Number((simulation.referenceRate.rateBs + 1).toFixed(4))));
      return;
    }

    setGlobalManualRate(String(next));
  };

  const updateParam = <K extends keyof FiscalParameters>(key: K, value: FiscalParameters[K]) => {
    setFiscalParameters({
      ...activeParams,
      [key]: value,
    });
  };

  return (
    <SideDrawer
      trigger={
        <>
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span className="hidden md:inline">Parámetros</span>
          {isCustomized ? (
            <span className="h-2 w-2 rounded-full bg-warning" aria-hidden="true" />
          ) : null}
        </>
      }
      triggerLabel="Parámetros fiscales y tasa BCV"
      triggerClassName="w-9 px-0 md:w-auto md:px-3"
      title="Parámetros fiscales y tasa BCV"
      description="Valores oficiales SENIAT y tasa de referencia vigentes."
      footer={
        isCustomized || globalManualRate.trim().length > 0 ? (
          <AppButton
            variant="secondary"
            size="sm"
            onClick={() => {
              resetFiscalParameters();
              setGlobalManualRate('');
              appToast('Parámetros restaurados', {
                description: 'Se aplicaron nuevamente los valores oficiales del SENIAT.',
              });
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restaurar valores oficiales
          </AppButton>
        ) : null
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-subtle p-3.5 text-xs">
          <div className="flex flex-col gap-0.5 tabular-nums">
            <span className="font-semibold text-ink">
              Tasa activa: {formatRate(simulation.referenceRate.rateBs)}
            </span>
            <span className="text-ink-muted">
              {simulation.referenceRate.source === 'manual'
                ? 'Manual global'
                : bcvSource === 'live'
                  ? `BCV en vivo (${formatIsoDate(simulation.referenceRate.effectiveDate)})`
                  : bcvSource === 'snapshot'
                    ? `Respaldo local (${formatIsoDate(simulation.referenceRate.effectiveDate)})`
                    : 'Sin tasa disponible'}
            </span>
          </div>
          <AppButton variant="secondary" size="sm" onClick={onRefreshBcv}>
            <RefreshCw
              className={`h-3.5 w-3.5 ${bcvFetching ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {bcvFetching ? 'Actualizando…' : 'Actualizar'}
          </AppButton>
        </div>

        <OptionalStepperField
          name="global-manual-rate"
          label="Tasa global USD/Bs manual (opcional)"
          description="Sobrescribe la tasa de referencia para totales en USD y créditos sin fecha."
          placeholder="Vacío = última tasa oficial BCV"
          value={parsedGlobalRate.value}
          min={0.0001}
          step={0.0001}
          largeStep={1}
          format={{ maximumFractionDigits: 4 }}
          suffix="Bs."
          fullWidth
          onValueChange={handleGlobalRateChange}
        />

        <div className="rounded-xl border border-border bg-surface-subtle p-3.5 text-xs text-ink-muted">
          <p className="font-semibold text-ink">
            {OFFICIAL_FISCAL_PARAMETERS.utReference.gazetteReference}
          </p>
          <p className="mt-1 tabular-nums">
            UT oficial: {formatBs(OFFICIAL_FISCAL_PARAMETERS.utValueBs)} · Vigencia:{' '}
            {formatIsoDate(OFFICIAL_FISCAL_PARAMETERS.utReference.effectiveDate)}
          </p>
        </div>

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <StepperField
            label="Ejercicio fiscal"
            value={activeParams.fiscalYear}
            min={2000}
            max={2100}
            step={1}
            onValueChange={(value) => updateParam('fiscalYear', Math.round(value))}
          />

          <StepperField
            label="Unidad Tributaria (Bs.)"
            value={activeParams.utValueBs}
            min={1}
            step={1}
            suffix="Bs."
            onValueChange={(value) => updateParam('utValueBs', value)}
          />

          <StepperField
            label="Desgravamen único (Art. 60)"
            value={activeParams.singleDeductionUt}
            min={0}
            step={10}
            suffix="UT"
            onValueChange={(value) => updateParam('singleDeductionUt', value)}
          />

          <StepperField
            label="Tope alquiler vivienda"
            value={activeParams.rentCapUt}
            min={0}
            step={50}
            suffix="UT"
            onValueChange={(value) => updateParam('rentCapUt', value)}
          />

          <StepperField
            label="Tope intereses hipotecarios"
            value={activeParams.mortgageInterestCapUt}
            min={0}
            step={50}
            suffix="UT"
            onValueChange={(value) => updateParam('mortgageInterestCapUt', value)}
          />

          <StepperField
            label="Umbral neto Art. 77"
            value={activeParams.filingThresholdNetUt}
            min={0}
            step={50}
            suffix="UT"
            onValueChange={(value) => updateParam('filingThresholdNetUt', value)}
          />

          <StepperField
            label="Umbral bruto Art. 77"
            value={activeParams.filingThresholdGrossUt}
            min={0}
            step={50}
            suffix="UT"
            onValueChange={(value) => updateParam('filingThresholdGrossUt', value)}
          />

          <StepperField
            label="Rebaja personal (Art. 61)"
            value={activeParams.personalRebateUt}
            min={0}
            step={1}
            suffix="UT"
            onValueChange={(value) => updateParam('personalRebateUt', value)}
          />
        </div>
      </div>
    </SideDrawer>
  );
}
