import {
  createToaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from '@ui-sdk/react/toast';
import { X } from 'lucide-react';

export const appToast = createToaster();

export function AppToastRegion() {
  return (
    <ToastRegion
      toaster={appToast}
      aria-label="Notificaciones"
      className="fixed right-4 bottom-4 z-50 flex w-[min(92vw,22rem)] flex-col gap-2 pb-[env(safe-area-inset-bottom)] print:hidden"
    >
      {() => (
        <Toast className="flex items-start justify-between gap-3 rounded-xl border border-border-strong bg-surface-elevated p-3.5 text-ink shadow-lg">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <ToastTitle className="text-sm font-semibold text-ink" />
            <ToastDescription className="text-xs text-ink-muted" />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <ToastAction className="inline-flex h-8 items-center justify-center rounded-lg bg-accent px-2.5 text-xs font-medium text-accent-ink hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring cursor-pointer" />
            <ToastClose
              aria-label="Cerrar notificación"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </ToastClose>
          </div>
        </Toast>
      )}
    </ToastRegion>
  );
}
