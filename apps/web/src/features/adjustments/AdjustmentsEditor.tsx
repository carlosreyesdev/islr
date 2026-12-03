import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import {
  MAX_DEPENDENTS,
  MIN_DEPENDENTS,
  resolveUndatedMonetaryAmount,
} from '@carlosreyesdev/islr-engine';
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted/45 p-3.5">
        <StepperField
          label="Cargas familiares (Art. 61)"
          description="Cónyuge no separado, ascendientes y descendientes directos."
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

      <div className="flex flex-col gap-4">
        <MoneyField
          label="Retenciones en el ejercicio (AR-C)"
          hint="Impuesto retenido por tu empleador o pagadores de honorarios."
          draft={credits.withholdings}
          resolved={simulation.credits.withholdings}
          onChange={(patch) => updateCredit('withholdings', patch)}
        />

        <MoneyField
          label="Anticipos de ISLR pagados"
          draft={credits.advances}
          resolved={simulation.credits.advances}
          onChange={(patch) => updateCredit('advances', patch)}
        />

        <MoneyField
          label="Créditos de ejercicios anteriores"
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

  const resolvedGrossOverride = resolveUndatedMonetaryAmount(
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
          draft={grossOverride}
          resolved={resolvedGrossOverride}
          onChange={updateGrossOverride}
        />
      ) : null}
    </div>
  );
}
