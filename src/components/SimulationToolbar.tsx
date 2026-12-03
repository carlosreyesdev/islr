import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/text';
import type { AutoSaveStatus } from '../hooks/useSimulationPersistence';
import styles from './SimulationToolbar.module.css';

export interface SimulationToolbarProps {
  activeSimulationName: string | null;
  autoSaveStatus: AutoSaveStatus;
  historyCount: number;
  isSharedPreview?: boolean;
  sharedSimulationName?: string | null;
  onOpenSaveDialog: () => void;
  onOpenHistoryDrawer: () => void;
  onRequestReset: () => void;
  onOpenShareDialog: () => void;
  onCopySummary: () => void;
  onPrintReport: () => void;
}

function getAutoSaveStatusCopy(status: AutoSaveStatus, isSharedPreview: boolean): string {
  if (isSharedPreview) {
    return 'Borrador local protegido (auto-guardado pausado)';
  }

  switch (status) {
    case 'saved':
      return 'Borrador guardado automáticamente';
    case 'saving':
      return 'Guardando borrador...';
    case 'unavailable':
      return 'Sin almacenamiento local (solo en memoria)';
    case 'error':
      return 'No se pudo guardar el borrador local';
    default:
      return 'Auto-guardado local activo';
  }
}

export function SimulationToolbar({
  activeSimulationName,
  autoSaveStatus,
  historyCount,
  isSharedPreview = false,
  sharedSimulationName = null,
  onOpenSaveDialog,
  onOpenHistoryDrawer,
  onRequestReset,
  onOpenShareDialog,
  onCopySummary,
  onPrintReport,
}: SimulationToolbarProps) {
  const statusCopy = getAutoSaveStatusCopy(autoSaveStatus, isSharedPreview);
  const historyLabel = historyCount > 0 ? `Historial (${historyCount})` : 'Historial';

  const renderBadge = () => {
    if (isSharedPreview) {
      return (
        <cr-badge variant="mint" size="sm" data-testid="active-simulation-badge">
          {sharedSimulationName?.trim() ? sharedSimulationName.trim() : 'Vista previa compartida'}
        </cr-badge>
      );
    }

    if (activeSimulationName) {
      return (
        <cr-badge variant="violet" size="sm" data-testid="active-simulation-badge">
          {activeSimulationName}
        </cr-badge>
      );
    }

    return (
      <cr-badge variant="default" size="sm" data-testid="active-simulation-badge">
        Borrador local
      </cr-badge>
    );
  };

  return (
    <section aria-label="Gestión de simulaciones locales" data-testid="simulation-toolbar">
      <cr-card variant="outlined" padding="sm">
        <div className={styles.toolbar}>
          <div className={styles.contextColumn}>
            <div className={styles.identityRow}>
              <span className={styles.eyebrow}>Simulación</span>
              {renderBadge()}
            </div>
            <cr-text
              as="p"
              size="xs"
              tone="muted"
              className={
                !isSharedPreview && autoSaveStatus === 'error' ? styles.statusError : undefined
              }
              data-testid="autosave-status"
            >
              {statusCopy}
            </cr-text>
          </div>

          <div className={styles.actionsColumn}>
            <div className={styles.actionGroup}>
              <cr-button variant="primary" size="sm" oncr-click={onOpenSaveDialog}>
                Guardar simulación
              </cr-button>
              <cr-button variant="outline" size="sm" oncr-click={onOpenHistoryDrawer}>
                {historyLabel}
              </cr-button>
              <cr-button variant="ghost" size="sm" oncr-click={onRequestReset}>
                Nueva simulación
              </cr-button>
            </div>

            <span className={styles.groupDivider} aria-hidden="true" />

            <div className={styles.actionGroup}>
              <cr-button variant="outline" size="sm" oncr-click={onOpenShareDialog}>
                Compartir enlace
              </cr-button>
              <cr-button variant="outline" size="sm" oncr-click={onCopySummary}>
                Copiar resumen
              </cr-button>
              <cr-button variant="ghost" size="sm" oncr-click={onPrintReport}>
                Imprimir / PDF
              </cr-button>
            </div>
          </div>
        </div>
      </cr-card>
    </section>
  );
}
