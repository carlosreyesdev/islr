import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/icon-button';
import '@carlosreyesdev/ui/input';
import '@carlosreyesdev/ui/spinner';
import '@carlosreyesdev/ui/text';
import { type BcvRatePoint, formatDateEsVe } from '../domain/bcv-rates';
import type { ConsolidatedIncomeSummary, GlobalReferenceRateState } from '../domain/income';
import { formatDraftNumber, formatRate } from '../domain/numeric';
import type { BcvSyncStatus } from '../hooks/useBcvRates';
import styles from './BcvReferenceBar.module.css';

export interface BcvReferenceBarProps {
  status: BcvSyncStatus;
  latestRate: BcvRatePoint | null;
  noticeMessage: string | null;
  isOnline?: boolean;
  globalReferenceRate: GlobalReferenceRateState;
  summary: ConsolidatedIncomeSummary;
  onChangeGlobalRate: (rawValue: string) => void;
  onRevertGlobalRate: () => void;
  onRefresh: () => void;
}

function readInputEventValue(event: CustomEvent<{ value: string }>): string {
  if (typeof event.detail?.value === 'string') {
    return event.detail.value;
  }
  const target = event.currentTarget as (HTMLElement & { value?: string }) | null;
  return typeof target?.value === 'string' ? target.value : '';
}

export function BcvReferenceBar({
  status,
  latestRate,
  noticeMessage,
  isOnline = true,
  globalReferenceRate,
  summary,
  onChangeGlobalRate,
  onRevertGlobalRate,
  onRefresh,
}: BcvReferenceBarProps) {
  const inputValue = globalReferenceRate.isManualOverride
    ? globalReferenceRate.rateDraft
    : summary.globalReferenceRateBs !== null
      ? formatDraftNumber(summary.globalReferenceRateBs)
      : '';

  const showOfflineOrStaleAlert =
    (!isOnline || status === 'offline' || status === 'stale') && Boolean(noticeMessage);

  const alertHeading = !isOnline
    ? latestRate
      ? 'Modo sin conexión · usando caché local BCV'
      : 'Modo sin conexión · tasa BCV en línea no disponible'
    : status === 'stale'
      ? 'Usando tasas BCV en caché local'
      : 'Consulta BCV no disponible en línea';

  return (
    <section className={styles.wrapper} aria-label="Tasa de referencia BCV">
      <div className={styles.panel}>
        <div className={styles.statusColumn}>
          <div className={styles.statusHeader}>
            <span className={styles.eyebrow}>Tipo de cambio BCV</span>
            {status === 'loading' ? (
              <span className={styles.loadingPill}>
                <cr-spinner size="sm" label="Consultando tasa BCV" />
                <span>Consultando BCV...</span>
              </span>
            ) : null}
            {status === 'ready' && isOnline && latestRate ? (
              <cr-badge variant="mint" size="sm" dot>
                BCV oficial · {formatDateEsVe(latestRate.date)}
              </cr-badge>
            ) : null}
            {!isOnline && latestRate ? (
              <cr-badge variant="warning" size="sm" dot>
                Sin conexión · caché local
              </cr-badge>
            ) : status === 'stale' && latestRate ? (
              <cr-badge variant="warning" size="sm" dot>
                Caché local · {formatDateEsVe(latestRate.date)}
              </cr-badge>
            ) : null}
            {status === 'offline' || (!isOnline && !latestRate) ? (
              <cr-badge variant="warning" size="sm" dot>
                Sin conexión BCV
              </cr-badge>
            ) : null}
            {globalReferenceRate.isManualOverride ? (
              <cr-badge variant="violet" size="sm">
                Referencia manual
              </cr-badge>
            ) : null}
          </div>

          <cr-text as="p" size="xs" tone="muted">
            {latestRate
              ? `Última tasa oficial publicada: ${formatRate(latestRate.rateBs)} (${formatDateEsVe(latestRate.date)}).`
              : 'La tasa de referencia se usa para el equivalente en USD y como respaldo sin conexión.'}
          </cr-text>
        </div>

        <div className={styles.controlsColumn}>
          <div className={styles.rateInputWrap}>
            <cr-input
              name="globalReferenceRate"
              label="Tasa BCV de referencia (Bs/USD)"
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              autocomplete="off"
              size="sm"
              placeholder="Ej. 45,2500"
              value={inputValue}
              error={summary.globalReferenceRateError ?? ''}
              oncr-input={(event) => onChangeGlobalRate(readInputEventValue(event))}
            />
          </div>

          <div className={styles.actionButtons}>
            {globalReferenceRate.isManualOverride && latestRate ? (
              <cr-button variant="ghost" size="sm" oncr-click={onRevertGlobalRate}>
                Usar BCV vigente
              </cr-button>
            ) : null}

            <cr-icon-button
              label={
                !isOnline ? 'Sin conexión — actualización BCV no disponible' : 'Actualizar tasa BCV'
              }
              variant="outline"
              size="sm"
              disabled={status === 'loading' || !isOnline}
              oncr-click={onRefresh}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
                strokeLinejoin="miter"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 0 1-15.3 6.36L3 16" />
                <path d="M3 12a9 9 0 0 1 15.3-6.36L21 8" />
                <path d="M3 21v-5h5" />
                <path d="M21 3v5h-5" />
              </svg>
            </cr-icon-button>
          </div>
        </div>
      </div>

      {showOfflineOrStaleAlert ? (
        <cr-alert variant="warning" heading={alertHeading}>
          {noticeMessage}
        </cr-alert>
      ) : null}
    </section>
  );
}
