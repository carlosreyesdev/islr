import { Popover, PopoverContent, PopoverDescription, PopoverTrigger } from '@ui-sdk/react/popover';
import { HelpCircle } from 'lucide-react';

export interface HelpTipProps {
  label: string;
  text: string;
}

export function HelpTip({ label, text }: HelpTipProps) {
  return (
    <Popover openOnHover delay={180} closeDelay={120}>
      <PopoverTrigger
        aria-label={label}
        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring cursor-pointer"
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        sideOffset={6}
        className="z-50 max-w-xs rounded-xl border border-border-strong bg-surface-elevated px-3.5 py-2.5 text-xs leading-relaxed text-ink shadow-md"
      >
        <PopoverDescription>{text}</PopoverDescription>
      </PopoverContent>
    </Popover>
  );
}
