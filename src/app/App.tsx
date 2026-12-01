import { AppFooter } from '../components/AppFooter';
import { AppHeader } from '../components/AppHeader';
import { WorkspacePlaceholder } from '../components/WorkspacePlaceholder';
import { useTheme } from '../hooks/useTheme';
import styles from '../styles/layout.module.css';
import { DEFAULT_FISCAL_YEAR } from './constants';

export function App() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#main-content">
        Saltar al contenido principal
      </a>
      <AppHeader fiscalYear={DEFAULT_FISCAL_YEAR} theme={theme} onToggleTheme={toggleTheme} />
      <WorkspacePlaceholder fiscalYear={DEFAULT_FISCAL_YEAR} />
      <AppFooter />
    </div>
  );
}
