import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import {
  MAX_DEPENDENTS,
  MIN_DEPENDENTS,
  resolveUndatedMonetaryAmount,
} from '@carlosreyesdev/islr-engine';
import { useMemo } from 'react';
import { formatBs, formatUt, parseDraftNumber, parseOptionalPositiveRate } from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { MoneyField } from '../../ui/money-field';
import { StepperField } from '../../ui/stepper-field';
import { SwitchField } from '../../ui/switch-field';

export function RebatesAndCreditsEditor({ simulation }: { simulation: IslrSimulationOutput }) {
  const dependentCount = useCalculatorStore((state) => state.draft.dependentCount);
  const credits = useCalculatorStore((state) => state.draft.credits);
  const setDependentCount = useCalculatorStore((state) => state.setDependentCount);
  const updateCredit = useCalculatorStore((state) => state.updateCredit);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface-subtle p-4">
        <StepperField
          label="Cargas familiares (Art. 61)"
          description="Cónyuge no separado, ascendientes y descendientes directos (10 UT por carga)."
          value={dependentCount}
          min={MIN_DEPENDENTS}
          max={MAX_DEPENDENTS}
          onValueChange={setDependentCount}
        />

        <div className="flex flex-col items-end gap-0.5 text-right text-xs tabular-nums">
          <span className="text-ink-muted">Rebajas totales</span>
          <span className="font-mono text-sm font-semibold text-ink">
            {formatUt(simulation.result.totalRebatesUt)}
          </span>
          <span className="font-mono text-ink-muted">
            {formatBs(simulation.result.totalRebatesBs)}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <MoneyField
          label="Retenciones en el ejercicio (AR-C)"
          hint="Impuesto retenido por tu empleador o pagadores de honorarios."
          helpText="Suma el total de ISLR retenido que aparece en tu comprobante anual AR-C emitido por tu empleador o clientes."
          draft={credits.withholdings}
          resolved={simulation.credits.withholdings}
          onChange={(patch) => updateCredit('withholdings', patch)}
        />

        <MoneyField
          label="Anticipos de ISLR pagados"
          helpText="Pagos adelantados o declaraciones estimadas que ya enteraste al SENIAT durante el mismo ejercicio fiscal."
          draft={credits.advances}
          resolved={simulation.credits.advances}
          onChange={(patch) => updateCredit('advances', patch)}
        />

        <MoneyField
          label="Créditos de ejercicios anteriores"
          helpText="Saldos a favor no compensados de declaraciones definitivas de ISLR de años previos."
          draft={credits.priorCredits}
          resolved={simulation.credits.priorCredits}
          onChange={(patch) => updateCredit('priorCredits', patch)}
        />
      </div>
    </div>
  );
}

export function GrossOverrideEditor({ simulation }: { simulation: IslrSimulationOutput }) {
  const grossOverride = useCalculatorStore((state) => state.draft.annualGrossIncomeOverride);
  const updateGrossOverride = useCalculatorStore((state) => state.updateGrossOverride);

  const resolvedGrossOverride = useMemo(
    () =>
      resolveUndatedMonetaryAmount(
        {
          amount: parseDraftNumber(grossOverride.amount).value,
          currency: grossOverride.currency,
          manualRateBs: parseOptionalPositiveRate(grossOverride.manualRate).value ?? undefined,
        },
        {
          utValueBs: simulation.fiscalParameters.utValueBs,
          globalReferenceRateBs: simulation.referenceRate.rateBs,
          requireRateWhenZero: false,
        },
      ),
    [
      grossOverride.amount,
      grossOverride.currency,
      grossOverride.manualRate,
      simulation.fiscalParameters.utValueBs,
      simulation.referenceRate.rateBs,
    ],
  );

  return (
    <div className="flex flex-col gap-3">
      <SwitchField
        label="Especificar ingresos brutos anuales distintos (Art. 77)"
        description="Actívalo si tus ingresos brutos superan 1.500 UT aunque tu enriquecimiento neto sea menor a 1.000 UT."
        checked={grossOverride.enabled}
        onCheckedChange={(enabled) => updateGrossOverride({ enabled })}
      />

      {grossOverride.enabled ? (
        <MoneyField
          label="Ingresos brutos anuales (Art. 77)"
          helpText="Total de ingresos facturados o percibidos antes de restar costos y gastos deducibles de tu actividad económica."
          grouping
          draft={grossOverride}
          resolved={resolvedGrossOverride}
          onChange={updateGrossOverride}
        />
      ) : null}
    </div>
  );
}
