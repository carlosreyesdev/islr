import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from '@ui-sdk/react/drawer';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

export interface SideDrawerProps {
  trigger: ReactNode;
  triggerLabel?: string;
  triggerTitle?: string;
  triggerClassName?: string;
  title: string;
  description: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function SideDrawer({
  trigger,
  triggerLabel,
  triggerTitle,
  triggerClassName,
  title,
  description,
  open,
  onOpenChange,
  children,
  footer,
}: SideDrawerProps) {
  return (
    <Drawer side="right" open={open} onOpenChange={onOpenChange}>
      <DrawerTrigger
        aria-label={triggerLabel}
        title={triggerTitle}
        className={cn(
          'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface-elevated px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring cursor-pointer',
          triggerClassName,
        )}
      >
        {trigger}
      </DrawerTrigger>
      <DrawerBackdrop className="fixed inset-0 z-40 bg-backdrop backdrop-blur-[1px]" />
      <DrawerContent className="z-50 flex h-full w-full max-w-lg flex-col border-l border-border bg-surface-elevated text-ink shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="flex flex-col gap-1">
            <DrawerTitle className="text-base font-semibold text-ink text-balance">
              {title}
            </DrawerTitle>
            <DrawerDescription className="text-xs leading-relaxed text-ink-muted">
              {description}
            </DrawerDescription>
          </div>
          <DrawerClose
            aria-label={`Cerrar ${title}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-transparent text-ink-muted transition-colors hover:border-border hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </DrawerClose>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {children}
        </div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface-subtle px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {footer}
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
