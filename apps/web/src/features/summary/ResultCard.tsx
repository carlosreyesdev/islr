import type { IslrSimulationOutput } from '@carlosreyesdev/islr-engine';
import { AlertCircle, Printer } from 'lucide-react';
import { getFilingObligationCopy, getWarningMessage } from '../../core/engine';
import { formatBs, formatPercent, formatUsd, formatUt } from '../../core/format';
import { AppButton } from '../../ui/button';
import { ShareDialog } from '../scenarios/ShareDialog';

export function ResultCard({ simulation }: { simulation: IslrSimulationOutput }) {
  const { result, breakdown, warnings } = simulation;
  const filingCopy = getFilingObligationCopy(result.filingObligation.reason);

  const isPayable = result.outcome === 'tax-payable';
  const isCredit = result.outcome === 'tax-credit';

  const toneClasses = isPayable
    ? 'border-payable/30 bg-payable-soft/85 text-payable'
    : isCredit
      ? 'border-credit/30 bg-credit-soft/85 text-credit'
      : 'border-border bg-surface-elevated text-ink';

  const label = isPayable
    ? 'Impuesto estimado a pagar'
    : isCredit
      ? 'Crédito fiscal a favor'
      : result.creditsCoveredTax
        ? 'Impuesto cubierto por créditos'
        : 'Sin impuesto a pagar';

  const amountBs = isPayable ? result.taxPayableBs : isCredit ? result.taxCreditBs : 0;
  const amountUt = isPayable ? result.taxPayableUt : isCredit ? result.taxCreditUt : 0;
  const amountUsd = isPayable
    ? result.taxPayableUsd
    : isCredit
      ? result.taxCreditUsd
      : result.globalReferenceRateBs !== null
        ? 0
        : null;

  const regimeLabel =
    result.deductionRegime === 'itemized'
      ? 'Desgravamen detallado (Art. 59)'
      : `Desgravamen único (${formatUt(result.configuredDeductionUt)})`;

  return (
    <section aria-label="Resultado estimado del ISLR" className="flex flex-col gap-3">
      <div className={`rounded-3xl border p-5 sm:p-6 ${toneClasses}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-85">{label}</p>
            <p
              data-testid="final-outcome-bs"
              className="mt-1.5 font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl"
            >
              {formatBs(amountBs)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums opacity-90">
              {amountUsd !== null ? <span>Ref. {formatUsd(amountUsd)}</span> : null}
              <span>{formatUt(amountUt)}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 print:hidden">
            <ShareDialog />
            <AppButton
              variant="secondary"
              size="sm"
              aria-label="Imprimir o guardar PDF"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PDF</span>
            </AppButton>
          </div>
        </div>

        <p className="mt-4 border-t border-current/15 pt-3 text-xs leading-relaxed opacity-90">
          <strong>{filingCopy.title}</strong> · Tasa efectiva{' '}
          <span className="font-mono font-semibold">
            {formatPercent(breakdown.rates.effectiveRatePercent)}
          </span>{' '}
          · {regimeLabel}.
        </p>
      </div>

      {warnings.length > 0 ? (
        <div
          role="alert"
          className="flex flex-col gap-1.5 rounded-xl border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-xs text-warning"
        >
          {warnings.map((warning, index) => (
            <div
              key={`${warning.code}-${warning.field ?? index}`}
              className="flex items-start gap-2"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{getWarningMessage(warning)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
