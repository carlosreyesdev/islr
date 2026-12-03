import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BcvRateSeries } from '../domain/bcv-rates';
import {
  cloneSavedSimulation,
  cloneSimulationSnapshot,
  createDuplicateSimulationName,
  type DraftStorageEnvelope,
  formatDefaultSimulationName,
  MAX_SAVED_SIMULATIONS,
  type PreparedLoadedSimulation,
  prepareLoadedSimulation,
  type SavedSimulation,
  type SavedSimulationSummary,
  SIMULATION_SCHEMA_VERSION,
  type SimulationSnapshot,
  sanitizeSimulationName,
} from '../domain/simulation';
import {
  clearDraftEnvelope,
  readDraftEnvelope,
  readHistoryEnvelope,
  STORAGE_UNAVAILABLE_NOTICE,
  STORAGE_UNKNOWN_ERROR_NOTICE,
  writeDraftEnvelope,
  writeHistoryEnvelope,
} from '../services/simulation-storage';

export const DEFAULT_DRAFT_AUTOSAVE_DEBOUNCE_MS = 300;
const FEEDBACK_AUTO_DISMISS_MS = 5000;

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'unavailable' | 'error';

export interface StorageNotice {
  variant: 'warning' | 'danger';
  heading: string;
  message: string;
}

export interface FeedbackNotice {
  variant: 'success' | 'info';
  message: string;
}

export interface InitialSimulationBootState {
  initialDraftEnvelope: DraftStorageEnvelope | null;
  initialHistoryItems: SavedSimulation[];
  initialNotice: StorageNotice | null;
  isStorageAvailable: boolean;
}

export interface UseSimulationPersistenceOptions {
  bootState: InitialSimulationBootState;
  currentSnapshot: SimulationSnapshot;
  hasData: boolean;
  suspendDraftAutoSave?: boolean;
  debounceMs?: number;
  storage?: Storage | null;
}

export interface SaveSimulationResult {
  ok: boolean;
  saved?: SavedSimulation;
}

export interface UseSimulationPersistenceResult {
  history: readonly SavedSimulation[];
  activeSimulationId: string | null;
  activeSimulationName: string | null;
  autoSaveStatus: AutoSaveStatus;
  lastSavedAt: string | null;
  storageNotice: StorageNotice | null;
  feedbackNotice: FeedbackNotice | null;
  dismissStorageNotice: () => void;
  dismissFeedbackNotice: () => void;
  showFeedbackNotice: (notice: FeedbackNotice) => void;
  saveSimulation: (customName: string, summary: SavedSimulationSummary) => SaveSimulationResult;
  loadSimulation: (
    id: string,
    liveBcvSeries: BcvRateSeries | null,
  ) => PreparedLoadedSimulation | null;
  renameSimulation: (id: string, nextName: string) => boolean;
  duplicateSimulation: (id: string) => SavedSimulation | null;
  deleteSimulation: (id: string) => boolean;
  clearActiveDraft: () => void;
  adoptCurrentDraft: (noticeMessage?: string) => void;
  restoreDraftMetadata: (envelope: DraftStorageEnvelope | null) => void;
}

let fallbackSimulationIdCounter = 0;

function generateSimulationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  fallbackSimulationIdCounter += 1;
  return `sim-${Date.now()}-${fallbackSimulationIdCounter}`;
}

/**
 * Synchronously reads persisted draft and history envelopes once at application boot.
 * Designed to be called inside a lazy `useState(() => readInitialSimulationBootState())`
 * initializer so domain hooks hydrate on the very first render with zero empty-state flash.
 */
