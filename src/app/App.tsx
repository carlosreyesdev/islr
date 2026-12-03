import '@carlosreyesdev/ui/accordion';
import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/text';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppFooter } from '../components/AppFooter';
import { AppHeader } from '../components/AppHeader';
import { DeductionsSection } from '../components/DeductionsSection';
import { FiscalParametersDrawer } from '../components/FiscalParametersDrawer';
import { IncomeSection } from '../components/IncomeSection';
import { LiveAnnouncer } from '../components/LiveAnnouncer';
import { ManualCopyDialog } from '../components/ManualCopyDialog';
import { MobileStickySummaryBar } from '../components/MobileStickySummaryBar';
import { PrintableTaxReport } from '../components/PrintableTaxReport';
import { RebatesAndCreditsSection } from '../components/RebatesAndCreditsSection';
import { ResetSimulationDialog } from '../components/ResetSimulationDialog';
import { SaveSimulationDialog } from '../components/SaveSimulationDialog';
import { SharedSimulationBanner } from '../components/SharedSimulationBanner';
import { type ShareCopyStatus, ShareSimulationDialog } from '../components/ShareSimulationDialog';
import { SimulationHistoryDrawer } from '../components/SimulationHistoryDrawer';
import { TaxBreakdownSection } from '../components/TaxBreakdownSection';
import { TaxResultSummaryCard } from '../components/TaxResultSummaryCard';
import { formatBs, formatPercent, formatUt } from '../domain/numeric';
import type { ShareUrlBuildResult } from '../domain/share-codec';
import { useCalculationAnnouncements } from '../hooks/useCalculationAnnouncements';
import { useIslrWorkspace } from '../hooks/useIslrWorkspace';
import { useMobileStickyBarVisibility } from '../hooks/useMobileStickyBarVisibility';
import { useTheme } from '../hooks/useTheme';
import { type ClipboardWriteFailureReason, copyTextToClipboard } from '../services/clipboard';
import styles from '../styles/layout.module.css';

interface ManualCopyDialogState {
  open: boolean;
  heading: string;
  label: string;
  text: string;
  failureReason: ClipboardWriteFailureReason | null;
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const workspace = useIslrWorkspace();
  const {
    fiscal,
    bcv,
    income,
    deductions,
    adjustments,
    comparison,
    breakdown,
    currentSummary,
    hasData,
    hasResultToDisplay,
    persistence,
    sharedSession,
    shareErrorNotice,
    effectiveDisplayName,
  } = workspace;

