import type { CrAccordion, CrAccordionItem } from '@carlosreyesdev/ui/accordion';
import type { CrAlert } from '@carlosreyesdev/ui/alert';
import type { CrBadge } from '@carlosreyesdev/ui/badge';
import type { CrButton } from '@carlosreyesdev/ui/button';
import type { CrCard } from '@carlosreyesdev/ui/card';
import type { CrCode } from '@carlosreyesdev/ui/code';
import type { CrDialog } from '@carlosreyesdev/ui/dialog';
import type { CrDivider } from '@carlosreyesdev/ui/divider';
import type { CrDrawer } from '@carlosreyesdev/ui/drawer';
import type { CrDropdown, CrMenuItem } from '@carlosreyesdev/ui/dropdown';
import type { CrEmptyState } from '@carlosreyesdev/ui/empty-state';
import type { CrHeading } from '@carlosreyesdev/ui/heading';
import type { CrIconButton } from '@carlosreyesdev/ui/icon-button';
import type { CrInput } from '@carlosreyesdev/ui/input';
import type { CrLink } from '@carlosreyesdev/ui/link';
import type { CrPopover } from '@carlosreyesdev/ui/popover';
import type { CrProgress } from '@carlosreyesdev/ui/progress';
import type { CrRadio, CrRadioGroup } from '@carlosreyesdev/ui/radio';
import type { CrSegmentedControl } from '@carlosreyesdev/ui/segmented-control';
import type { CrSpinner } from '@carlosreyesdev/ui/spinner';
import type { CrStat } from '@carlosreyesdev/ui/stat';
import type { CrSwitch } from '@carlosreyesdev/ui/switch';
import type { CrText } from '@carlosreyesdev/ui/text';
import type { CrTextarea } from '@carlosreyesdev/ui/textarea';
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type CrEventHandlers = {
  [K in `oncr-${string}`]?: (event: CustomEvent<unknown>) => void;
};

type CrCustomProps<T extends HTMLElement> = Partial<
  Omit<T, keyof HTMLElement | 'render' | 'styles' | 'shadowRoot' | 'updateComplete'>
>;

type CrElementProps<T extends HTMLElement, Events extends object = object> = DetailedHTMLProps<
  HTMLAttributes<T>,
  T
> &
  CrCustomProps<T> &
  Events & {
    class?: string;
    part?: string;
    slot?: string;
  };

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'cr-accordion': CrElementProps<CrAccordion>;
      'cr-accordion-item': CrElementProps<
        CrAccordionItem,
        {
          'oncr-toggle'?: (event: CustomEvent<{ open: boolean }>) => void;
        }
      >;
      'cr-alert': CrElementProps<
        CrAlert,
        {
          'oncr-dismiss'?: (event: CustomEvent<void>) => void;
        }
      >;
      'cr-badge': CrElementProps<CrBadge>;
      'cr-button': CrElementProps<
        CrButton,
        {
          'oncr-click'?: (event: CustomEvent<void>) => void;
        }
      >;
      'cr-card': CrElementProps<CrCard>;
      'cr-code': CrElementProps<CrCode>;
      'cr-dialog': CrElementProps<
        CrDialog,
        {
          'oncr-open'?: (event: CustomEvent<void>) => void;
          'oncr-close'?: (event: CustomEvent<void>) => void;
        }
      >;
      'cr-divider': CrElementProps<CrDivider>;
      'cr-drawer': CrElementProps<
        CrDrawer,
        {
          'oncr-open'?: (event: CustomEvent<void>) => void;
          'oncr-close'?: (event: CustomEvent<void>) => void;
        }
      >;
      'cr-dropdown': CrElementProps<
        CrDropdown,
        {
          'oncr-select'?: (event: CustomEvent<{ value: string }>) => void;
        }
      >;
      'cr-menu-item': CrElementProps<
        CrMenuItem,
        {
          'oncr-menu-select'?: (event: CustomEvent<{ value: string }>) => void;
        }
      >;
      'cr-empty-state': CrElementProps<CrEmptyState>;
      'cr-heading': CrElementProps<CrHeading>;
      'cr-icon-button': CrElementProps<
        CrIconButton,
        {
          'oncr-click'?: (event: CustomEvent<void>) => void;
        }
      >;
      'cr-input': CrElementProps<
        CrInput,
        {
          inputMode?: CrInput['inputMode'];
          enterKeyHint?: CrInput['enterKeyHint'];
          autocomplete?: CrInput['autocomplete'];
          autoComplete?: string;
          'oncr-input'?: (event: CustomEvent<{ value: string }>) => void;
          'oncr-change'?: (event: CustomEvent<{ value: string }>) => void;
          'oncr-clear'?: (event: CustomEvent<void>) => void;
        }
      >;
      'cr-link': CrElementProps<CrLink>;
      'cr-popover': CrElementProps<
        CrPopover,
        {
          'oncr-open'?: (event: CustomEvent<void>) => void;
          'oncr-close'?: (event: CustomEvent<void>) => void;
        }
      >;
      'cr-progress': CrElementProps<CrProgress>;
      'cr-radio': CrElementProps<
        CrRadio,
        {
          'oncr-radio-select'?: (event: CustomEvent<{ value: string }>) => void;
        }
      >;
      'cr-radio-group': CrElementProps<
        CrRadioGroup,
        {
          'oncr-change'?: (event: CustomEvent<{ value: string }>) => void;
        }
      >;
      'cr-segmented-control': CrElementProps<
        CrSegmentedControl,
        {
          'oncr-change'?: (event: CustomEvent<{ value: string }>) => void;
        }
      >;
      'cr-spinner': CrElementProps<CrSpinner>;
      'cr-stat': CrElementProps<CrStat>;
      'cr-switch': CrElementProps<
        CrSwitch,
        {
          'oncr-change'?: (event: CustomEvent<{ checked: boolean }>) => void;
        }
      >;
      'cr-text': CrElementProps<CrText>;
      'cr-textarea': CrElementProps<
        CrTextarea,
        {
          'oncr-input'?: (event: CustomEvent<{ value: string }>) => void;
          'oncr-change'?: (event: CustomEvent<{ value: string }>) => void;
        }
      >;
      [tagName: `cr-${string}`]: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> &
        CrEventHandlers &
        Record<string, unknown>;
    }
  }
}
