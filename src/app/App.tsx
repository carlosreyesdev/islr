import '@carlosreyesdev/ui/accordion';
import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/text';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { BcvRatePoint } from '../domain/bcv-rates';
import { compareDeductionRegimes } from '../domain/itemized-deductions';
import { formatBs, formatPercent, formatUt } from '../domain/numeric';
import { buildShareUrl, encodeSharePayload, type ShareUrlBuildResult } from '../domain/share-codec';
import { formatSimulationSummaryText } from '../domain/share-summary';
import {
  buildSavedSimulationSummary,
  buildSimulationSnapshot,
  hasSimulationData,
  mergeBcvSeriesWithSnapshot,
  prepareLoadedSimulation,
} from '../domain/simulation';
import { buildTaxBreakdownModel } from '../domain/tax-breakdown';
import { useBcvRates } from '../hooks/useBcvRates';
import { useCalculationAnnouncements } from '../hooks/useCalculationAnnouncements';
import { useDeductions } from '../hooks/useDeductions';
import { useFiscalParameters } from '../hooks/useFiscalParameters';
import { useIncomeEntries } from '../hooks/useIncomeEntries';
import { useMobileStickyBarVisibility } from '../hooks/useMobileStickyBarVisibility';
import {
  type InitialSimulationBootState,
  readInitialSimulationBootState,
  useSimulationPersistence,
} from '../hooks/useSimulationPersistence';
import { useTaxAdjustments } from '../hooks/useTaxAdjustments';
import { useTheme } from '../hooks/useTheme';
import { type ClipboardWriteFailureReason, copyTextToClipboard } from '../services/clipboard';
import {
  clearShareHashFromUrl,
  getShareBaseUrl,
  readShareStateFromLocation,
} from '../services/share-url';
import { readDraftEnvelope } from '../services/simulation-storage';
import styles from '../styles/layout.module.css';

interface SharedSessionState {
  active: boolean;
  sharedName: string | null;
  hasPriorLocalDraft: boolean;
}

interface ShareErrorNotice {
  heading: string;
  message: string;
}

interface ManualCopyDialogState {
  open: boolean;
  heading: string;
  label: string;
  text: string;
  failureReason: ClipboardWriteFailureReason | null;
}

interface ResolvedBootState {
  persistenceBoot: InitialSimulationBootState;
  initialFiscalParameters:
    | ReturnType<typeof prepareLoadedSimulation>['fiscalParameters']
    | undefined;
  initialIncome: ReturnType<typeof prepareLoadedSimulation>['income'] | undefined;
  initialDeductions: ReturnType<typeof prepareLoadedSimulation>['deductions'] | undefined;
  initialAdjustments: ReturnType<typeof prepareLoadedSimulation>['adjustments'] | undefined;
  initialSnapshotBcvPoints: BcvRatePoint[];
  initialSharedSession: SharedSessionState;
  initialShareErrorNotice: ShareErrorNotice | null;
  shouldClearBrokenHash: boolean;
}

