import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/code';
import '@carlosreyesdev/ui/dialog';
import '@carlosreyesdev/ui/text';
import '@carlosreyesdev/ui/textarea';
import type { CrTextarea } from '@carlosreyesdev/ui/textarea';
import { useCallback, useRef } from 'react';
import type { ShareUrlBuildResult } from '../domain/share-codec';
import styles from './ShareSimulationDialog.module.css';

export type ShareCopyStatus = 'idle' | 'copied' | 'fallback';

export interface ShareSimulationDialogProps {
  open: boolean;
  shareResult: ShareUrlBuildResult | null;
  copyStatus: ShareCopyStatus;
  onClose: () => void;
  onCopyLink: () => void;
  onCopySummaryInstead: () => void;
  onPrintInstead: () => void;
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

export function ShareSimulationDialog({
  open,
  shareResult,
  copyStatus,
  onClose,
  onCopyLink,
  onCopySummaryInstead,
  onPrintInstead,
}: ShareSimulationDialogProps) {
  const textareaRef = useRef<CrTextarea | null>(null);

  const handleSelectLink = useCallback(() => {
    selectCrTextarea(textareaRef.current);
  }, []);

  const url = shareResult?.url ?? '';
  const urlLength = shareResult?.urlLength ?? 0;
  const lengthStatus = shareResult?.lengthStatus ?? 'ok';
  const lengthNotice = shareResult?.lengthNotice ?? null;

  return (
    <cr-dialog
      open={open}
      heading="Compartir simulación por enlace"
      closeLabel="Cerrar diálogo"
      oncr-close={onClose}
      data-testid="share-simulation-dialog"
    >
      <div className={styles.body}>
        <cr-text as="p" size="sm" tone="secondary">
          Los datos se codifican localmente en el fragmento del enlace (<cr-code>#s=...</cr-code>) y
          nunca pasan por servidores externos. Quien abra el enlace verá una vista previa sin
          sobrescribir su borrador ni su historial local.
        </cr-text>

        {lengthStatus === 'warning' && lengthNotice ? (
          <cr-alert variant="warning" heading="Enlace extenso" data-testid="share-length-warning">
            {lengthNotice}
          </cr-alert>
        ) : null}

        {lengthStatus === 'exceeded' && lengthNotice ? (
          <cr-alert
            variant="danger"
            heading="Longitud máxima recomendada superada"
            data-testid="share-length-warning"
          >
            <div className={styles.warningStack}>
              <span>{lengthNotice}</span>
              <div className={styles.alternativeActions}>
                <cr-button variant="outline" size="sm" oncr-click={onCopySummaryInstead}>
                  Copiar resumen en texto
                </cr-button>
                <cr-button variant="outline" size="sm" oncr-click={onPrintInstead}>
                  Imprimir / PDF
                </cr-button>
              </div>
            </div>
          </cr-alert>
        ) : null}

        <cr-textarea
          ref={textareaRef}
          name="shareUrl"
          label="Enlace compartible"
          value={url}
          rows={3}
          readonly
          resize="none"
          hint={
            copyStatus === 'fallback'
              ? 'No se pudo copiar automáticamente. Selecciona el enlace y usa Ctrl+C / Cmd+C.'
              : `${urlLength.toLocaleString('es-VE')} caracteres · Compactado localmente`
          }
          data-testid="share-url-textarea"
        />

        <div role="status" aria-live="polite" className={styles.statusSlot}>
          {copyStatus === 'copied' ? (
            <cr-alert variant="success" data-testid="share-copy-confirmation">
              Enlace compartido copiado al portapapeles.
            </cr-alert>
          ) : null}
          {copyStatus === 'fallback' ? (
            <cr-alert variant="warning" data-testid="share-copy-fallback">
              El navegador bloqueó el acceso automático al portapapeles. Usa «Seleccionar enlace» y
              copia manualmente con Ctrl+C o Cmd+C.
            </cr-alert>
          ) : null}
        </div>
      </div>

      <div slot="footer" className={styles.footerActions}>
        <cr-button variant="ghost" size="sm" oncr-click={handleSelectLink}>
          Seleccionar enlace
        </cr-button>
        <div className={styles.footerPrimaryGroup}>
          <cr-button variant="ghost" size="sm" oncr-click={onClose}>
            Cerrar
          </cr-button>
          <cr-button variant="primary" size="sm" oncr-click={onCopyLink}>
            {lengthStatus === 'exceeded' ? 'Copiar de todos modos' : 'Copiar enlace'}
          </cr-button>
        </div>
      </div>
    </cr-dialog>
  );
}
