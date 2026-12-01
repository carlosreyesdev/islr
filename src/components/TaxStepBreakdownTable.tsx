import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/code';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/text';
import { formatBs, formatRate, formatUsd, formatUt } from '../domain/numeric';
import type { TaxBreakdownStep } from '../domain/tax-breakdown';
import styles from './TaxStepBreakdownTable.module.css';
import { TaxTermHelp } from './TaxTermHelp';

export interface TaxStepBreakdownTableProps {
  steps: readonly TaxBreakdownStep[];
  globalReferenceRateBs: number | null;
}

function formatStepBs(step: TaxBreakdownStep): string {
  const formatted = formatBs(step.amountBs);
  return step.isSubtraction && step.amountBs > 0 ? `− ${formatted}` : formatted;
}

function formatStepUt(step: TaxBreakdownStep): string {
  const formatted = formatUt(step.amountUt, { maxDecimals: 2 });
  return step.isSubtraction && step.amountUt > 0 ? `− ${formatted}` : formatted;
}

function formatStepUsd(step: TaxBreakdownStep): string {
  if (step.amountUsd === null) {
    return '—';
  }
  const formatted = formatUsd(step.amountUsd);
  return step.isSubtraction && step.amountUsd > 0 ? `− ${formatted}` : formatted;
}

function getRowToneClass(tone: TaxBreakdownStep['tone']): string {
  switch (tone) {
    case 'highlight':
      return styles.rowHighlight ?? '';
    case 'payable':
      return styles.rowPayable ?? '';
    case 'credit':
      return styles.rowCredit ?? '';
    case 'zero':
      return styles.rowZero ?? '';
    case 'muted':
      return styles.rowMuted ?? '';
    default:
      return '';
  }
}

function getAmountToneClass(tone: TaxBreakdownStep['tone'], isSubtraction: boolean): string {
  if (tone === 'payable') {
    return styles.amountPayable ?? '';
  }
  if (tone === 'credit' || tone === 'highlight') {
    return styles.amountAccent ?? '';
  }
  if (isSubtraction) {
    return styles.amountSubtraction ?? '';
  }
  return '';
}

export function TaxStepBreakdownTable({
  steps,
  globalReferenceRateBs,
}: TaxStepBreakdownTableProps) {
  return (
    <div className={styles.subsection}>
      <div className={styles.subsectionHeader}>
        <div className={styles.headerCopy}>
          <cr-heading level={3} size="sm">
            Desglose paso a paso (Declaración definitiva)
          </cr-heading>
          <cr-text as="p" size="xs" tone="muted">
            Secuencia completa desde el enriquecimiento neto anual hasta el saldo final en Bs, UT y
            USD referencial.
          </cr-text>
        </div>

        <cr-badge variant="outline" size="sm">
          {globalReferenceRateBs !== null
            ? `Ref. USD: ${formatRate(globalReferenceRateBs)}`
            : 'Sin tasa USD de referencia'}
        </cr-badge>
      </div>

      <section
        className={styles.tableScrollRegion}
        aria-label="Desglose paso a paso del cálculo de ISLR"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard-scrollable overflow container (WCAG 2.1.1)
        tabIndex={0}
        data-testid="tax-step-breakdown-table"
      >
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col" className={styles.colStep}>
                Paso
              </th>
              <th scope="col" className={styles.colConcept}>
                Concepto
              </th>
              <th scope="col" className={styles.colNumeric}>
                Bolívares (Bs)
              </th>
              <th scope="col" className={styles.colNumeric}>
                Unidades Tributarias (UT)
              </th>
              <th scope="col" className={styles.colNumeric}>
                Referencia USD
              </th>
            </tr>
          </thead>
          <tbody>
            {steps.map((step) => {
              const rowClass = `${styles.row} ${getRowToneClass(step.tone)}`.trim();
              const amountClass = getAmountToneClass(step.tone, step.isSubtraction);

              return (
                <tr key={step.id} className={rowClass} data-step-id={step.id}>
                  <td className={styles.colStep}>
                    <span className={styles.stepCell}>
                      <span className={styles.stepIndex}>{step.stepNumber}</span>
                      {step.operatorSymbol ? (
                        <span className={styles.operatorSymbol} aria-hidden="true">
                          {step.operatorSymbol}
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td className={styles.colConcept}>
                    <div className={styles.conceptCell}>
                      <div className={styles.conceptTitleRow}>
                        <span
                          className={
                            step.tone === 'highlight' ||
                            step.tone === 'payable' ||
                            step.tone === 'credit' ||
                            step.tone === 'zero'
                              ? `${styles.conceptLabel} ${styles.conceptLabelStrong}`
                              : styles.conceptLabel
                          }
                        >
                          {step.label}
                        </span>
                        {step.helpTermId ? <TaxTermHelp termId={step.helpTermId} /> : null}
                      </div>

                      {step.detail ? (
                        <span className={styles.conceptDetail}>{step.detail}</span>
                      ) : null}

                      {step.formula ? (
                        <div className={styles.formulaWrap}>
                          <cr-code variant="accent">{step.formula}</cr-code>
                        </div>
                      ) : null}
                    </div>
                  </td>
                  <td className={`${styles.colNumeric} ${styles.monoCell} ${amountClass}`}>
                    {formatStepBs(step)}
                  </td>
                  <td className={`${styles.colNumeric} ${styles.monoCell} ${styles.utCell}`}>
                    {formatStepUt(step)}
                  </td>
                  <td className={`${styles.colNumeric} ${styles.monoCell} ${styles.usdCell}`}>
                    {formatStepUsd(step)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
