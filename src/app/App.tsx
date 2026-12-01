import '@carlosreyesdev/ui/alert';
import { useCallback, useMemo, useState } from 'react';
import { AppFooter } from '../components/AppFooter';
import { AppHeader } from '../components/AppHeader';
import { DeductionsSection } from '../components/DeductionsSection';
import { FiscalParametersDrawer } from '../components/FiscalParametersDrawer';
import { FiscalSummaryBar } from '../components/FiscalSummaryBar';
import { IncomeSection } from '../components/IncomeSection';
import { RebatesAndCreditsSection } from '../components/RebatesAndCreditsSection';
import { ResetSimulationDialog } from '../components/ResetSimulationDialog';
import { SaveSimulationDialog } from '../components/SaveSimulationDialog';
import { SimulationHistoryDrawer } from '../components/SimulationHistoryDrawer';
import { SimulationToolbar } from '../components/SimulationToolbar';
import { TaxBreakdownSection } from '../components/TaxBreakdownSection';
import { TaxResultSummaryCard } from '../components/TaxResultSummaryCard';
import type { BcvRatePoint } from '../domain/bcv-rates';
import { compareDeductionRegimes } from '../domain/itemized-deductions';
import {
  buildSavedSimulationSummary,
  buildSimulationSnapshot,
  hasSimulationData,
  mergeBcvSeriesWithSnapshot,
} from '../domain/simulation';
import { useBcvRates } from '../hooks/useBcvRates';
import { useDeductions } from '../hooks/useDeductions';
import { useFiscalParameters } from '../hooks/useFiscalParameters';
import { useIncomeEntries } from '../hooks/useIncomeEntries';
import {
  readInitialSimulationBootState,
  useSimulationPersistence,
} from '../hooks/useSimulationPersistence';
import { useTaxAdjustments } from '../hooks/useTaxAdjustments';
import { useTheme } from '../hooks/useTheme';
import styles from '../styles/layout.module.css';

