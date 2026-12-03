import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import type { ComponentProps } from 'react';

export { Tabs };

export function AppTabsList({ className = '', ...props }: ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      {...props}
      className={`inline-flex w-full rounded-xl border border-border bg-surface-muted p-1 gap-1 ${className}`}
    />
  );
}

export function AppTabsTab({ className = '', ...props }: ComponentProps<typeof TabsTab>) {
  return (
    <TabsTab
      {...props}
      className={`flex-1 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium text-ink-muted transition-colors cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring hover:text-ink data-selected:bg-surface-elevated data-selected:text-ink data-selected:shadow-xs ${className}`}
    />
  );
}

export function AppTabsPanel({ className = '', ...props }: ComponentProps<typeof TabsPanel>) {
  return <TabsPanel {...props} className={`pt-4 focus-visible:outline-none ${className}`} />;
}
