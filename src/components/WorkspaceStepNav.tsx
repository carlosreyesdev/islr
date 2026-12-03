import type { MouseEvent } from 'react';
import type { DeductionRegime } from '../domain/islr';
import { formatPercent, formatUt } from '../domain/numeric';
import styles from './WorkspaceStepNav.module.css';

export interface WorkspaceStepNavProps {
  incomeTotalUt: number;
  incomeMode: 'lump-sum' | 'itemized';
  incomeEntryCount: number;
  activeRegime: DeductionRegime;
  appliedDeductionUt: number;
  totalRebatesUt: number;
  hasCredits: boolean;
  marginalRatePercent: number;
  hasTaxableIncome: boolean;
}

interface StepItem {
  number: string;
  label: string;
  href: string;
  targetId: string;
  meta: string;
}

export function WorkspaceStepNav({
  incomeTotalUt,
  incomeMode,
  incomeEntryCount,
  activeRegime,
  appliedDeductionUt,
  totalRebatesUt,
  hasCredits,
  marginalRatePercent,
  hasTaxableIncome,
}: WorkspaceStepNavProps) {
  const incomeMeta =
    incomeTotalUt > 0
      ? incomeMode === 'itemized'
        ? `${incomeEntryCount} reg. · ${formatUt(incomeTotalUt)}`
        : formatUt(incomeTotalUt)
      : 'Sin ingresos';

  const deductionMeta = `${activeRegime === 'itemized' ? 'Detallado' : 'Único'} · ${formatUt(appliedDeductionUt)}`;

  const rebatesMeta = hasCredits
    ? `${formatUt(totalRebatesUt)} + créditos`
    : formatUt(totalRebatesUt);

  const breakdownMeta = hasTaxableIncome
    ? `Tramo ${formatPercent(marginalRatePercent)}`
    : 'Sin impuesto';

  const steps: StepItem[] = [
    {
      number: '01',
      label: 'Ingresos',
      href: '#seccion-ingresos',
      targetId: 'seccion-ingresos',
      meta: incomeMeta,
    },
    {
      number: '02',
      label: 'Desgravámenes',
      href: '#seccion-desgravamenes',
      targetId: 'seccion-desgravamenes',
      meta: deductionMeta,
    },
    {
      number: '03',
      label: 'Rebajas y créditos',
      href: '#seccion-rebajas',
      targetId: 'seccion-rebajas',
      meta: rebatesMeta,
    },
    {
      number: '04',
      label: 'Desglose y Tarifa\u00A0N°\u00A01',
      href: '#desglose-calculo',
      targetId: 'desglose-calculo',
      meta: breakdownMeta,
    },
  ];

  const handleStepClick = (event: MouseEvent<HTMLAnchorElement>, targetId: string) => {
    const target = document.getElementById(targetId);
    if (!target) {
      return;
    }
    event.preventDefault();
    if (typeof target.scrollIntoView === 'function') {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
    target.focus({ preventScroll: true });
  };

  return (
    <nav
      aria-label="Pasos de la simulación"
      data-testid="workspace-step-nav"
      className={styles.nav}
    >
      <ol className={styles.list}>
        {steps.map((step) => (
          <li key={step.targetId} className={styles.item}>
            <a
              href={step.href}
              className={styles.link}
              onClick={(event) => handleStepClick(event, step.targetId)}
            >
              <span className={styles.topLine}>
                <span className={styles.stepNumber} aria-hidden="true">
                  {step.number}
                </span>
                <span className={styles.stepLabel}>{step.label}</span>
              </span>
              <span className={styles.stepMeta}>{step.meta}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
