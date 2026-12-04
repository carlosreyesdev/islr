import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import type { ComponentProps } from 'react';
import { cn } from './cn';

export { Tabs };

export function AppTabsList({ className, ...props }: ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      {...props}
      className={cn(
        'inline-flex w-full gap-1 rounded-xl border border-border bg-surface-muted p-1',
        className,
      )}
    />
  );
}

export function AppTabsTab({ className, ...props }: ComponentProps<typeof TabsTab>) {
  return (
    <TabsTab
      {...props}
      className={cn(
        'flex-1 rounded-[10px] px-3 py-2 text-xs sm:text-sm font-medium text-ink-muted transition-colors cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring hover:text-ink data-selected:bg-surface-elevated data-selected:text-ink data-selected:border data-selected:border-border/80',
        className,
      )}
    />
  );
}

export function AppTabsPanel({ className, ...props }: ComponentProps<typeof TabsPanel>) {
  return (
    <TabsPanel
      {...props}
      className={cn(
        'pt-4 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
    />
  );
}
