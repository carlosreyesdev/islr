import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/text';
import styles from './SharedSimulationBanner.module.css';

export interface SharedSimulationBannerProps {
  sharedName: string | null;
  hasPriorLocalDraft: boolean;
  onSaveToHistory: () => void;
  onAdoptAsDraft: () => void;
  onReturnToLocal: () => void;
}

export function SharedSimulationBanner({
  sharedName,
  hasPriorLocalDraft,
  onSaveToHistory,
  onAdoptAsDraft,
  onReturnToLocal,
}: SharedSimulationBannerProps) {
  const heading = sharedName
    ? `Estás viendo una simulación compartida: "${sharedName}"`
    : 'Estás viendo una simulación compartida';

  return (
    <cr-alert variant="info" heading={heading} data-testid="shared-simulation-banner">
      <div className={styles.content}>
        <cr-text as="p" size="sm" tone="secondary">
          Tu borrador local anterior y tu historial guardado permanecen protegidos y no se han
          modificado. Puedes explorar o ajustar esta simulación temporalmente, guardarla en tu
          historial o adoptarla como tu borrador local.
        </cr-text>
        <div className={styles.actions}>
          <cr-button variant="primary" size="sm" oncr-click={onSaveToHistory}>
            Guardar en mi historial
          </cr-button>
          <cr-button variant="outline" size="sm" oncr-click={onAdoptAsDraft}>
            Usar como mi borrador
          </cr-button>
          <cr-button variant="ghost" size="sm" oncr-click={onReturnToLocal}>
            {hasPriorLocalDraft ? 'Volver a mi borrador' : 'Ir a calculadora limpia'}
          </cr-button>
        </div>
      </div>
    </cr-alert>
  );
}