export function App() {
  const { theme, toggleTheme } = useTheme();
  const [bootState] = useState(() => readInitialSimulationBootState());
  const initialSnapshot = bootState.initialDraftEnvelope?.snapshot;

  const [snapshotBcvPoints, setSnapshotBcvPoints] = useState<BcvRatePoint[]>(
    () => initialSnapshot?.bcvRates.dateRates ?? [],
  );

  const {
    parameters,
    draft,
    errors,
    hasErrors,
    isCustomized,
    setScalarField,
    setBracketField,
    restoreDefaults,
    loadParameters,
  } = useFiscalParameters(initialSnapshot?.fiscalParameters);

  const bcv = useBcvRates();
  const effectiveBcvSeries = useMemo(
    () => mergeBcvSeriesWithSnapshot(bcv.series, snapshotBcvPoints),
    [bcv.series, snapshotBcvPoints],
  );

  const income = useIncomeEntries(effectiveBcvSeries, parameters, initialSnapshot?.income);
  const deductions = useDeductions(
    effectiveBcvSeries,
    parameters,
    income.summary.globalReferenceRateBs,
    income.summary.globalReferenceRateDate,
    initialSnapshot?.deductions,
  );
  const adjustments = useTaxAdjustments(
    parameters.utValueBs,
    income.summary.globalReferenceRateBs,
    initialSnapshot?.adjustments,
  );

  const [isFiscalDrawerOpen, setIsFiscalDrawerOpen] = useState(false);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);

  const comparison = useMemo(() => {
    const grossOverrideResolved = adjustments.resolved.grossIncomeOverride.resolved;
    const annualGrossIncomeBs =
      adjustments.draft.grossIncomeOverride.enabled &&
      adjustments.draft.grossIncomeOverride.amountDraft.trim().length > 0 &&
      grossOverrideResolved?.isValid
        ? grossOverrideResolved.amountBs
        : null;

    return compareDeductionRegimes({
      fiscalParameters: parameters,
      annualNetEnrichmentBs: income.summary.totalIncomeBs,
      annualGrossIncomeBs,
      itemizedDeductions: deductions.resolved,
      regimeSelection: deductions.draft.regimeSelection,
      dependentCount: adjustments.resolved.dependentCount,
      credits: {
        withholdingsBs: adjustments.resolved.withholdings.amountBs,
        advancesBs: adjustments.resolved.advances.amountBs,
        priorCreditsBs: adjustments.resolved.priorCredits.amountBs,
      },
      globalReferenceRateBs: income.summary.globalReferenceRateBs,
    });
  }, [
    parameters,
    income.summary.totalIncomeBs,
    income.summary.globalReferenceRateBs,
    deductions.resolved,
    deductions.draft.regimeSelection,
    adjustments.draft.grossIncomeOverride.enabled,
    adjustments.draft.grossIncomeOverride.amountDraft,
    adjustments.resolved.grossIncomeOverride.resolved,
    adjustments.resolved.dependentCount,
    adjustments.resolved.withholdings.amountBs,
    adjustments.resolved.advances.amountBs,
    adjustments.resolved.priorCredits.amountBs,
  ]);

  const currentSnapshot = useMemo(
    () =>
      buildSimulationSnapshot({
        fiscalParameters: parameters,
        income: income.state,
        incomeSummary: income.summary,
        deductions: deductions.draft,
        resolvedDeductions: deductions.resolved,
        adjustments: adjustments.draft,
      }),
    [
      parameters,
      income.state,
      income.summary,
      deductions.draft,
      deductions.resolved,
      adjustments.draft,
    ],
  );

  const hasData = useMemo(() => hasSimulationData(currentSnapshot), [currentSnapshot]);

  const currentSummary = useMemo(
    () => buildSavedSimulationSummary(comparison.activeResult, income.summary),
    [comparison.activeResult, income.summary],
  );

  const persistence = useSimulationPersistence({
    bootState,
    currentSnapshot,
    hasData,
  });

  const handleOpenSaveFromHistory = useCallback(() => {
    setIsHistoryDrawerOpen(false);
    setIsSaveDialogOpen(true);
  }, []);

  const handleSaveSimulation = useCallback(
    (name: string) => {
      persistence.saveSimulation(name, currentSummary);
      setIsSaveDialogOpen(false);
    },
    [persistence, currentSummary],
  );

  const handleLoadSimulation = useCallback(
    (id: string) => {
      const prepared = persistence.loadSimulation(id, bcv.series);
      if (!prepared) {
        return;
      }

      loadParameters(prepared.fiscalParameters);
      income.loadIncomeState(prepared.income);
      deductions.loadDeductionsDraft(prepared.deductions);
      adjustments.loadAdjustmentsDraft(prepared.adjustments);
      setSnapshotBcvPoints(prepared.snapshotBcvPoints);
      setIsHistoryDrawerOpen(false);
    },
    [persistence, bcv.series, loadParameters, income, deductions, adjustments],
  );

  const handleConfirmReset = useCallback(() => {
    restoreDefaults();
    income.resetIncomeState();
    deductions.resetDeductions();
    adjustments.resetAdjustments();
    setSnapshotBcvPoints([]);
    persistence.clearActiveDraft();
    setIsResetDialogOpen(false);
  }, [restoreDefaults, income, deductions, adjustments, persistence]);

  const handleRequestReset = useCallback(() => {
    if (hasData || persistence.activeSimulationId !== null) {
      setIsResetDialogOpen(true);
      return;
    }
    handleConfirmReset();
  }, [hasData, persistence.activeSimulationId, handleConfirmReset]);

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
          <SimulationToolbar
            activeSimulationName={persistence.activeSimulationName}
            autoSaveStatus={persistence.autoSaveStatus}
            historyCount={persistence.history.length}
            onOpenSaveDialog={() => setIsSaveDialogOpen(true)}
            onOpenHistoryDrawer={() => setIsHistoryDrawerOpen(true)}
            onRequestReset={handleRequestReset}
          />

          {persistence.storageNotice ? (
            <cr-alert
              variant={persistence.storageNotice.variant}
              heading={persistence.storageNotice.heading}
              dismissible
              oncr-dismiss={persistence.dismissStorageNotice}
              data-testid="storage-recovery-notice"
            >
              {persistence.storageNotice.message}
            </cr-alert>
          ) : null}

          <div role="status" aria-live="polite">
            {persistence.feedbackNotice ? (
              <cr-alert
                variant={persistence.feedbackNotice.variant}
                dismissible
                oncr-dismiss={persistence.dismissFeedbackNotice}
                data-testid="simulation-feedback-notice"
              >
                {persistence.feedbackNotice.message}
              </cr-alert>
            ) : null}
          </div>

          <FiscalSummaryBar
            parameters={parameters}
            isCustomized={isCustomized}
            hasErrors={hasErrors}
            onOpenDrawer={() => setIsFiscalDrawerOpen(true)}
            onRestoreDefaults={restoreDefaults}
          />

          <div className={styles.workspaceGrid}>
            <div className={styles.inputsColumn}>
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
              <DeductionsSection
                fiscalParameters={parameters}
                draft={deductions.draft}
                resolved={deductions.resolved}
                comparison={comparison}
                onChangeRegimeSelection={deductions.setRegimeSelection}
                onChangeHousingType={deductions.setHousingType}
                onUpdateField={deductions.updateField}
                onRevertFieldRate={deductions.revertFieldRateToBcv}
              />
              <RebatesAndCreditsSection
                fiscalParameters={parameters}
                annualNetEnrichmentBs={income.summary.totalIncomeBs}
                globalReferenceRateBs={income.summary.globalReferenceRateBs}
                draft={adjustments.draft}
                resolved={adjustments.resolved}
                onChangeDependentCount={adjustments.setDependentCountDraft}
                onIncrementDependents={adjustments.incrementDependents}
                onDecrementDependents={adjustments.decrementDependents}
                onUpdateCreditField={adjustments.updateCreditField}
                onRevertCreditFieldRate={adjustments.revertCreditFieldRate}
                onToggleGrossIncomeOverride={adjustments.setGrossIncomeOverrideEnabled}
                onUpdateGrossIncomeOverride={adjustments.updateGrossIncomeOverride}
                onRevertGrossIncomeOverrideRate={adjustments.revertGrossIncomeOverrideRate}
              />
            </div>

            <div className={styles.resultsColumn}>
              <TaxResultSummaryCard result={comparison.activeResult} comparison={comparison} />
            </div>
          </div>

          <TaxBreakdownSection result={comparison.activeResult} fiscalParameters={parameters} />
        </div>
      </main>
      <FiscalParametersDrawer
        open={isFiscalDrawerOpen}
        parameters={parameters}
        draft={draft}
        errors={errors}
        hasErrors={hasErrors}
        isCustomized={isCustomized}
        onClose={() => setIsFiscalDrawerOpen(false)}
        onChangeScalar={setScalarField}
        onChangeBracket={setBracketField}
        onRestoreDefaults={restoreDefaults}
      />
      <SaveSimulationDialog
        open={isSaveDialogOpen}
        summary={currentSummary}
        onClose={() => setIsSaveDialogOpen(false)}
        onSave={handleSaveSimulation}
      />
      <ResetSimulationDialog
        open={isResetDialogOpen}
        onClose={() => setIsResetDialogOpen(false)}
        onConfirmReset={handleConfirmReset}
      />
      <SimulationHistoryDrawer
        open={isHistoryDrawerOpen}
        items={persistence.history}
        activeSimulationId={persistence.activeSimulationId}
        onClose={() => setIsHistoryDrawerOpen(false)}
        onRequestSave={handleOpenSaveFromHistory}
        onLoad={handleLoadSimulation}
        onRename={persistence.renameSimulation}
        onDuplicate={persistence.duplicateSimulation}
        onDelete={persistence.deleteSimulation}
      />
      <AppFooter />
    </div>
  );
}
