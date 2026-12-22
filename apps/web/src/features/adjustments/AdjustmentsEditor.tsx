import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { resolveUndatedMonetaryAmount } from '@carlosreyesdev/islr-engine';
import { useMemo } from 'react';
import { parseDraftNumber, parseOptionalPositiveRate } from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { MoneyField } from '../../ui/money-field';
import { SwitchField } from '../../ui/switch-field';

export function CreditsEditor({ simulation }: { simulation: IslrSimulationOutput }) {
  const credits = useCalculatorStore((state) => state.draft.credits);
  const updateCredit = useCalculatorStore((state) => state.updateCredit);

  return (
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
        label="Especificar ingresos brutos anuales distintos (Art. 57)"
        description="Se usa para el tope global del 50% de los desgravámenes detallados. La obligación de declarar depende solo del enriquecimiento neto mayor a 8.400 UT (Art. 75)."
        checked={grossOverride.enabled}
        onCheckedChange={(enabled) => updateGrossOverride({ enabled })}
      />

      {grossOverride.enabled ? (
        <MoneyField
          label="Ingresos brutos anuales (Art. 57)"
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
