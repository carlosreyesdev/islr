import { Popover, PopoverContent, PopoverDescription, PopoverTrigger } from '@ui-sdk/react/popover';
import { HelpCircle } from 'lucide-react';
import { cn } from './cn';

export interface HelpTipProps {
  label: string;
  text: string;
  className?: string;
}

export function HelpTip({ label, text, className }: HelpTipProps) {
  return (
    <Popover openOnHover delay={180} closeDelay={120}>
      <PopoverTrigger
        data-help-tip=""
        aria-label={label}
        title={label}
        className={cn(
          "relative inline-flex h-[1.15em] w-[1.15em] shrink-0 items-center justify-center rounded-full align-[-0.18em] text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring cursor-pointer before:absolute before:-inset-2.5 before:content-['']",
          className,
        )}
      >
        <HelpCircle className="h-[1.05em] w-[1.05em]" strokeWidth={1.75} aria-hidden="true" />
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
