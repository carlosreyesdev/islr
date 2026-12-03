import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/dialog';
import '@carlosreyesdev/ui/text';
import styles from './ResetSimulationDialog.module.css';

export interface ResetSimulationDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirmReset: () => void;
}

export function ResetSimulationDialog({
  open,
  onClose,
  onConfirmReset,
}: ResetSimulationDialogProps) {
  return (
    <cr-dialog
      open={open}
      heading="Iniciar nueva simulación"
      closeLabel="Cerrar diálogo"
      oncr-close={onClose}
      data-testid="reset-simulation-dialog"
    >
      <div className={styles.body}>
        <cr-text as="p" size="sm" tone="secondary">
          Se limpiarán todos los ingresos, desgravámenes, rebajas, retenciones y parámetros fiscales
          personalizados del borrador actual. Tus simulaciones guardadas en el historial
          permanecerán intactas.
        </cr-text>
      </div>

      <div slot="footer" className={styles.footerActions}>
        <cr-button variant="ghost" size="sm" oncr-click={onClose}>
          Cancelar
        </cr-button>
        <cr-button variant="danger" size="sm" oncr-click={onConfirmReset}>
          Limpiar simulación
        </cr-button>
      </div>
    </cr-dialog>
  );
}
