import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/popover';
import type { PopoverAlign, PopoverPlacement } from '@carlosreyesdev/ui/popover';
import '@carlosreyesdev/ui/text';
import { useState } from 'react';
import { getTaxGlossaryEntry, type TaxTermId } from '../domain/tax-glossary';
import styles from './TaxTermHelp.module.css';

export interface TaxTermHelpProps {
  termId: TaxTermId;
  placement?: PopoverPlacement;
  align?: PopoverAlign;
}

export function TaxTermHelp({ termId, placement = 'top', align = 'center' }: TaxTermHelpProps) {
  const [isOpen, setIsOpen] = useState(false);
  const entry = getTaxGlossaryEntry(termId);

  return (
    <cr-popover
      className={styles.popover}
      placement={placement}
      align={align}
      label={entry.term}
      closeOnOutside
      oncr-open={() => setIsOpen(true)}
      oncr-close={() => setIsOpen(false)}
    >
      <button
        type="button"
        slot="trigger"
        className={styles.trigger}
        aria-label={entry.triggerAriaLabel}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        data-help-term={termId}
      >
        <span aria-hidden="true">?</span>
      </button>

      <div className={styles.panelBody} data-help-panel={termId}>
        <div className={styles.panelHeader}>
          <span className={styles.panelTitle}>{entry.term}</span>
          <cr-badge variant="outline" size="sm">
            {entry.legalReference}
          </cr-badge>
        </div>
        <cr-text as="p" size="xs" tone="secondary">
          {entry.summary}
        </cr-text>
      </div>
    </cr-popover>
  );
}
