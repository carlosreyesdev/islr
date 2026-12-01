import { useState } from 'react';
import { AppFooter } from '../components/AppFooter';
import { AppHeader } from '../components/AppHeader';
import { FiscalParametersDrawer } from '../components/FiscalParametersDrawer';
import { FiscalSummaryBar } from '../components/FiscalSummaryBar';
import { WorkspacePlaceholder } from '../components/WorkspacePlaceholder';
import { useFiscalParameters } from '../hooks/useFiscalParameters';
import { useTheme } from '../hooks/useTheme';
import styles from '../styles/layout.module.css';

export function App() {
  const { theme, toggleTheme } = useTheme();
  const {
    parameters,
    draft,
    errors,
    hasErrors,
    isCustomized,
    setScalarField,
    setBracketField,
    restoreDefaults,
  } = useFiscalParameters();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#main-content">
        Saltar al contenido principal
      </a>
      <AppHeader
        fiscalYear={parameters.fiscalYear}
        isCustomized={isCustomized}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
      <main id="main-content" className={styles.main}>
        <div className={`${styles.container} ${styles.workspaceStack}`}>
          <FiscalSummaryBar
            parameters={parameters}
            isCustomized={isCustomized}
            hasErrors={hasErrors}
            onOpenDrawer={() => setIsDrawerOpen(true)}
            onRestoreDefaults={restoreDefaults}
          />
          <WorkspacePlaceholder parameters={parameters} />
        </div>
      </main>
      <FiscalParametersDrawer
        open={isDrawerOpen}
        parameters={parameters}
        draft={draft}
        errors={errors}
        hasErrors={hasErrors}
        isCustomized={isCustomized}
        onClose={() => setIsDrawerOpen(false)}
        onChangeScalar={setScalarField}
        onChangeBracket={setBracketField}
        onRestoreDefaults={restoreDefaults}
      />
      <AppFooter />
    </div>
  );
}