export function readInitialSimulationBootState(
  storage?: Storage | null,
): InitialSimulationBootState {
  const draftResult = readDraftEnvelope(storage);
  const historyResult = readHistoryEnvelope(storage);

  const isStorageAvailable =
    draftResult.errorCode !== 'unavailable' && historyResult.errorCode !== 'unavailable';

  let initialNotice: StorageNotice | null = null;
  if (!isStorageAvailable) {
    initialNotice = {
      variant: 'warning',
      heading: 'Almacenamiento local no disponible',
      message:
        draftResult.noticeMessage ?? historyResult.noticeMessage ?? STORAGE_UNAVAILABLE_NOTICE,
    };
  } else if (draftResult.noticeMessage && historyResult.noticeMessage) {
    initialNotice = {
      variant: 'warning',
      heading: 'Datos locales recuperados',
      message: `${draftResult.noticeMessage} ${historyResult.noticeMessage}`,
    };
  } else if (draftResult.noticeMessage) {
    initialNotice = {
      variant: 'warning',
      heading: 'Borrador local recuperado',
      message: draftResult.noticeMessage,
    };
  } else if (historyResult.noticeMessage) {
    initialNotice = {
      variant: 'warning',
      heading: 'Historial local recuperado',
      message: historyResult.noticeMessage,
    };
  }

  return {
    initialDraftEnvelope: draftResult.data,
    initialHistoryItems: historyResult.data?.items ?? [],
    initialNotice,
    isStorageAvailable,
  };
}

