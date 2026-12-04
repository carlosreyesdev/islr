import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

export interface AppDialogProps {
  trigger: ReactNode;
  triggerLabel?: string;
  triggerTitle?: string;
  triggerClassName?: string;
  title: string;
  description: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export function AppDialog({
  trigger,
  triggerLabel,
  triggerTitle,
  triggerClassName,
  title,
  description,
  open,
  onOpenChange,
  children,
}: AppDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        aria-label={triggerLabel}
        title={triggerTitle}
        className={cn(
          'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface-elevated px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring cursor-pointer',
          triggerClassName,
        )}
      >
        {trigger}
      </DialogTrigger>
      <DialogBackdrop className="fixed inset-0 z-40 bg-backdrop backdrop-blur-[1px]" />
      <DialogContent className="fixed left-1/2 top-1/2 z-50 max-h-[85dvh] w-[min(92vw,30rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface-elevated p-5 text-ink shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <DialogTitle className="text-base font-semibold text-ink text-balance">
              {title}
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-ink-muted">
              {description}
            </DialogDescription>
          </div>
          <DialogClose
            aria-label={`Cerrar ${title}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </DialogClose>
        </div>
        <div className="mt-4">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

export interface ConfirmDialogProps {
  trigger: ReactNode;
  triggerLabel?: string;
  triggerTitle?: string;
  triggerDisabled?: boolean;
  triggerClassName?: string;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  agentConfirmReason: string;
  onConfirm: () => void;
}

export function ConfirmDialog({
  trigger,
  triggerLabel,
  triggerTitle,
  triggerDisabled = false,
  triggerClassName,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  agentConfirmReason,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        aria-label={triggerLabel}
        title={triggerTitle}
        disabled={triggerDisabled}
        className={cn(
          'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface-elevated px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-surface-elevated',
          triggerClassName,
        )}
      >
        {trigger}
      </AlertDialogTrigger>
      <AlertDialogBackdrop className="fixed inset-0 z-40 bg-backdrop backdrop-blur-[1px]" />
      <AlertDialogContent className="fixed left-1/2 top-1/2 z-50 max-h-[85dvh] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface-elevated p-5 text-ink shadow-xl">
        <div className="flex flex-col gap-1.5">
          <AlertDialogTitle className="text-base font-semibold text-ink text-balance">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm leading-relaxed text-ink-muted">
            {description}
          </AlertDialogDescription>
        </div>
        <div className="mt-5 flex items-center justify-end gap-2">
          <AlertDialogClose className="inline-flex h-10 items-center justify-center rounded-xl border border-border-strong bg-surface-elevated px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring cursor-pointer">
            {cancelLabel}
          </AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            data-agent-confirm={agentConfirmReason}
            onClick={onConfirm}
            className="inline-flex h-10 items-center justify-center rounded-xl border border-danger bg-danger-soft px-4 text-sm font-medium text-danger transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring cursor-pointer"
          >
            {confirmLabel}
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
