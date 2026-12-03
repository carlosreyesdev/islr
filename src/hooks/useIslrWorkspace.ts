import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BcvRatePoint } from '../domain/bcv-rates';
import { compareDeductionRegimes } from '../domain/itemized-deductions';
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
import {
  clearShareHashFromUrl,
  getShareBaseUrl,
  readShareStateFromLocation,
} from '../services/share-url';
import { readDraftEnvelope } from '../services/simulation-storage';
import { useBcvRates } from './useBcvRates';
import { useDeductions } from './useDeductions';
import { useFiscalParameters } from './useFiscalParameters';
import { useIncomeEntries } from './useIncomeEntries';
import {
  type InitialSimulationBootState,
  readInitialSimulationBootState,
  useSimulationPersistence,
} from './useSimulationPersistence';
import { useTaxAdjustments } from './useTaxAdjustments';

export interface SharedSessionState {
  active: boolean;
  sharedName: string | null;
  hasPriorLocalDraft: boolean;
}

export interface ShareErrorNotice {
  heading: string;
  message: string;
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

/**
 * Application-level workspace controller hook that composes the pure ISLR engine,
 * BCV rate sync, form drafts, persistence, and URL sharing independently from UI chrome.
 */
export function useIslrWorkspace() {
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

  const fiscal = useFiscalParameters(resolvedBoot.initialFiscalParameters);
  const bcv = useBcvRates();

  const effectiveBcvSeries = useMemo(
    () => mergeBcvSeriesWithSnapshot(bcv.series, snapshotBcvPoints),
    [bcv.series, snapshotBcvPoints],
  );

  const income = useIncomeEntries(
    effectiveBcvSeries,
    fiscal.parameters,
    resolvedBoot.initialIncome,
  );
  const deductions = useDeductions(
    effectiveBcvSeries,
    fiscal.parameters,
    income.summary.globalReferenceRateBs,
    income.summary.globalReferenceRateDate,
    resolvedBoot.initialDeductions,
  );
  const adjustments = useTaxAdjustments(
    fiscal.parameters.utValueBs,
    income.summary.globalReferenceRateBs,
    resolvedBoot.initialAdjustments,
  );

  const hasResultToDisplay =
    income.summary.totalIncomeBs > 0 || adjustments.resolved.totalCreditsBs > 0;

  const comparison = useMemo(() => {
    const grossOverrideResolved = adjustments.resolved.grossIncomeOverride.resolved;
    const annualGrossIncomeBs =
      adjustments.draft.grossIncomeOverride.enabled &&
      adjustments.draft.grossIncomeOverride.amountDraft.trim().length > 0 &&
      grossOverrideResolved?.isValid
        ? grossOverrideResolved.amountBs
        : null;

    return compareDeductionRegimes({
      fiscalParameters: fiscal.parameters,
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
    fiscal.parameters,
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
    () => buildTaxBreakdownModel(comparison.activeResult, fiscal.parameters),
    [comparison.activeResult, fiscal.parameters],
  );

  const currentSnapshot = useMemo(
    () =>
      buildSimulationSnapshot({
        fiscalParameters: fiscal.parameters,
        income: income.state,
        incomeSummary: income.summary,
        deductions: deductions.draft,
        resolvedDeductions: deductions.resolved,
        adjustments: adjustments.draft,
      }),
    [
      fiscal.parameters,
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
        fiscal.loadParameters(prepared.fiscalParameters);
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
  }, [
    bcv.series,
    bootState.initialDraftEnvelope,
    fiscal.loadParameters,
    income.loadIncomeState,
    deductions.loadDeductionsDraft,
    adjustments.loadAdjustmentsDraft,
  ]);

  const exitSharedSession = useCallback(() => {
    setSharedSession((prev) => ({
      ...prev,
      active: false,
      sharedName: null,
    }));
    clearShareHashFromUrl();
  }, []);

  const dismissShareError = useCallback(() => {
    setShareErrorNotice(null);
  }, []);

  const saveSimulation = useCallback(
    (name: string) => {
      const result = persistence.saveSimulation(name, currentSummary);
      if (result.ok && sharedSession.active) {
        exitSharedSession();
      }
      return result;
    },
    [persistence, currentSummary, sharedSession.active, exitSharedSession],
  );

  const loadSimulation = useCallback(
    (id: string): boolean => {
      const prepared = persistence.loadSimulation(id, bcv.series);
      if (!prepared) {
        return false;
      }

      if (sharedSession.active) {
        exitSharedSession();
      }

      fiscal.loadParameters(prepared.fiscalParameters);
      income.loadIncomeState(prepared.income);
      deductions.loadDeductionsDraft(prepared.deductions);
      adjustments.loadAdjustmentsDraft(prepared.adjustments);
      setSnapshotBcvPoints(prepared.snapshotBcvPoints);
      return true;
    },
    [
      persistence,
      bcv.series,
      sharedSession.active,
      exitSharedSession,
      fiscal.loadParameters,
      income.loadIncomeState,
      deductions.loadDeductionsDraft,
      adjustments.loadAdjustmentsDraft,
    ],
  );

  const resetSimulation = useCallback(() => {
    if (sharedSession.active) {
      exitSharedSession();
    }
    fiscal.restoreDefaults();
    income.resetIncomeState();
    deductions.resetDeductions();
    adjustments.resetAdjustments();
    setSnapshotBcvPoints([]);
    persistence.clearActiveDraft();
  }, [
    sharedSession.active,
    exitSharedSession,
    fiscal.restoreDefaults,
    income.resetIncomeState,
    deductions.resetDeductions,
    adjustments.resetAdjustments,
    persistence,
  ]);

  const adoptSharedAsDraft = useCallback(() => {
    persistence.adoptCurrentDraft('Simulación compartida adoptada como tu borrador local.');
    exitSharedSession();
  }, [persistence, exitSharedSession]);

  const returnFromShared = useCallback(() => {
    const priorEnvelope = readDraftEnvelope().data ?? bootState.initialDraftEnvelope;
    if (priorEnvelope) {
      const prepared = prepareLoadedSimulation(priorEnvelope.snapshot, bcv.series);
      fiscal.loadParameters(prepared.fiscalParameters);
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

    fiscal.restoreDefaults();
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
    fiscal.loadParameters,
    fiscal.restoreDefaults,
    income.loadIncomeState,
    income.resetIncomeState,
    deductions.loadDeductionsDraft,
    deductions.resetDeductions,
    adjustments.loadAdjustmentsDraft,
    adjustments.resetAdjustments,
    persistence,
    exitSharedSession,
  ]);

  const effectiveDisplayName = sharedSession.active
    ? sharedSession.sharedName
    : persistence.activeSimulationName;

  const buildShareUrlResult = useCallback((): ShareUrlBuildResult => {
    const encoded = encodeSharePayload({
      snapshot: currentSnapshot,
      name: effectiveDisplayName,
    });
    return buildShareUrl(getShareBaseUrl(), encoded);
  }, [currentSnapshot, effectiveDisplayName]);

  const buildSummaryText = useCallback(
    (generatedAt: Date = new Date()): string =>
      formatSimulationSummaryText({
        simulationName: effectiveDisplayName,
        fiscalParameters: fiscal.parameters,
        isFiscalCustomized: fiscal.isCustomized,
        incomeSummary: income.summary,
        comparison,
        breakdown,
        generatedAt,
      }),
    [
      effectiveDisplayName,
      fiscal.parameters,
      fiscal.isCustomized,
      income.summary,
      comparison,
      breakdown,
    ],
  );

  return {
    fiscal,
    bcv,
    income,
    deductions,
    adjustments,
    comparison,
    breakdown,
    currentSnapshot,
    currentSummary,
    hasData,
    hasResultToDisplay,
    persistence,
    sharedSession,
    shareErrorNotice,
    effectiveDisplayName,
    dismissShareError,
    saveSimulation,
    loadSimulation,
    resetSimulation,
    adoptSharedAsDraft,
    returnFromShared,
    buildShareUrlResult,
    buildSummaryText,
  };
}
