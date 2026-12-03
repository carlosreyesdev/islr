import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/dialog';
import '@carlosreyesdev/ui/text';
import '@carlosreyesdev/ui/textarea';
import type { CrTextarea } from '@carlosreyesdev/ui/textarea';
import { useCallback, useEffect, useRef } from 'react';
import type { ClipboardWriteFailureReason } from '../services/clipboard';
import styles from './ManualCopyDialog.module.css';

export interface ManualCopyDialogProps {
  open: boolean;
  heading: string;
  label: string;
  text: string;
  failureReason: ClipboardWriteFailureReason | null;
  onClose: () => void;
}

function getFailureMessage(reason: ClipboardWriteFailureReason | null): string {
  if (reason === 'denied') {
    return 'El navegador denegó el permiso para escribir automáticamente en el portapapeles.';
  }
  if (reason === 'unavailable') {
    return 'El acceso automático al portapapeles no está disponible en este contexto del navegador.';
  }
  return 'No se pudo completar la copia automática al portapapeles.';
}

function selectCrTextarea(element: CrTextarea | null): void {
  if (!element) {
    return;
  }
  const inner = element.shadowRoot?.querySelector('textarea');
  if (inner) {
    inner.focus();
    inner.select();
    return;
  }
  element.focus();
}

export function ManualCopyDialog({
  open,
  heading,
  label,
  text,
  failureReason,
  onClose,
}: ManualCopyDialogProps) {
  const textareaRef = useRef<CrTextarea | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const timer = setTimeout(() => {
      selectCrTextarea(textareaRef.current);
    }, 0);
    return () => clearTimeout(timer);
  }, [open]);

  const handleSelectAll = useCallback(() => {
    selectCrTextarea(textareaRef.current);
  }, []);

  return (
    <cr-dialog
      open={open}
      heading={heading}
      closeLabel="Cerrar diálogo"
      oncr-close={onClose}
      data-testid="manual-copy-dialog"
    >
      <div className={styles.body}>
        <cr-alert variant="warning">
          {getFailureMessage(failureReason)} Selecciona el contenido a continuación y presiona{' '}
          <strong>Ctrl+C</strong> (o <strong>Cmd+C</strong> en macOS) para copiarlo manualmente.
        </cr-alert>

        <cr-textarea
          ref={textareaRef}
          name="manualCopyText"
          label={label}
          value={text}
          rows={12}
          readonly
          resize="vertical"
          data-testid="manual-copy-textarea"
        />
      </div>

      <div slot="footer" className={styles.footerActions}>
        <cr-button variant="outline" size="sm" oncr-click={handleSelectAll}>
          Seleccionar todo
        </cr-button>
        <cr-button variant="primary" size="sm" oncr-click={onClose}>
          Cerrar
        </cr-button>
      </div>
    </cr-dialog>
  );
}
