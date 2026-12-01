import {
  type DraftStorageEnvelope,
  type HistoryStorageEnvelope,
  parseDraftStorageEnvelope,
  parseHistoryStorageEnvelope,
} from '../domain/simulation';

export const SIMULATION_DRAFT_STORAGE_KEY = 'islr:draft-v1';
export const SIMULATION_HISTORY_STORAGE_KEY = 'islr:history-v1';

export type StorageErrorCode =
  | 'unavailable'
  | 'quota-exceeded'
  | 'corrupted'
  | 'unsupported-version'
  | 'unknown';

export interface StorageReadResult<T> {
  ok: boolean;
  data: T | null;
  errorCode?: StorageErrorCode;
  noticeMessage?: string;
}

export interface StorageWriteResult {
  ok: boolean;
  errorCode?: StorageErrorCode;
  noticeMessage?: string;
}

export const STORAGE_UNAVAILABLE_NOTICE =
  'El almacenamiento local del navegador no está disponible. La calculadora funcionará normalmente, pero tu borrador y el historial no se conservarán al cerrar la pestaña.';

export const STORAGE_QUOTA_EXCEEDED_NOTICE =
  'El almacenamiento local del navegador está lleno. Elimina alguna simulación guardada en el historial para liberar espacio.';

export const STORAGE_DRAFT_CORRUPTED_NOTICE =
  'Se detectó un borrador local dañado y se inició con valores limpios para evitar errores. Tu historial guardado no fue afectado.';

export const STORAGE_HISTORY_CORRUPTED_NOTICE =
  'No se pudo leer el historial local guardado porque contenía datos dañados. Se restauró un historial vacío.';

export const STORAGE_UNSUPPORTED_VERSION_NOTICE =
  'Los datos guardados pertenecen a una versión no compatible del formato local. Se cargó una sesión limpia para evitar errores.';

export const STORAGE_UNKNOWN_ERROR_NOTICE =
  'Ocurrió un error al acceder al almacenamiento local del navegador. Tus cambios seguirán funcionando en memoria.';

function formatPartialHistoryNotice(skippedCount: number): string {
  return `Algunas simulaciones guardadas tenían un formato inválido y se omitieron (${skippedCount}). Se conservaron las simulaciones válidas.`;
}

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function resolveStorage(storage?: Storage | null): Storage | null {
  return storage === undefined ? getDefaultStorage() : storage;
}

function classifyStorageException(error: unknown): {
  errorCode: StorageErrorCode;
  noticeMessage: string;
} {
  const err = error as { name?: unknown; code?: unknown } | null;
  const name = typeof err?.name === 'string' ? err.name : '';
  const code = typeof err?.code === 'number' ? err.code : -1;

  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014
  ) {
    return {
      errorCode: 'quota-exceeded',
      noticeMessage: STORAGE_QUOTA_EXCEEDED_NOTICE,
    };
  }

  if (name === 'SecurityError') {
    return {
      errorCode: 'unavailable',
      noticeMessage: STORAGE_UNAVAILABLE_NOTICE,
    };
  }

  return {
    errorCode: 'unknown',
    noticeMessage: STORAGE_UNKNOWN_ERROR_NOTICE,
  };
}

export function readDraftEnvelope(
  storage?: Storage | null,
): StorageReadResult<DraftStorageEnvelope> {
  const target = resolveStorage(storage);
  if (!target) {
    return {
      ok: false,
      data: null,
      errorCode: 'unavailable',
      noticeMessage: STORAGE_UNAVAILABLE_NOTICE,
    };
  }

  let raw: string | null;
  try {
    raw = target.getItem(SIMULATION_DRAFT_STORAGE_KEY);
  } catch (error) {
    const classified = classifyStorageException(error);
    return {
      ok: false,
      data: null,
      ...classified,
    };
  }

  if (raw === null) {
    return {
      ok: true,
      data: null,
    };
  }

  const parsed = parseDraftStorageEnvelope(raw);
  if (parsed.status === 'ok' && parsed.data) {
    return {
      ok: true,
      data: parsed.data,
    };
  }

  if (parsed.status === 'unsupported-version') {
    return {
      ok: false,
      data: null,
      errorCode: 'unsupported-version',
      noticeMessage: STORAGE_UNSUPPORTED_VERSION_NOTICE,
    };
  }

  return {
    ok: false,
    data: null,
    errorCode: 'corrupted',
    noticeMessage: STORAGE_DRAFT_CORRUPTED_NOTICE,
  };
}

