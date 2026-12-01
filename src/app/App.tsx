import { useState } from 'react';
import { AppFooter } from '../components/AppFooter';
import { AppHeader } from '../components/AppHeader';
import { FiscalParametersDrawer } from '../components/FiscalParametersDrawer';
import { FiscalSummaryBar } from '../components/FiscalSummaryBar';
import { IncomeSection } from '../components/IncomeSection';
import { WorkspacePlaceholder } from '../components/WorkspacePlaceholder';
import { useBcvRates } from '../hooks/useBcvRates';
import { useFiscalParameters } from '../hooks/useFiscalParameters';
import { useIncomeEntries } from '../hooks/useIncomeEntries';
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
  const bcv = useBcvRates();
  const income = useIncomeEntries(bcv.series, parameters);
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
          <IncomeSection
            fiscalParameters={parameters}
            bcvStatus={bcv.status}
            latestBcvRate={bcv.latestRate}
            bcvNoticeMessage={bcv.noticeMessage}
            onRefreshBcv={bcv.refresh}
            incomeState={income.state}
            incomeSummary={income.summary}
            onChangeMode={income.setMode}
            onChangeGlobalRate={income.setGlobalReferenceRate}
            onRevertGlobalRate={income.revertGlobalReferenceRate}
            onUpdateLumpSum={income.updateLumpSum}
            onRevertLumpSumRate={income.revertLumpSumRate}
            onAddEntry={income.addEntry}
            onUpdateEntry={income.updateEntry}
            onRevertEntryRate={income.revertEntryRateToBcv}
            onDuplicateEntry={income.duplicateEntry}
            onRemoveEntry={income.removeEntry}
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
