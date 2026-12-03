import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/dropdown';
import '@carlosreyesdev/ui/text';
import type { FiscalParameters } from '../domain/fiscal-parameters';
import { formatBs } from '../domain/numeric';
import type { AutoSaveStatus } from '../hooks/useSimulationPersistence';
import type { Theme } from '../services/theme';
import layoutStyles from '../styles/layout.module.css';
import styles from './AppHeader.module.css';
import { ThemeToggle } from './ThemeToggle';

export interface AppHeaderProps {
  parameters: FiscalParameters;
  isCustomized: boolean;
  hasFiscalErrors?: boolean;
  isOnline?: boolean;
  theme: Theme;
  activeSimulationName?: string | null;
  isSharedPreview?: boolean;
  sharedSimulationName?: string | null;
  autoSaveStatus?: AutoSaveStatus;
  historyCount?: number;
  onToggleTheme: () => void;
  onOpenFiscalDrawer: () => void;
  onOpenSaveDialog: () => void;
  onOpenHistoryDrawer: () => void;
  onOpenShareDialog: () => void;
  onCopySummary: () => void;
  onPrintReport: () => void;
  onRequestReset: () => void;
}

export function AppHeader({
  parameters,
  isCustomized,
  hasFiscalErrors = false,
  isOnline = true,
  theme,
  activeSimulationName = null,
  isSharedPreview = false,
  sharedSimulationName = null,
  historyCount = 0,
  onToggleTheme,
  onOpenFiscalDrawer,
  onOpenSaveDialog,
  onOpenHistoryDrawer,
  onOpenShareDialog,
  onCopySummary,
  onPrintReport,
  onRequestReset,
}: AppHeaderProps) {
  const historyLabel = historyCount > 0 ? `Historial (${historyCount})` : 'Historial';

  const handleMenuSelect = (event: CustomEvent<{ value: string }>) => {
    const value = event.detail?.value;
    switch (value) {
      case 'save':
        onOpenSaveDialog();
        break;
      case 'history':
        onOpenHistoryDrawer();
        break;
      case 'share':
        onOpenShareDialog();
        break;
      case 'copy':
        onCopySummary();
        break;
      case 'print':
        onPrintReport();
        break;
      case 'reset':
        onRequestReset();
        break;
      default:
        break;
    }
  };

  return (
    <header className={styles.header}>
      <div className={`${layoutStyles.container} ${styles.inner}`}>
        <div className={styles.brandGroup}>
          <cr-text as="span" size="sm" weight="bold" mono>
            Calculadora ISLR<span className={styles.brandCountry}> Venezuela</span>
          </cr-text>

          {isSharedPreview ? (
            <cr-badge variant="mint" size="sm" data-testid="active-simulation-badge">
              {sharedSimulationName?.trim() ? sharedSimulationName.trim() : 'Vista compartida'}
            </cr-badge>
          ) : activeSimulationName ? (
            <cr-badge variant="violet" size="sm" data-testid="active-simulation-badge">
              {activeSimulationName}
            </cr-badge>
          ) : null}

          {!isOnline ? (
            <cr-badge variant="warning" size="sm" dot data-testid="offline-status-badge">
              Sin conexión
            </cr-badge>
          ) : null}
        </div>

        <div className={styles.controls}>
          <cr-button
            variant={hasFiscalErrors ? 'danger' : 'outline'}
            size="sm"
            oncr-click={onOpenFiscalDrawer}
            data-testid="fiscal-params-trigger"
            aria-label={`Configurar parámetros fiscales. Ejercicio fiscal ${parameters.fiscalYear}, UT ${formatBs(parameters.utValueBs)}`}
          >
            <span>{parameters.fiscalYear}</span>
            <span className={styles.pillUtFull}> · UT {formatBs(parameters.utValueBs)}</span>
            {isCustomized && !hasFiscalErrors ? (
              <cr-badge slot="suffix" variant="warning" size="sm" dot>
                Editado
              </cr-badge>
            ) : null}
          </cr-button>

          <cr-dropdown align="end" oncr-select={handleMenuSelect} data-testid="simulation-menu">
            <cr-button
              slot="trigger"
              variant="ghost"
              size="sm"
              data-testid="simulation-menu-trigger"
            >
              <span className={styles.menuTriggerContent}>
                <span>Opciones</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </span>
            </cr-button>

            <cr-menu-item value="save">Guardar simulación</cr-menu-item>
            <cr-menu-item value="history">{historyLabel}</cr-menu-item>
            <cr-menu-item value="share">Compartir enlace</cr-menu-item>
            <cr-menu-item value="copy">Copiar resumen</cr-menu-item>
            <cr-menu-item value="print">Imprimir / PDF</cr-menu-item>
            <cr-menu-item value="reset" variant="danger">
              Nueva simulación
            </cr-menu-item>
          </cr-dropdown>

          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>
    </header>
  );
}
