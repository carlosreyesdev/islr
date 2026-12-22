import {
  type FiscalParameters,
  type IslrSimulationOutput,
  isFiscalParametersCustomized,
} from '@carlosreyesdev/islr-engine';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { AlertCircle, ChevronDown, Landmark, RefreshCw, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import {
  formatBs,
  formatIsoDate,
  formatRate,
  formatUt,
  parseOptionalPositiveRate,
} from '../../core/format';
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

  const activeParams = simulation.fiscalParameters;
  const isCustomized = customParams !== null && isFiscalParametersCustomized(customParams);
  const hasOverrides = isCustomized || globalManualRate.trim().length > 0;
  const triggerAccessibleLabel = hasOverrides
    ? 'Parámetros fiscales y tasa BCV (personalizados)'
    : 'Parámetros fiscales y tasa BCV';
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

  const updateParam = <K extends 'fiscalYear' | 'utValueBs'>(
    key: K,
    value: FiscalParameters[K],
  ) => {
    const nextParams: FiscalParameters = {
      ...activeParams,
      [key]: value,
      ...(key === 'utValueBs'
        ? { utReference: { ...activeParams.utReference, basis: 'manual' as const } }
        : {}),
    };
    const accepted = setFiscalParameters(nextParams);
    if (!accepted) {
      setParamError(
        'Valor fuera de rango permitido por las reglas fiscales. Verifica que la UT sea positiva y que el ejercicio fiscal sea válido.',
      );
    } else if (paramError) {
      setParamError(null);
    }
  };

  const statutoryRows = [
    { label: 'Umbral para declarar · Art. 75', ut: activeParams.filingThresholdNetUt },
    { label: 'Tramo exento / desgravamen único · Art. 58', ut: activeParams.exemptBaseUt },
    { label: 'Tope educación · Art. 57', ut: activeParams.educationCapUt },
    { label: 'Tope salud · Art. 57', ut: activeParams.healthCapUt },
    { label: 'Tope salud catastrófica · Art. 57', ut: activeParams.catastrophicHealthCapUt },
    { label: 'Tope vivienda · Art. 57', ut: activeParams.housingCapUt },
    { label: 'Tope alimentación · Art. 57', ut: activeParams.foodCapUt },
    { label: 'Tope vestimenta · Art. 57', ut: activeParams.clothingCapUt },
    { label: 'Tope global · Art. 57', ut: activeParams.globalDeductionCapUt },
    {
      label: 'Tope global catastrófico · Art. 57',
      ut: activeParams.globalCatastrophicDeductionCapUt,
    },
  ];

  return (
    <SideDrawer
      trigger={
        <>
          <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Parámetros</span>
          {hasOverrides ? (
            <span className="h-2 w-2 rounded-full bg-warning" aria-hidden="true" />
          ) : null}
        </>
      }
      triggerLabel={triggerAccessibleLabel}
      triggerTitle={triggerAccessibleLabel}
      triggerClassName="w-9 px-0 sm:w-auto sm:px-3"
      title="Parámetros fiscales y tasa BCV"
      description="Valores oficiales SENIAT y tasa de referencia vigentes."
      footer={
        hasOverrides ? (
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
          <AppButton variant="secondary" size="sm" disabled={bcvFetching} onClick={onRefreshBcv}>
            <RefreshCw
              className={`h-3.5 w-3.5 ${bcvFetching ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            {bcvFetching ? 'Actualizando…' : 'Actualizar'}
          </AppButton>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-subtle p-3.5 text-xs tabular-nums">
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold text-ink">
              UT vigente: {formatBs(activeParams.utValueBs)}
            </span>
            <span className="text-ink-muted">
              {activeParams.utReference.basis === 'manual'
                ? 'Override manual'
                : activeParams.utReference.basis === 'inpc'
                  ? `Ajuste INPC (${formatIsoDate(activeParams.utReference.effectiveDate)})`
                  : `EUR/BCV al ${formatIsoDate(activeParams.utReference.effectiveDate)}`}
            </span>
          </div>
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

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <StepperField
            name="fiscal-year"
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
            name="ut-value-bs"
            label="Unidad Tributaria (Bs.)"
            description="COT Art. 356: referencia BCV EUR hasta 2028; editable como override."
            value={activeParams.utValueBs}
            min={1}
            step={1}
            suffix="Bs."
            fullWidth
            onValueChange={(value) => updateParam('utValueBs', value)}
          />
        </div>

        <Collapsible className="border-t border-border pt-3">
          <CollapsibleTrigger className="group -mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-surface-subtle cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-xs font-semibold text-ink">Base legal vigente</span>
              <span className="text-xs text-ink-muted tabular-nums">
                Reforma ISLR {activeParams.fiscalYear} · UT ref. {formatBs(activeParams.utValueBs)}
              </span>
            </div>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 motion-reduce:transition-none group-data-open:rotate-180"
              aria-hidden="true"
            />
          </CollapsibleTrigger>

          <CollapsiblePanel>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted tabular-nums">
              {activeParams.utReference.gazetteReference} (ref.{' '}
              {formatIsoDate(activeParams.utReference.effectiveDate)}).
            </p>

            <dl className="mt-3 divide-y divide-border/70 border-t border-border/70">
              {statutoryRows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-baseline justify-between gap-3 py-2 text-xs tabular-nums"
                >
                  <dt className="text-ink-muted">{row.label}</dt>
                  <dd className="flex shrink-0 flex-col items-end font-mono sm:flex-row sm:items-baseline sm:gap-2.5">
                    <span className="font-semibold text-ink">{formatUt(row.ut)}</span>
                    <span className="text-ink-muted">
                      {formatBs(row.ut * activeParams.utValueBs)}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </CollapsiblePanel>
        </Collapsible>
      </div>
    </SideDrawer>
  );
}
