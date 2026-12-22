import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { formatBs, formatUt } from '../../core/format';
import { useCalculatorStore } from '../../core/store';
import { MoneyField } from '../../ui/money-field';

export function LaborIncomeEditor({ simulation }: { simulation: IslrSimulationOutput }) {
  const laborIncome = useCalculatorStore((state) => state.draft.laborIncome);
  const updateLaborIncome = useCalculatorStore((state) => state.updateLaborIncome);
  const { labor } = simulation;
  const { breakdown } = labor;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs leading-relaxed text-ink-muted text-pretty">
        Ingresos del trabajo bajo relación de dependencia (Art. 31): solo la remuneración regular y
        permanente es base; las percepciones accidentales y los aguinaldos tienen exclusiones
        limitadas.
      </p>

      <div className="flex flex-col gap-5">
        <MoneyField
          grouping
          label="Remuneración regular y permanente"
          hint="Sueldos, salarios y demás ingresos devengados de forma regular y permanente en el año."
          helpText="Incluye la remuneración anual fija, comisiones regulares y demás percepciones permanentes del trabajo dependiente, sin viáticos ni prestaciones sociales."
          draft={laborIncome.regular}
          resolved={labor.regularPermanent}
          onChange={(patch) => updateLaborIncome('regular', patch)}
        />

        <MoneyField
          grouping
          label="Percepciones accidentales o no permanentes"
          hint={`No gravadas mientras, sumadas a tu remuneración regular, no superen ${formatUt(labor.breakdown.accidentalExemptLimitUt)}; el exceso queda gravado.`}
          helpText="Bonos únicos, comisiones extraordinarias y otras percepciones no permanentes. La exención se limita al espacio que quede de la fracción básica exenta después de tu remuneración regular."
          draft={laborIncome.accidental}
          resolved={labor.accidentalNonPermanent}
          onChange={(patch) => updateLaborIncome('accidental', patch)}
        />

        <MoneyField
          grouping
          label="Aguinaldos y bonificaciones de fin de año"
          hint={`Excluidos hasta 0,25 veces tu remuneración regular (${formatBs(breakdown.yearEndBonusExemptLimitBs)} en tu caso); el exceso tributa íntegramente.`}
          helpText="Aguinaldos, bonificaciones de fin de año y conceptos similares. El exceso sobre el 25% de la remuneración anual regular se incorpora íntegramente al enriquecimiento neto gravable."
          draft={laborIncome.bonus}
          resolved={labor.yearEndBonus}
          onChange={(patch) => updateLaborIncome('bonus', patch)}
        />
      </div>

      {labor.hasEnteredAmount ? (
        <div className="border-t border-border pt-3.5 text-xs tabular-nums">
          <dl className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-ink-muted">Total laboral anual</dt>
              <dd className="font-mono font-semibold text-ink">
                {formatBs(breakdown.totalLaborBs)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-ink-muted">Excluido de percepciones accidentales</dt>
              <dd className="font-mono text-ink-muted">
                − {formatUt(breakdown.accidentalExemptUt)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-ink-muted">Excluido de aguinaldos/bonificaciones (25%)</dt>
              <dd className="font-mono text-ink-muted">
                − {formatUt(breakdown.yearEndBonusExemptUt)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t border-border pt-2">
              <dt className="font-semibold text-ink">Enriquecimiento neto laboral</dt>
              <dd className="font-mono font-semibold text-ink">
                {formatBs(breakdown.taxableLaborBs)} · {formatUt(breakdown.taxableLaborUt)}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}
    </div>
  );
}
