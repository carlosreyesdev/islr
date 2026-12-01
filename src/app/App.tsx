import { useMemo, useState } from 'react';
import { AppFooter } from '../components/AppFooter';
import { AppHeader } from '../components/AppHeader';
import { DeductionsSection } from '../components/DeductionsSection';
import { FiscalParametersDrawer } from '../components/FiscalParametersDrawer';
import { FiscalSummaryBar } from '../components/FiscalSummaryBar';
import { IncomeSection } from '../components/IncomeSection';
import { RebatesAndCreditsSection } from '../components/RebatesAndCreditsSection';
import { TaxBreakdownSection } from '../components/TaxBreakdownSection';
import { TaxResultSummaryCard } from '../components/TaxResultSummaryCard';
import { compareDeductionRegimes } from '../domain/itemized-deductions';
import { useBcvRates } from '../hooks/useBcvRates';
import { useDeductions } from '../hooks/useDeductions';
import { useFiscalParameters } from '../hooks/useFiscalParameters';
import { useIncomeEntries } from '../hooks/useIncomeEntries';
import { useTaxAdjustments } from '../hooks/useTaxAdjustments';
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
  const deductions = useDeductions(
    bcv.series,
    parameters,
    income.summary.globalReferenceRateBs,
    income.summary.globalReferenceRateDate,
  );
  const adjustments = useTaxAdjustments(parameters.utValueBs, income.summary.globalReferenceRateBs);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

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