  const [isFiscalDrawerOpen, setIsFiscalDrawerOpen] = useState(false);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);

  const [isDeductionsOpen, setIsDeductionsOpen] = useState(false);
  const [isRebatesOpen, setIsRebatesOpen] = useState(false);
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);

  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const [shareUrlResult, setShareUrlResult] = useState<ShareUrlBuildResult | null>(null);
  const [shareCopyStatus, setShareCopyStatus] = useState<ShareCopyStatus>('idle');

  const [manualCopyDialog, setManualCopyDialog] = useState<ManualCopyDialogState>({
    open: false,
    heading: 'Copiar resumen manualmente',
    label: 'Resumen formateado',
    text: '',
    failureReason: null,
  });

  const [printedAt, setPrintedAt] = useState<Date>(() => new Date());
  const summaryCardRef = useRef<HTMLDivElement | null>(null);

  const mobileStickyBar = useMobileStickyBarVisibility({
    summaryCardRef,
    enabled: hasResultToDisplay,
  });

  const liveAnnouncement = useCalculationAnnouncements({
    comparison,
    isOnline: bcv.isOnline,
  });

  // Keep printed timestamp fresh for keyboard print (Ctrl/Cmd+P)
  useEffect(() => {
    const handleBeforePrint = () => {
      setPrintedAt(new Date());
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
    };
  }, []);

  const handleNavigateToBreakdown = useCallback(() => {
    setIsBreakdownOpen(true);
    const scrollToTarget = () => {
      const target = document.getElementById('desglose-calculo');
      if (!target) {
        return;
      }
      if (typeof target.scrollIntoView === 'function') {
        const prefersReducedMotion =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }
      target.focus({ preventScroll: true });
    };
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(scrollToTarget);
    } else {
      scrollToTarget();
    }
  }, []);

  const handleOpenSaveFromHistory = useCallback(() => {
    setIsHistoryDrawerOpen(false);
    setIsSaveDialogOpen(true);
  }, []);

  const handleSaveSimulation = useCallback(
    (name: string) => {
      workspace.saveSimulation(name);
      setIsSaveDialogOpen(false);
    },
    [workspace.saveSimulation],
  );

  const handleLoadSimulation = useCallback(
    (id: string) => {
      if (workspace.loadSimulation(id)) {
        setIsHistoryDrawerOpen(false);
      }
    },
    [workspace.loadSimulation],
  );

  const handleConfirmReset = useCallback(() => {
    workspace.resetSimulation();
    setIsDeductionsOpen(false);
    setIsRebatesOpen(false);
    setIsBreakdownOpen(false);
    setIsResetDialogOpen(false);
  }, [workspace.resetSimulation]);

  const handleRequestReset = useCallback(() => {
    if (hasData || persistence.activeSimulationId !== null || sharedSession.active) {
      setIsResetDialogOpen(true);
      return;
    }
    handleConfirmReset();
  }, [hasData, persistence.activeSimulationId, sharedSession.active, handleConfirmReset]);

  const handleOpenShareDialog = useCallback(() => {
    setShareUrlResult(workspace.buildShareUrlResult());
    setShareCopyStatus('idle');
    setIsShareDialogOpen(true);
  }, [workspace.buildShareUrlResult]);

  const handleCopyShareLink = useCallback(async () => {
    if (!shareUrlResult) {
      return;
    }
    const result = await copyTextToClipboard(shareUrlResult.url);
    if (result.ok) {
      setShareCopyStatus('copied');
      persistence.showFeedbackNotice({
        variant: 'success',
        message: 'Enlace compartido copiado al portapapeles.',
      });
      return;
    }
    setShareCopyStatus('fallback');
  }, [shareUrlResult, persistence]);

  const handleCopySummary = useCallback(async () => {
    const summaryText = workspace.buildSummaryText(new Date());
    const result = await copyTextToClipboard(summaryText);
    if (result.ok) {
      persistence.showFeedbackNotice({
        variant: 'success',
        message: 'Resumen copiado al portapapeles.',
      });
      return;
    }

    setManualCopyDialog({
      open: true,
      heading: 'Copiar resumen manualmente',
      label: 'Resumen formateado de ISLR',
      text: summaryText,
      failureReason: result.reason,
    });
  }, [workspace.buildSummaryText, persistence]);

  const handlePrintReport = useCallback(() => {
    setPrintedAt(new Date());
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      try {
        window.print();
      } catch {
        // Ignore restricted print environments.
      }
    }
  }, []);

  const handleCopySummaryFromShareDialog = useCallback(() => {
    setIsShareDialogOpen(false);
    void handleCopySummary();
  }, [handleCopySummary]);

  const handlePrintFromShareDialog = useCallback(() => {
    setIsShareDialogOpen(false);
    handlePrintReport();
  }, [handlePrintReport]);

  const deductionsSummary =
    comparison.activeRegime === 'itemized'
      ? `Detallado · ${formatUt(comparison.activeResult.configuredDeductionUt, { maxDecimals: 0 })}${
          comparison.savingsBs > 0 && !comparison.isSuboptimalManualSelection
            ? ` (ahorro ${formatBs(comparison.savingsBs)})`
            : ''
        }`
      : `Único (${formatUt(fiscal.parameters.singleDeductionUt, { maxDecimals: 0 })})`;

  const rebatesSummaryParts: string[] = [];
  if (adjustments.resolved.dependentCount > 0) {
    rebatesSummaryParts.push(
      adjustments.resolved.dependentCount === 1
        ? '1 carga'
        : `${adjustments.resolved.dependentCount} cargas`,
    );
  }
  if (adjustments.resolved.totalCreditsBs > 0) {
    rebatesSummaryParts.push(`Créditos ${formatBs(adjustments.resolved.totalCreditsBs)}`);
  }
  const rebatesSummary =
    rebatesSummaryParts.length > 0
      ? rebatesSummaryParts.join(' · ')
      : `Solo personal (${formatUt(fiscal.parameters.personalRebateUt, { maxDecimals: 0 })})`;

  const breakdownSummary = comparison.activeResult.matchedBracket
    ? `Tramo ${comparison.activeResult.matchedBracket.id} (${formatPercent(comparison.activeResult.matchedBracket.ratePercent)}) · Efectiva ${formatPercent(comparison.activeResult.effectiveRatePercent, 2)}`
    : 'Exento · 0%';

  const hasNotices = Boolean(
    sharedSession.active ||
      shareErrorNotice ||
      persistence.storageNotice ||
      persistence.feedbackNotice,
  );

  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#main-content">
        Saltar al contenido principal
      </a>
      <AppHeader
        parameters={fiscal.parameters}
        isCustomized={fiscal.isCustomized}
        hasFiscalErrors={fiscal.hasErrors}
        isOnline={bcv.isOnline}
        theme={theme}
        activeSimulationName={persistence.activeSimulationName}
        isSharedPreview={sharedSession.active}
        sharedSimulationName={sharedSession.sharedName}
        autoSaveStatus={persistence.autoSaveStatus}
        historyCount={persistence.history.length}
        onToggleTheme={toggleTheme}
        onOpenFiscalDrawer={() => setIsFiscalDrawerOpen(true)}
        onOpenSaveDialog={() => setIsSaveDialogOpen(true)}
        onOpenHistoryDrawer={() => setIsHistoryDrawerOpen(true)}
        onOpenShareDialog={handleOpenShareDialog}
        onCopySummary={() => {
          void handleCopySummary();
        }}
        onPrintReport={handlePrintReport}
        onRequestReset={handleRequestReset}
      />
      <LiveAnnouncer message={liveAnnouncement} />
      <main id="main-content" tabIndex={-1} className={`${styles.main} no-print`}>
        <div className={`${styles.container} ${styles.workspaceStack}`}>
          {hasNotices ? (
            <div className={styles.noticesStack}>
              {sharedSession.active ? (
                <SharedSimulationBanner
                  sharedName={sharedSession.sharedName}
                  hasPriorLocalDraft={sharedSession.hasPriorLocalDraft}
                  onSaveToHistory={() => setIsSaveDialogOpen(true)}
                  onAdoptAsDraft={workspace.adoptSharedAsDraft}
                  onReturnToLocal={workspace.returnFromShared}
                />
              ) : null}

              {shareErrorNotice ? (
                <cr-alert
                  variant="warning"
                  heading={shareErrorNotice.heading}
                  dismissible
                  dismissLabel="Cerrar aviso"
                  oncr-dismiss={workspace.dismissShareError}
                  data-testid="share-error-notice"
                >
                  {shareErrorNotice.message}
                </cr-alert>
              ) : null}

              {persistence.storageNotice ? (
                <cr-alert
                  variant={persistence.storageNotice.variant}
                  heading={persistence.storageNotice.heading}
                  dismissible
                  dismissLabel="Cerrar aviso"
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
                    dismissLabel="Cerrar aviso"
                    oncr-dismiss={persistence.dismissFeedbackNotice}
                    data-testid="simulation-feedback-notice"
                  >
                    {persistence.feedbackNotice.message}
                  </cr-alert>
                ) : null}
              </div>
            </div>
          ) : (
            <div role="status" aria-live="polite" className="sr-only" />
          )}

          <IncomeSection
            fiscalParameters={fiscal.parameters}
            bcvStatus={bcv.status}
            latestBcvRate={bcv.latestRate}
            bcvNoticeMessage={bcv.noticeMessage}
            isOnline={bcv.isOnline}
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

          {hasResultToDisplay ? (
            <div ref={summaryCardRef} className={styles.resultRegion}>
              <TaxResultSummaryCard
                result={comparison.activeResult}
                comparison={comparison}
                onNavigateToBreakdown={handleNavigateToBreakdown}
                onOpenSaveDialog={() => setIsSaveDialogOpen(true)}
                onOpenShareDialog={handleOpenShareDialog}
                onCopySummary={() => {
                  void handleCopySummary();
                }}
              />
            </div>
          ) : (
            <cr-card variant="default" padding="sm" data-testid="empty-income-prompt">
              <cr-text as="p" size="sm" tone="secondary">
                Escribe tu ingreso anual para ver el impuesto estimado y si te corresponde declarar.
              </cr-text>
            </cr-card>
          )}

          <div className={styles.accordionsGroup}>
            <cr-text as="p" size="sm" weight="medium" tone="secondary">
              Ajusta tu cálculo (opcional)
            </cr-text>

            <cr-accordion multiple>
              <cr-accordion-item
                id="seccion-desgravamenes"
                tabIndex={-1}
                heading={`Gastos deducibles · ${deductionsSummary}`}
                open={isDeductionsOpen}
                oncr-toggle={(event) => setIsDeductionsOpen(Boolean(event.detail?.open))}
                data-testid="panel-deductions"
              >
                <DeductionsSection
                  fiscalParameters={fiscal.parameters}
                  draft={deductions.draft}
                  resolved={deductions.resolved}
                  comparison={comparison}
                  onChangeRegimeSelection={deductions.setRegimeSelection}
                  onChangeHousingType={deductions.setHousingType}
                  onUpdateField={deductions.updateField}
                  onRevertFieldRate={deductions.revertFieldRateToBcv}
                />
              </cr-accordion-item>

              <cr-accordion-item
                id="seccion-rebajas"
                tabIndex={-1}
                heading={`Cargas familiares y retenciones · ${rebatesSummary}`}
                open={isRebatesOpen}
                oncr-toggle={(event) => setIsRebatesOpen(Boolean(event.detail?.open))}
                data-testid="panel-rebates"
              >
                <RebatesAndCreditsSection
                  fiscalParameters={fiscal.parameters}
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
              </cr-accordion-item>

              {hasResultToDisplay ? (
                <cr-accordion-item
                  id="desglose-calculo"
                  tabIndex={-1}
                  heading={`Cómo se calcula y Tarifa N° 1 · ${breakdownSummary}`}
                  open={isBreakdownOpen}
                  oncr-toggle={(event) => setIsBreakdownOpen(Boolean(event.detail?.open))}
                  data-testid="panel-breakdown"
                >
                  <TaxBreakdownSection
                    result={comparison.activeResult}
                    fiscalParameters={fiscal.parameters}
                    model={breakdown}
                  />
                </cr-accordion-item>
              ) : null}
            </cr-accordion>
          </div>
        </div>
      </main>
      <PrintableTaxReport
        simulationName={effectiveDisplayName}
        isSharedPreview={sharedSession.active}
        generatedAt={printedAt}
        fiscalParameters={fiscal.parameters}
        isFiscalCustomized={fiscal.isCustomized}
        incomeState={income.state}
        incomeSummary={income.summary}
        deductionsDraft={deductions.draft}
        resolvedDeductions={deductions.resolved}
        adjustmentsDraft={adjustments.draft}
        resolvedAdjustments={adjustments.resolved}
        comparison={comparison}
        breakdown={breakdown}
      />
      <FiscalParametersDrawer
        open={isFiscalDrawerOpen}
        parameters={fiscal.parameters}
        draft={fiscal.draft}
        errors={fiscal.errors}
        hasErrors={fiscal.hasErrors}
        isCustomized={fiscal.isCustomized}
        onClose={() => setIsFiscalDrawerOpen(false)}
        onChangeScalar={fiscal.setScalarField}
        onChangeBracket={fiscal.setBracketField}
        onRestoreDefaults={fiscal.restoreDefaults}
      />
      <SaveSimulationDialog
        open={isSaveDialogOpen}
        summary={currentSummary}
        initialName={sharedSession.active ? sharedSession.sharedName : null}
        onClose={() => setIsSaveDialogOpen(false)}
        onSave={handleSaveSimulation}
      />
      <ResetSimulationDialog
        open={isResetDialogOpen}
        onClose={() => setIsResetDialogOpen(false)}
        onConfirmReset={handleConfirmReset}
      />
      <ShareSimulationDialog
        open={isShareDialogOpen}
        shareResult={shareUrlResult}
        copyStatus={shareCopyStatus}
        onClose={() => setIsShareDialogOpen(false)}
        onCopyLink={() => {
          void handleCopyShareLink();
        }}
        onCopySummaryInstead={handleCopySummaryFromShareDialog}
        onPrintInstead={handlePrintFromShareDialog}
      />
      <ManualCopyDialog
        open={manualCopyDialog.open}
        heading={manualCopyDialog.heading}
        label={manualCopyDialog.label}
        text={manualCopyDialog.text}
        failureReason={manualCopyDialog.failureReason}
        onClose={() =>
          setManualCopyDialog((prev) => ({
            ...prev,
            open: false,
          }))
        }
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
      <MobileStickySummaryBar
        result={comparison.activeResult}
        comparison={comparison}
        visible={mobileStickyBar.shouldShowBar}
        onNavigateToBreakdown={handleNavigateToBreakdown}
      />
    </div>
  );
}