export function writeDraftEnvelope(
  envelope: DraftStorageEnvelope,
  storage?: Storage | null,
): StorageWriteResult {
  const target = resolveStorage(storage);
  if (!target) {
    return {
      ok: false,
      errorCode: 'unavailable',
      noticeMessage: STORAGE_UNAVAILABLE_NOTICE,
    };
  }

  try {
    target.setItem(SIMULATION_DRAFT_STORAGE_KEY, JSON.stringify(envelope));
    return { ok: true };
  } catch (error) {
    const classified = classifyStorageException(error);
    return {
      ok: false,
      ...classified,
    };
  }
}

export function clearDraftEnvelope(storage?: Storage | null): StorageWriteResult {
  const target = resolveStorage(storage);
  if (!target) {
    return {
      ok: false,
      errorCode: 'unavailable',
      noticeMessage: STORAGE_UNAVAILABLE_NOTICE,
    };
  }

  try {
    target.removeItem(SIMULATION_DRAFT_STORAGE_KEY);
    return { ok: true };
  } catch (error) {
    const classified = classifyStorageException(error);
    return {
      ok: false,
      ...classified,
    };
  }
}

export function readHistoryEnvelope(
  storage?: Storage | null,
): StorageReadResult<HistoryStorageEnvelope> {
  const target = resolveStorage(storage);
  if (!target) {
    return {
      ok: false,
      data: null,
      errorCode: 'unavailable',
      noticeMessage: STORAGE_UNAVAILABLE_NOTICE,
    };
  }

  let raw: string | null;
  try {
    raw = target.getItem(SIMULATION_HISTORY_STORAGE_KEY);
  } catch (error) {
    const classified = classifyStorageException(error);
    return {
      ok: false,
      data: null,
      ...classified,
    };
  }

  if (raw === null) {
    return {
      ok: true,
      data: null,
    };
  }

  const parsed = parseHistoryStorageEnvelope(raw);
  if (parsed.status === 'ok' && parsed.data) {
    return {
      ok: true,
      data: parsed.data,
    };
  }

  if (parsed.status === 'partial' && parsed.data) {
    return {
      ok: true,
      data: parsed.data,
      errorCode: 'corrupted',
      noticeMessage: formatPartialHistoryNotice(parsed.skippedCount ?? 1),
    };
  }

  if (parsed.status === 'unsupported-version') {
    return {
      ok: false,
      data: null,
      errorCode: 'unsupported-version',
      noticeMessage: STORAGE_UNSUPPORTED_VERSION_NOTICE,
    };
  }

  return {
    ok: false,
    data: null,
    errorCode: 'corrupted',
    noticeMessage: STORAGE_HISTORY_CORRUPTED_NOTICE,
  };
}

export function writeHistoryEnvelope(
  envelope: HistoryStorageEnvelope,
  storage?: Storage | null,
): StorageWriteResult {
  const target = resolveStorage(storage);
  if (!target) {
    return {
      ok: false,
      errorCode: 'unavailable',
      noticeMessage: STORAGE_UNAVAILABLE_NOTICE,
    };
  }

  try {
    target.setItem(SIMULATION_HISTORY_STORAGE_KEY, JSON.stringify(envelope));
    return { ok: true };
  } catch (error) {
    const classified = classifyStorageException(error);
    return {
      ok: false,
      ...classified,
    };
  }
}
