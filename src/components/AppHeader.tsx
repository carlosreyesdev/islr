import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/text';
import type { Theme } from '../services/theme';
import styles from '../styles/layout.module.css';
import { ThemeToggle } from './ThemeToggle';

export interface AppHeaderProps {
  fiscalYear: number;
  isCustomized: boolean;
  isOnline?: boolean;
  theme: Theme;
  onToggleTheme: () => void;
}

export function AppHeader({
  fiscalYear,
  isCustomized,
  isOnline = true,
  theme,
  onToggleTheme,
}: AppHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={`${styles.container} ${styles.headerInner}`}>
        <div className={styles.brand}>
          <cr-heading level={1} size="lg">
            Calculadora ISLR Venezuela
          </cr-heading>
          <cr-text as="p" size="xs" tone="muted" mono>
            Persona Natural Residente · Tarifa N° 1
          </cr-text>
        </div>

        <div className={styles.headerControls}>
          <cr-badge variant="mint" size="sm" dot>
            Ejercicio fiscal {fiscalYear}
          </cr-badge>
          {isCustomized ? (
            <cr-badge variant="warning" size="sm" dot>
              Parámetros personalizados
            </cr-badge>
          ) : null}
          {!isOnline ? (
            <cr-badge variant="warning" size="sm" dot data-testid="offline-status-badge">
              Sin conexión
            </cr-badge>
          ) : null}
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>
    </header>
  );
}
