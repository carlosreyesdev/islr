import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip';
import { HelpCircle } from 'lucide-react';

export interface HelpTipProps {
  label: string;
  text: string;
}

export function HelpTip({ label, text }: HelpTipProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring cursor-pointer"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent
        sideOffset={6}
        className="z-50 max-w-xs rounded-lg border border-border bg-surface-elevated px-3 py-2 text-xs leading-relaxed text-ink shadow-md"
      >
        {text}
      </TooltipContent>
    </Tooltip>
  );
}
