import type { CrAlert } from '@carlosreyesdev/ui/alert';
import type { CrBadge } from '@carlosreyesdev/ui/badge';
import type { CrCard } from '@carlosreyesdev/ui/card';
import type { CrDivider } from '@carlosreyesdev/ui/divider';
import type { CrHeading } from '@carlosreyesdev/ui/heading';
import type { CrIconButton } from '@carlosreyesdev/ui/icon-button';
import type { CrText } from '@carlosreyesdev/ui/text';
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
      'cr-alert': CrElementProps<
        CrAlert,
        {
          'oncr-dismiss'?: (event: CustomEvent<void>) => void;
        }
      >;
      'cr-badge': CrElementProps<CrBadge>;
      'cr-card': CrElementProps<CrCard>;
      'cr-divider': CrElementProps<CrDivider>;
      'cr-heading': CrElementProps<CrHeading>;
      'cr-icon-button': CrElementProps<
        CrIconButton,
        {
          'oncr-click'?: (event: CustomEvent<void>) => void;
        }
      >;
      'cr-text': CrElementProps<CrText>;
      [tagName: `cr-${string}`]: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> &
        CrEventHandlers &
        Record<string, unknown>;
    }
  }
}
