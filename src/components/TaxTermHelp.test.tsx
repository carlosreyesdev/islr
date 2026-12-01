import type { CrPopover } from '@carlosreyesdev/ui/popover';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getTaxGlossaryEntry } from '../domain/tax-glossary';
import { TaxTermHelp } from './TaxTermHelp';

describe('TaxTermHelp', () => {
  it('renders an accessible help trigger and opens/closes the popover on click', async () => {
    const entry = getTaxGlossaryEntry('sustraendo');
    const { container } = render(<TaxTermHelp termId="sustraendo" />);

    const popover = container.querySelector('cr-popover') as CrPopover | null;
    expect(popover).not.toBeNull();
    await popover?.updateComplete;

    const trigger = screen.getByRole('button', { name: entry.triggerAriaLabel });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(popover?.open).toBe(false);
    expect(popover?.shadowRoot?.querySelector('[part="panel"]')).toBeNull();

    fireEvent.click(trigger);
    await popover?.updateComplete;

    await waitFor(() => {
      expect(popover?.open).toBe(true);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
    });

    const panel = popover?.shadowRoot?.querySelector('[part="panel"]');
    expect(panel).not.toBeNull();
    expect(panel?.getAttribute('role')).toBe('dialog');
    expect(panel?.getAttribute('aria-label')).toBe(entry.term);
    expect(screen.getByText(entry.term)).toBeInTheDocument();
    expect(screen.getByText(entry.summary)).toBeInTheDocument();
    expect(screen.getByText(entry.legalReference)).toBeInTheDocument();

    // Clicking trigger again toggles closed
    fireEvent.click(trigger);
    await popover?.updateComplete;

    await waitFor(() => {
      expect(popover?.open).toBe(false);
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
    expect(popover?.shadowRoot?.querySelector('[part="panel"]')).toBeNull();
  });

  it('closes the popover on Escape and on outside click', async () => {
    const entry = getTaxGlossaryEntry('tasa-efectiva');
    const { container } = render(
      <div>
        <TaxTermHelp termId="tasa-efectiva" />
        <button type="button">Exterior</button>
      </div>,
    );

    const popover = container.querySelector('cr-popover') as CrPopover | null;
    await popover?.updateComplete;

    const trigger = screen.getByRole('button', { name: entry.triggerAriaLabel });

    // Open and dismiss via Escape
    fireEvent.click(trigger);
    await popover?.updateComplete;
    await waitFor(() => expect(popover?.open).toBe(true));

    fireEvent.keyDown(trigger, { key: 'Escape' });
    await popover?.updateComplete;
    await waitFor(() => expect(popover?.open).toBe(false));

    // Reopen and dismiss via outside click
    fireEvent.click(trigger);
    await popover?.updateComplete;
    await waitFor(() => expect(popover?.open).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: 'Exterior' }));
    await popover?.updateComplete;
    await waitFor(() => expect(popover?.open).toBe(false));
  });
});
