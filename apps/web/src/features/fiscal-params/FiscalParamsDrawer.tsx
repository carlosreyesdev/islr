import {
  type FiscalParameters,
  type IslrSimulationOutput,
  isFiscalParametersCustomized,
  OFFICIAL_FISCAL_PARAMETERS,
} from '@carlosreyesdev/islr-engine';
import { AlertCircle, Landmark, RefreshCw, RotateCcw } from 'lucide-react';
import { useState } from 'react';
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
  const [paramError, setParamError] = useState<string | null>(null);

  const handleGlobalRateChange = (next: number | null, reason?: string) => {
    if (next === null) {
      setGlobalManualRate('');
      return;
    }

    if (reason === 'increment-press' || reason === 'decrement-press') {
      const delta = reason === 'increment-press' ? 1 : -1;
      const base =
        parsedGlobalRate.value !== null ? parsedGlobalRate.value : simulation.referenceRate.rateBs;
      if (base !== null) {
        const stepped = Math.max(0.0001, Number((base + delta).toFixed(4)));
        setGlobalManualRate(String(stepped));
        return;
      }
    }

    setGlobalManualRate(String(next));
  };

  const updateParam = <K extends keyof FiscalParameters>(key: K, value: FiscalParameters[K]) => {
    const accepted = setFiscalParameters({
      ...activeParams,
      [key]: value,
    });
    if (!accepted) {
      setParamError(
        'Valor fuera de rango permitido por las reglas fiscales. Verifica que la UT sea positiva y que los valores sean válidos.',
      );
    } else if (paramError) {
      setParamError(null);
    }
  };

  return (
    <SideDrawer
      trigger={
        <>
          <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Parámetros</span>
          {isCustomized ? (
            <span className="h-2 w-2 rounded-full bg-warning" aria-hidden="true" />
          ) : null}
        </>
      }
      triggerLabel="Parámetros fiscales y tasa BCV"
      triggerTitle="Parámetros fiscales y tasa BCV"
      triggerClassName="w-9 px-0 sm:w-auto sm:px-3"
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
              setParamError(null);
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

        {paramError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-soft px-3.5 py-2.5 text-xs text-warning"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{paramError}</span>
          </div>
        ) : null}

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
            format={{ useGrouping: false }}
            fullWidth
            onValueChange={(value) => updateParam('fiscalYear', Math.round(value))}
          />

          <StepperField
            label="Unidad Tributaria (Bs.)"
            value={activeParams.utValueBs}
            min={1}
            step={1}
            suffix="Bs."
            fullWidth
            onValueChange={(value) => updateParam('utValueBs', value)}
          />

          <StepperField
            label="Desgravamen único (Art. 60)"
            value={activeParams.singleDeductionUt}
            min={0}
            step={10}
            suffix="UT"
            fullWidth
            onValueChange={(value) => updateParam('singleDeductionUt', value)}
          />

          <StepperField
            label="Tope alquiler vivienda"
            value={activeParams.rentCapUt}
            min={0}
            step={50}
            suffix="UT"
            fullWidth
            onValueChange={(value) => updateParam('rentCapUt', value)}
          />

          <StepperField
            label="Tope intereses hipotecarios"
            value={activeParams.mortgageInterestCapUt}
            min={0}
            step={50}
            suffix="UT"
            fullWidth
            onValueChange={(value) => updateParam('mortgageInterestCapUt', value)}
          />

          <StepperField
            label="Umbral neto Art. 77"
            value={activeParams.filingThresholdNetUt}
            min={0}
            step={50}
            suffix="UT"
            fullWidth
            onValueChange={(value) => updateParam('filingThresholdNetUt', value)}
          />

          <StepperField
            label="Umbral bruto Art. 77"
            value={activeParams.filingThresholdGrossUt}
            min={0}
            step={50}
            suffix="UT"
            fullWidth
            onValueChange={(value) => updateParam('filingThresholdGrossUt', value)}
          />

          <StepperField
            label="Rebaja personal (Art. 61)"
            value={activeParams.personalRebateUt}
            min={0}
            step={1}
            suffix="UT"
            fullWidth
            onValueChange={(value) => updateParam('personalRebateUt', value)}
          />
        </div>
      </div>
    </SideDrawer>
  );
}
