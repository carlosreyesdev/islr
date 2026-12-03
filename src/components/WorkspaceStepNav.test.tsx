import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceStepNav } from './WorkspaceStepNav';

describe('WorkspaceStepNav', () => {
  it('renders semantic navigation landmark with all 4 sequential ISLR steps in empty state', () => {
    render(
      <WorkspaceStepNav
        incomeTotalUt={0}
        incomeMode="lump-sum"
        incomeEntryCount={1}
        activeRegime="single"
        appliedDeductionUt={774}
        totalRebatesUt={10}
        hasCredits={false}
        marginalRatePercent={0}
        hasTaxableIncome={false}
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Pasos de la simulación' });
    expect(nav).toBeInTheDocument();

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(4);
    expect(links[0]).toHaveAttribute('href', '#seccion-ingresos');
    expect(links[1]).toHaveAttribute('href', '#seccion-desgravamenes');
    expect(links[2]).toHaveAttribute('href', '#seccion-rebajas');
    expect(links[3]).toHaveAttribute('href', '#desglose-calculo');

    expect(nav).toHaveTextContent('Ingresos');
    expect(nav).toHaveTextContent('Sin ingresos');
    expect(nav).toHaveTextContent('Desgravámenes');
    expect(nav).toHaveTextContent('Único · 774 UT');
    expect(nav).toHaveTextContent('Rebajas y créditos');
    expect(nav).toHaveTextContent('10 UT');
    expect(nav).toHaveTextContent('Desglose y Tarifa N° 1');
    expect(nav).toHaveTextContent('Sin impuesto');
  });

  it('displays live itemized income count, itemized deduction regime, credits indicator, and active bracket rate', () => {
    render(
      <WorkspaceStepNav
        incomeTotalUt={4651.16}
        incomeMode="itemized"
        incomeEntryCount={12}
        activeRegime="itemized"
        appliedDeductionUt={1450}
        totalRebatesUt={30}
        hasCredits
        marginalRatePercent={20}
        hasTaxableIncome
      />,
    );

    const nav = screen.getByTestId('workspace-step-nav');
    expect(nav).toHaveTextContent('12 reg. · 4.651,16 UT');
    expect(nav).toHaveTextContent('Detallado · 1.450 UT');
    expect(nav).toHaveTextContent('30 UT + créditos');
    expect(nav).toHaveTextContent('Tramo 20%');
  });

  it('scrolls and moves focus to target section when a step link is clicked', () => {
    const scrollIntoView = vi.fn();
    const focus = vi.fn();

    const target = document.createElement('section');
    target.id = 'seccion-desgravamenes';
    target.tabIndex = -1;
    target.scrollIntoView = scrollIntoView;
    target.focus = focus;
    document.body.appendChild(target);

    try {
      render(
        <WorkspaceStepNav
          incomeTotalUt={1000}
          incomeMode="lump-sum"
          incomeEntryCount={1}
          activeRegime="single"
          appliedDeductionUt={774}
          totalRebatesUt={10}
          hasCredits={false}
          marginalRatePercent={6}
          hasTaxableIncome
        />,
      );

      const deductionsLink = screen.getByRole('link', { name: /Desgravámenes/i });
      fireEvent.click(deductionsLink);

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    } finally {
      target.remove();
    }
  });
});