function resolveApplicationBootState(): ResolvedBootState {
  const persistenceBoot = readInitialSimulationBootState();
  const shareLocation = readShareStateFromLocation();

  if (shareLocation.hasShareParam && shareLocation.decoded?.ok) {
    const prepared = prepareLoadedSimulation(shareLocation.decoded.snapshot, null);
    return {
      persistenceBoot,
      initialFiscalParameters: prepared.fiscalParameters,
      initialIncome: prepared.income,
      initialDeductions: prepared.deductions,
      initialAdjustments: prepared.adjustments,
      initialSnapshotBcvPoints: prepared.snapshotBcvPoints,
      initialSharedSession: {
        active: true,
        sharedName: shareLocation.decoded.name,
        hasPriorLocalDraft: persistenceBoot.initialDraftEnvelope !== null,
      },
      initialShareErrorNotice: null,
      shouldClearBrokenHash: false,
    };
  }

  const localSnapshot = persistenceBoot.initialDraftEnvelope?.snapshot;
  const shareErrorNotice: ShareErrorNotice | null =
    shareLocation.hasShareParam && shareLocation.decoded && !shareLocation.decoded.ok
      ? {
          heading: 'Enlace compartido no válido',
          message: shareLocation.decoded.message,
        }
      : null;

  return {
    persistenceBoot,
    initialFiscalParameters: localSnapshot?.fiscalParameters,
    initialIncome: localSnapshot?.income,
    initialDeductions: localSnapshot?.deductions,
    initialAdjustments: localSnapshot?.adjustments,
    initialSnapshotBcvPoints: localSnapshot?.bcvRates.dateRates ?? [],
    initialSharedSession: {
      active: false,
      sharedName: null,
      hasPriorLocalDraft: persistenceBoot.initialDraftEnvelope !== null,
    },
    initialShareErrorNotice: shareErrorNotice,
    shouldClearBrokenHash: shareErrorNotice !== null,
  };
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const [resolvedBoot] = useState<ResolvedBootState>(() => resolveApplicationBootState());
  const bootState = resolvedBoot.persistenceBoot;

  const [snapshotBcvPoints, setSnapshotBcvPoints] = useState<BcvRatePoint[]>(
    () => resolvedBoot.initialSnapshotBcvPoints,
  );
  const [sharedSession, setSharedSession] = useState<SharedSessionState>(
    () => resolvedBoot.initialSharedSession,
  );
  const [shareErrorNotice, setShareErrorNotice] = useState<ShareErrorNotice | null>(
    () => resolvedBoot.initialShareErrorNotice,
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
  } = useFiscalParameters(resolvedBoot.initialFiscalParameters);

  const bcv = useBcvRates();
  const effectiveBcvSeries = useMemo(
    () => mergeBcvSeriesWithSnapshot(bcv.series, snapshotBcvPoints),
    [bcv.series, snapshotBcvPoints],
  );

  const income = useIncomeEntries(effectiveBcvSeries, parameters, resolvedBoot.initialIncome);
  const deductions = useDeductions(
    effectiveBcvSeries,
    parameters,
    income.summary.globalReferenceRateBs,
    income.summary.globalReferenceRateDate,
    resolvedBoot.initialDeductions,
  );
  const adjustments = useTaxAdjustments(
    parameters.utValueBs,
    income.summary.globalReferenceRateBs,
    resolvedBoot.initialAdjustments,
  );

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

  const hasResultToDisplay =
    income.summary.totalIncomeBs > 0 || adjustments.resolved.totalCreditsBs > 0;

  const mobileStickyBar = useMobileStickyBarVisibility({
    summaryCardRef,
    enabled: hasResultToDisplay,
  });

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

  const breakdown = useMemo(
    () => buildTaxBreakdownModel(comparison.activeResult, parameters),
    [comparison.activeResult, parameters],
  );

  const liveAnnouncement = useCalculationAnnouncements({
    comparison,
    isOnline: bcv.isOnline,
  });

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
    suspendDraftAutoSave: sharedSession.active,
  });

  // Clean up malformed `#s=...` hash on initial mount
  useEffect(() => {
    if (resolvedBoot.shouldClearBrokenHash) {
      clearShareHashFromUrl();
    }
  }, [resolvedBoot.shouldClearBrokenHash]);

  // Same-tab `hashchange` listener for opening shared URLs without full page reload
  useEffect(() => {
    const handleHashChange = () => {
      const shareLocation = readShareStateFromLocation();
      if (!shareLocation.hasShareParam) {
        return;
      }

      if (shareLocation.decoded?.ok) {
        const prepared = prepareLoadedSimulation(shareLocation.decoded.snapshot, bcv.series);
        loadParameters(prepared.fiscalParameters);
        income.loadIncomeState(prepared.income);
        deductions.loadDeductionsDraft(prepared.deductions);
        adjustments.loadAdjustmentsDraft(prepared.adjustments);
        setSnapshotBcvPoints(prepared.snapshotBcvPoints);
        const priorLocal = readDraftEnvelope().data ?? bootState.initialDraftEnvelope;
        setSharedSession({
          active: true,
          sharedName: shareLocation.decoded.name,
          hasPriorLocalDraft: priorLocal !== null,
        });
        setShareErrorNotice(null);
        return;
      }

      clearShareHashFromUrl();
      setShareErrorNotice({
        heading: 'Enlace compartido no válido',
        message:
          shareLocation.decoded?.message ??
          'El enlace compartido no pudo interpretarse. Se mantuvo tu simulación actual intacta.',
      });
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [bcv.series, bootState.initialDraftEnvelope, loadParameters, income, deductions, adjustments]);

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

  const exitSharedSession = useCallback(() => {
    setSharedSession((prev) => ({
      ...prev,
      active: false,
      sharedName: null,
    }));
    clearShareHashFromUrl();
  }, []);

  const handleOpenSaveFromHistory = useCallback(() => {
    setIsHistoryDrawerOpen(false);
    setIsSaveDialogOpen(true);
  }, []);

  const handleSaveSimulation = useCallback(
    (name: string) => {
      const result = persistence.saveSimulation(name, currentSummary);
      if (result.ok && sharedSession.active) {
        exitSharedSession();
      }
      setIsSaveDialogOpen(false);
    },
    [persistence, currentSummary, sharedSession.active, exitSharedSession],
  );

  const handleLoadSimulation = useCallback(
    (id: string) => {
      const prepared = persistence.loadSimulation(id, bcv.series);
      if (!prepared) {
        return;
      }

      if (sharedSession.active) {
        exitSharedSession();
      }

      loadParameters(prepared.fiscalParameters);
      income.loadIncomeState(prepared.income);
      deductions.loadDeductionsDraft(prepared.deductions);
      adjustments.loadAdjustmentsDraft(prepared.adjustments);
      setSnapshotBcvPoints(prepared.snapshotBcvPoints);
      setIsHistoryDrawerOpen(false);
    },
    [
      persistence,
      bcv.series,
      sharedSession.active,
      exitSharedSession,
      loadParameters,
      income,
      deductions,
      adjustments,
    ],
  );

  const handleConfirmReset = useCallback(() => {
    if (sharedSession.active) {
      exitSharedSession();
    }
    restoreDefaults();
    income.resetIncomeState();
    deductions.resetDeductions();
    adjustments.resetAdjustments();
    setSnapshotBcvPoints([]);
    setIsDeductionsOpen(false);
    setIsRebatesOpen(false);
    setIsBreakdownOpen(false);
    persistence.clearActiveDraft();
    setIsResetDialogOpen(false);
  }, [
    sharedSession.active,
    exitSharedSession,
    restoreDefaults,
    income,
    deductions,
    adjustments,
    persistence,
  ]);

  const handleRequestReset = useCallback(() => {
    if (hasData || persistence.activeSimulationId !== null || sharedSession.active) {
      setIsResetDialogOpen(true);
      return;
    }
    handleConfirmReset();
  }, [hasData, persistence.activeSimulationId, sharedSession.active, handleConfirmReset]);

  const handleAdoptSharedAsDraft = useCallback(() => {
    persistence.adoptCurrentDraft('Simulación compartida adoptada como tu borrador local.');
    exitSharedSession();
  }, [persistence, exitSharedSession]);

  const handleReturnFromShared = useCallback(() => {
    const priorEnvelope = readDraftEnvelope().data ?? bootState.initialDraftEnvelope;
    if (priorEnvelope) {
      const prepared = prepareLoadedSimulation(priorEnvelope.snapshot, bcv.series);
      loadParameters(prepared.fiscalParameters);
      income.loadIncomeState(prepared.income);
      deductions.loadDeductionsDraft(prepared.deductions);
      adjustments.loadAdjustmentsDraft(prepared.adjustments);
      setSnapshotBcvPoints(prepared.snapshotBcvPoints);
      persistence.restoreDraftMetadata(priorEnvelope);
      exitSharedSession();
      persistence.showFeedbackNotice({
        variant: 'info',
        message: 'Volviste a tu borrador local anterior.',
      });
      return;
    }

    restoreDefaults();
    income.resetIncomeState();
    deductions.resetDeductions();
    adjustments.resetAdjustments();
    setSnapshotBcvPoints([]);
    persistence.restoreDraftMetadata(null);
    exitSharedSession();
    persistence.showFeedbackNotice({
      variant: 'info',
      message: 'Se restauró la calculadora limpia.',
    });
  }, [
    bootState.initialDraftEnvelope,
    bcv.series,
    loadParameters,
    income,
    deductions,
    adjustments,
    persistence,
    exitSharedSession,
    restoreDefaults,
  ]);

  const effectiveDisplayName = sharedSession.active
    ? sharedSession.sharedName
    : persistence.activeSimulationName;

  const handleOpenShareDialog = useCallback(() => {
    const encoded = encodeSharePayload({
      snapshot: currentSnapshot,
      name: effectiveDisplayName,
    });
    const built = buildShareUrl(getShareBaseUrl(), encoded);
    setShareUrlResult(built);
    setShareCopyStatus('idle');
    setIsShareDialogOpen(true);
  }, [currentSnapshot, effectiveDisplayName]);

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
    const summaryText = formatSimulationSummaryText({
      simulationName: effectiveDisplayName,
      fiscalParameters: parameters,
      isFiscalCustomized: isCustomized,
      incomeSummary: income.summary,
      comparison,
      breakdown,
      generatedAt: new Date(),
    });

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
  }, [
    effectiveDisplayName,
    parameters,
    isCustomized,
    income.summary,
    comparison,
    breakdown,
    persistence,
  ]);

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
      : `Único (${formatUt(parameters.singleDeductionUt, { maxDecimals: 0 })})`;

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
      : `Solo personal (${formatUt(parameters.personalRebateUt, { maxDecimals: 0 })})`;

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
        parameters={parameters}
        isCustomized={isCustomized}
        hasFiscalErrors={hasErrors}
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
                  onAdoptAsDraft={handleAdoptSharedAsDraft}
                  onReturnToLocal={handleReturnFromShared}
                />
              ) : null}

              {shareErrorNotice ? (
                <cr-alert
                  variant="warning"
                  heading={shareErrorNotice.heading}
                  dismissible
                  dismissLabel="Cerrar aviso"
                  oncr-dismiss={() => setShareErrorNotice(null)}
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
            fiscalParameters={parameters}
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
                  fiscalParameters={parameters}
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
                    fiscalParameters={parameters}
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
        fiscalParameters={parameters}
        isFiscalCustomized={isCustomized}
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