export function useSimulationPersistence(
  options: UseSimulationPersistenceOptions,
): UseSimulationPersistenceResult {
  const {
    bootState,
    currentSnapshot,
    hasData,
    suspendDraftAutoSave = false,
    debounceMs = DEFAULT_DRAFT_AUTOSAVE_DEBOUNCE_MS,
    storage,
  } = options;

  const [history, setHistory] = useState<SavedSimulation[]>(() => bootState.initialHistoryItems);
  const [activeSimulationId, setActiveSimulationId] = useState<string | null>(
    () => bootState.initialDraftEnvelope?.activeSimulationId ?? null,
  );
  const [activeSimulationName, setActiveSimulationName] = useState<string | null>(
    () => bootState.initialDraftEnvelope?.activeSimulationName ?? null,
  );
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>(() => {
    if (!bootState.isStorageAvailable) {
      return 'unavailable';
    }
    return bootState.initialDraftEnvelope ? 'saved' : 'idle';
  });
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(
    () => bootState.initialDraftEnvelope?.updatedAt ?? null,
  );
  const [storageNotice, setStorageNotice] = useState<StorageNotice | null>(
    () => bootState.initialNotice,
  );
  const [feedbackNotice, setFeedbackNotice] = useState<FeedbackNotice | null>(null);

  const historyRef = useRef<SavedSimulation[]>(history);
  historyRef.current = history;

  const activeSimulationIdRef = useRef<string | null>(activeSimulationId);
  activeSimulationIdRef.current = activeSimulationId;

  const currentSnapshotRef = useRef<SimulationSnapshot>(currentSnapshot);
  currentSnapshotRef.current = currentSnapshot;

  const suspendDraftAutoSaveRef = useRef<boolean>(suspendDraftAutoSave);
  suspendDraftAutoSaveRef.current = suspendDraftAutoSave;

  const hadPersistedDraftRef = useRef<boolean>(bootState.initialDraftEnvelope !== null);
  const lastPersistedSignatureRef = useRef<string | null>(
    bootState.initialDraftEnvelope
      ? JSON.stringify({
          activeSimulationId: bootState.initialDraftEnvelope.activeSimulationId,
          activeSimulationName: bootState.initialDraftEnvelope.activeSimulationName,
          snapshot: bootState.initialDraftEnvelope.snapshot,
        })
      : null,
  );

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDraftRef = useRef<{
    envelope: DraftStorageEnvelope;
    signature: string;
  } | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = useCallback((next: FeedbackNotice) => {
    setFeedbackNotice(next);
    if (feedbackTimerRef.current !== null) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => {
      feedbackTimerRef.current = null;
      setFeedbackNotice(null);
    }, FEEDBACK_AUTO_DISMISS_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const flushPendingDraft = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (suspendDraftAutoSaveRef.current) {
      pendingDraftRef.current = null;
      return;
    }

    const pending = pendingDraftRef.current;
    if (!pending) {
      return;
    }

    pendingDraftRef.current = null;
    const writeResult = writeDraftEnvelope(pending.envelope, storage);
    if (writeResult.ok) {
      hadPersistedDraftRef.current = true;
      lastPersistedSignatureRef.current = pending.signature;
      setAutoSaveStatus('saved');
      setLastSavedAt(pending.envelope.updatedAt);
      return;
    }

    setAutoSaveStatus(writeResult.errorCode === 'unavailable' ? 'unavailable' : 'error');
    setStorageNotice({
      variant: 'warning',
      heading:
        writeResult.errorCode === 'unavailable'
          ? 'Almacenamiento local no disponible'
          : 'No se pudo guardar el borrador local',
      message: writeResult.noticeMessage ?? STORAGE_UNKNOWN_ERROR_NOTICE,
    });
  }, [storage]);

  const draftSignature = useMemo(
    () =>
      JSON.stringify({
        activeSimulationId,
        activeSimulationName,
        snapshot: currentSnapshot,
      }),
    [activeSimulationId, activeSimulationName, currentSnapshot],
  );

  // Debounced auto-save for active working draft
  useEffect(() => {
    if (suspendDraftAutoSave) {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      pendingDraftRef.current = null;
      return;
    }

    if (!bootState.isStorageAvailable) {
      return;
    }

    if (!hasData && !hadPersistedDraftRef.current && activeSimulationId === null) {
      return;
    }

    if (draftSignature === lastPersistedSignatureRef.current) {
      return;
    }

    const envelope: DraftStorageEnvelope = {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      activeSimulationId,
      activeSimulationName,
      snapshot: cloneSimulationSnapshot(currentSnapshot),
    };

    pendingDraftRef.current = {
      envelope,
      signature: draftSignature,
    };
    setAutoSaveStatus('saving');

    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      flushPendingDraft();
    }, debounceMs);
  }, [
    suspendDraftAutoSave,
    bootState.isStorageAvailable,
    hasData,
    activeSimulationId,
    activeSimulationName,
    currentSnapshot,
    draftSignature,
    debounceMs,
    flushPendingDraft,
  ]);

  // Synchronous flush on pagehide / beforeunload and unmount cleanup
  useEffect(() => {
    const handleFlushEvent = () => {
      flushPendingDraft();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', handleFlushEvent);
      window.addEventListener('beforeunload', handleFlushEvent);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', handleFlushEvent);
        window.removeEventListener('beforeunload', handleFlushEvent);
      }
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [flushPendingDraft]);

  const dismissStorageNotice = useCallback(() => {
    setStorageNotice(null);
  }, []);

  const dismissFeedbackNotice = useCallback(() => {
    if (feedbackTimerRef.current !== null) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setFeedbackNotice(null);
  }, []);

  const saveSimulation = useCallback(
    (customName: string, summary: SavedSimulationSummary): SaveSimulationResult => {
      if (historyRef.current.length >= MAX_SAVED_SIMULATIONS) {
        setStorageNotice({
          variant: 'warning',
          heading: 'Límite del historial alcanzado',
          message: `Alcanzaste el límite de ${MAX_SAVED_SIMULATIONS} simulaciones guardadas. Elimina alguna simulación antigua del historial para guardar una nueva.`,
        });
        return { ok: false };
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const fallbackName = formatDefaultSimulationName(summary.fiscalYear, now);
      const name = sanitizeSimulationName(customName, fallbackName);

      const saved: SavedSimulation = {
        id: generateSimulationId(),
        name,
        createdAt: nowIso,
        updatedAt: nowIso,
        snapshot: cloneSimulationSnapshot(currentSnapshotRef.current),
        summary: { ...summary },
      };

      const nextItems = [saved, ...historyRef.current];
      const writeResult = writeHistoryEnvelope(
        {
          schemaVersion: SIMULATION_SCHEMA_VERSION,
          items: nextItems,
        },
        storage,
      );

      if (!writeResult.ok) {
        setStorageNotice({
          variant: 'warning',
          heading: 'No se pudo guardar la simulación',
          message: writeResult.noticeMessage ?? STORAGE_UNKNOWN_ERROR_NOTICE,
        });
        return { ok: false };
      }

      historyRef.current = nextItems;
      setHistory(nextItems);
      setActiveSimulationId(saved.id);
      setActiveSimulationName(saved.name);
      showFeedback({
        variant: 'success',
        message: `Simulación "${saved.name}" guardada en el historial local.`,
      });

      return { ok: true, saved };
    },
    [storage, showFeedback],
  );

  const loadSimulation = useCallback(
    (id: string, liveBcvSeries: BcvRateSeries | null): PreparedLoadedSimulation | null => {
      const target = historyRef.current.find((item) => item.id === id);
      if (!target) {
        return null;
      }

      const prepared = prepareLoadedSimulation(target.snapshot, liveBcvSeries);
      setActiveSimulationId(target.id);
      setActiveSimulationName(target.name);
      showFeedback({
        variant: 'info',
        message: `Simulación "${target.name}" cargada en la calculadora.`,
      });

      return prepared;
    },
    [showFeedback],
  );

  const renameSimulation = useCallback(
    (id: string, nextName: string): boolean => {
      const target = historyRef.current.find((item) => item.id === id);
      if (!target) {
        return false;
      }

      const sanitized = sanitizeSimulationName(nextName, target.name);
      const nowIso = new Date().toISOString();
      const nextItems = historyRef.current.map((item) =>
        item.id === id ? { ...item, name: sanitized, updatedAt: nowIso } : item,
      );

      const writeResult = writeHistoryEnvelope(
        {
          schemaVersion: SIMULATION_SCHEMA_VERSION,
          items: nextItems,
        },
        storage,
      );

      if (!writeResult.ok) {
        setStorageNotice({
          variant: 'warning',
          heading: 'No se pudo renombrar la simulación',
          message: writeResult.noticeMessage ?? STORAGE_UNKNOWN_ERROR_NOTICE,
        });
        return false;
      }

      historyRef.current = nextItems;
      setHistory(nextItems);
      if (activeSimulationIdRef.current === id) {
        setActiveSimulationName(sanitized);
      }
      showFeedback({
        variant: 'success',
        message: `Simulación renombrada a "${sanitized}".`,
      });
      return true;
    },
    [storage, showFeedback],
  );

  const duplicateSimulation = useCallback(
    (id: string): SavedSimulation | null => {
      if (historyRef.current.length >= MAX_SAVED_SIMULATIONS) {
        setStorageNotice({
          variant: 'warning',
          heading: 'Límite del historial alcanzado',
          message: `Alcanzaste el límite de ${MAX_SAVED_SIMULATIONS} simulaciones guardadas. Elimina alguna simulación antigua del historial antes de duplicar.`,
        });
        return null;
      }

      const source = historyRef.current.find((item) => item.id === id);
      if (!source) {
        return null;
      }

      const nowIso = new Date().toISOString();
      const copyName = createDuplicateSimulationName(
        source.name,
        historyRef.current.map((item) => item.name),
      );
      const cloned = cloneSavedSimulation(source);
      const duplicate: SavedSimulation = {
        ...cloned,
        id: generateSimulationId(),
        name: copyName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextItems = [duplicate, ...historyRef.current];
      const writeResult = writeHistoryEnvelope(
        {
          schemaVersion: SIMULATION_SCHEMA_VERSION,
          items: nextItems,
        },
        storage,
      );

      if (!writeResult.ok) {
        setStorageNotice({
          variant: 'warning',
          heading: 'No se pudo duplicar la simulación',
          message: writeResult.noticeMessage ?? STORAGE_UNKNOWN_ERROR_NOTICE,
        });
        return null;
      }

      historyRef.current = nextItems;
      setHistory(nextItems);
      showFeedback({
        variant: 'success',
        message: `Simulación duplicada como "${duplicate.name}".`,
      });
      return duplicate;
    },
    [storage, showFeedback],
  );

  const deleteSimulation = useCallback(
    (id: string): boolean => {
      const target = historyRef.current.find((item) => item.id === id);
      if (!target) {
        return false;
      }

      const nextItems = historyRef.current.filter((item) => item.id !== id);
      const writeResult = writeHistoryEnvelope(
        {
          schemaVersion: SIMULATION_SCHEMA_VERSION,
          items: nextItems,
        },
        storage,
      );

      if (!writeResult.ok) {
        setStorageNotice({
          variant: 'warning',
          heading: 'No se pudo eliminar la simulación',
          message: writeResult.noticeMessage ?? STORAGE_UNKNOWN_ERROR_NOTICE,
        });
        return false;
      }

      historyRef.current = nextItems;
      setHistory(nextItems);

      if (activeSimulationIdRef.current === id) {
        setActiveSimulationId(null);
        setActiveSimulationName(null);
      }

      showFeedback({
        variant: 'info',
        message: `Simulación "${target.name}" eliminada del historial.`,
      });
      return true;
    },
    [storage, showFeedback],
  );

  const clearActiveDraft = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingDraftRef.current = null;
    hadPersistedDraftRef.current = false;
    lastPersistedSignatureRef.current = null;

    clearDraftEnvelope(storage);
    setActiveSimulationId(null);
    setActiveSimulationName(null);
    setLastSavedAt(null);
    setAutoSaveStatus(bootState.isStorageAvailable ? 'idle' : 'unavailable');
    showFeedback({
      variant: 'info',
      message: 'Se inició una nueva simulación limpia. Tu historial guardado permanece intacto.',
    });
  }, [bootState.isStorageAvailable, storage, showFeedback]);

  const adoptCurrentDraft = useCallback(
    (noticeMessage?: string) => {
      lastPersistedSignatureRef.current = null;
      setActiveSimulationId(null);
      setActiveSimulationName(null);
      if (noticeMessage) {
        showFeedback({
          variant: 'success',
          message: noticeMessage,
        });
      }
    },
    [showFeedback],
  );

  const restoreDraftMetadata = useCallback(
    (envelope: DraftStorageEnvelope | null) => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      pendingDraftRef.current = null;

      if (envelope) {
        hadPersistedDraftRef.current = true;
        lastPersistedSignatureRef.current = JSON.stringify({
          activeSimulationId: envelope.activeSimulationId,
          activeSimulationName: envelope.activeSimulationName,
          snapshot: envelope.snapshot,
        });
        setActiveSimulationId(envelope.activeSimulationId);
        setActiveSimulationName(envelope.activeSimulationName);
        setLastSavedAt(envelope.updatedAt);
        setAutoSaveStatus(bootState.isStorageAvailable ? 'saved' : 'unavailable');
      } else {
        hadPersistedDraftRef.current = false;
        lastPersistedSignatureRef.current = null;
        setActiveSimulationId(null);
        setActiveSimulationName(null);
        setLastSavedAt(null);
        setAutoSaveStatus(bootState.isStorageAvailable ? 'idle' : 'unavailable');
      }
    },
    [bootState.isStorageAvailable],
  );

  return {
    history,
    activeSimulationId,
    activeSimulationName,
    autoSaveStatus,
    lastSavedAt,
    storageNotice,
    feedbackNotice,
    dismissStorageNotice,
    dismissFeedbackNotice,
    showFeedbackNotice: showFeedback,
    saveSimulation,
    loadSimulation,
    renameSimulation,
    duplicateSimulation,
    deleteSimulation,
    clearActiveDraft,
    adoptCurrentDraft,
    restoreDraftMetadata,
  };
}
