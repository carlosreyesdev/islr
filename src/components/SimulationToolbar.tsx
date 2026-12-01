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
  onOpenSaveDialog: () => void;
  onOpenHistoryDrawer: () => void;
  onRequestReset: () => void;
}

function getAutoSaveStatusCopy(status: AutoSaveStatus): string {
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
  onOpenSaveDialog,
  onOpenHistoryDrawer,
  onRequestReset,
}: SimulationToolbarProps) {
  const statusCopy = getAutoSaveStatusCopy(autoSaveStatus);
  const historyLabel = historyCount > 0 ? `Historial (${historyCount})` : 'Historial';

  return (
    <section aria-label="Gestión de simulaciones locales" data-testid="simulation-toolbar">
      <cr-card variant="outlined" padding="sm">
        <div className={styles.toolbar}>
          <div className={styles.contextColumn}>
            <div className={styles.identityRow}>
              <span className={styles.eyebrow}>Simulación</span>
              {activeSimulationName ? (
                <cr-badge variant="violet" size="sm" data-testid="active-simulation-badge">
                  {activeSimulationName}
                </cr-badge>
              ) : (
                <cr-badge variant="default" size="sm" data-testid="active-simulation-badge">
                  Borrador local
                </cr-badge>
              )}
            </div>
            <cr-text
              as="p"
              size="xs"
              tone="muted"
              className={autoSaveStatus === 'error' ? styles.statusError : undefined}
              data-testid="autosave-status"
            >
              {statusCopy}
            </cr-text>
          </div>

          <div className={styles.actionsColumn}>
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
        </div>
      </cr-card>
    </section>
  );
}
