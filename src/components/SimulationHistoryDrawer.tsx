import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/divider';
import '@carlosreyesdev/ui/drawer';
import '@carlosreyesdev/ui/empty-state';
import '@carlosreyesdev/ui/input';
import '@carlosreyesdev/ui/text';
import { type KeyboardEvent, useEffect, useState } from 'react';
import { formatBs, formatUsd } from '../domain/numeric';
import {
  formatSavedTimestampEsVe,
  MAX_SIMULATION_NAME_LENGTH,
  type SavedSimulation,
} from '../domain/simulation';
import styles from './SimulationHistoryDrawer.module.css';

export interface SimulationHistoryDrawerProps {
  open: boolean;
  items: readonly SavedSimulation[];
  activeSimulationId: string | null;
  onClose: () => void;
  onRequestSave: () => void;
  onLoad: (id: string) => void;
  onRename: (id: string, nextName: string) => boolean;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

function readInputEventValue(event: CustomEvent<{ value: string }>): string {
  if (typeof event.detail?.value === 'string') {
    return event.detail.value;
  }
  const target = event.currentTarget as (HTMLElement & { value?: string }) | null;
  return typeof target?.value === 'string' ? target.value : '';
}

function getOutcomeDisplay(item: SavedSimulation): {
  label: string;
  value: string;
  subValue: string | null;
  toneClass: string;
} {
  const { summary } = item;
  const subValue = summary.finalBalanceUsd !== null ? formatUsd(summary.finalBalanceUsd) : null;

  if (summary.outcome === 'tax-payable') {
    return {
      label: 'Impuesto a pagar',
      value: formatBs(summary.taxPayableBs),
      subValue,
      toneClass: styles.metricPayable ?? '',
    };
  }

  if (summary.outcome === 'tax-credit') {
    return {
      label: 'Saldo a favor',
      value: formatBs(summary.taxCreditBs),
      subValue,
      toneClass: styles.metricCredit ?? '',
    };
  }

  return {
    label: 'Resultado final',
    value: formatBs(0),
    subValue,
    toneClass: styles.metricZero ?? '',
  };
}

export function SimulationHistoryDrawer({
  open,
  items,
  activeSimulationId,
  onClose,
  onRequestSave,
  onLoad,
  onRename,
  onDuplicate,
  onDelete,
}: SimulationHistoryDrawerProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setRenamingId(null);
      setRenameDraft('');
      setRenameError('');
      setConfirmDeleteId(null);
    }
  }, [open]);

  const startRename = (item: SavedSimulation) => {
    setConfirmDeleteId(null);
    setRenamingId(item.id);
    setRenameDraft(item.name);
    setRenameError('');
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameDraft('');
    setRenameError('');
  };

  const submitRename = (id: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed.length === 0) {
      setRenameError('Ingresa un nombre válido.');
      return;
    }
    if (trimmed.length > MAX_SIMULATION_NAME_LENGTH) {
      setRenameError(`El nombre no puede superar los ${MAX_SIMULATION_NAME_LENGTH} caracteres.`);
      return;
    }
    const ok = onRename(id, trimmed);
    if (ok) {
      cancelRename();
    }
  };

  const handleRenameKeyDown = (id: string) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      submitRename(id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelRename();
    }
  };

  const startDeleteConfirm = (id: string) => {
    cancelRename();
    setConfirmDeleteId(id);
  };

  const confirmDelete = (id: string) => {
    onDelete(id);
    setConfirmDeleteId(null);
  };

  const countLabel =
    items.length === 1 ? '1 simulación guardada' : `${items.length} simulaciones guardadas`;

  return (
    <cr-drawer
      className={styles.drawer}
      open={open}
      placement="right"
      heading="Historial de simulaciones"
      closeLabel="Cerrar panel"
      oncr-close={onClose}
      data-testid="simulation-history-drawer"
    >
      <div className={styles.content}>
        <cr-alert
          variant="info"
          live="off"
          heading="Privacidad local"
          data-testid="history-privacy-notice"
        >
          Tus simulaciones y borrador se guardan únicamente en este navegador (localStorage). Ningún
          dato fiscal se envía a servidores externos.
        </cr-alert>

        {items.length === 0 ? (
          <cr-empty-state
            heading="Aún no tienes simulaciones guardadas"
            description="Guarda el escenario actual para compararlo más adelante o retomarlo en cualquier momento."
            data-testid="history-empty-state"
          >
            <cr-button slot="actions" variant="primary" size="sm" oncr-click={onRequestSave}>
              Guardar simulación actual
            </cr-button>
          </cr-empty-state>
        ) : (
          <ul className={styles.list} aria-label="Simulaciones guardadas">
            {items.map((item) => {
              const isActive = item.id === activeSimulationId;
              const isRenaming = renamingId === item.id;
              const isConfirmingDelete = confirmDeleteId === item.id;
              const outcome = getOutcomeDisplay(item);
              const regimeLabel =
                item.summary.activeRegime === 'itemized'
                  ? 'Desgravamen detallado'
                  : 'Desgravamen único';

              return (
                <li key={item.id} className={styles.listItem}>
                  <article
                    className={`${styles.card} ${isActive ? styles.cardActive : ''}`}
                    data-simulation-id={item.id}
                    data-testid="history-item-card"
                  >
                    <div className={styles.cardHeader}>
                      {isRenaming ? (
                        <div className={styles.renameBlock}>
                          <cr-input
                            name="renameSimulation"
                            label="Nuevo nombre"
                            size="sm"
                            type="text"
                            value={renameDraft}
                            error={renameError}
                            oncr-input={(event: CustomEvent<{ value: string }>) => {
                              const nextValue = readInputEventValue(event);
                              setRenameDraft(nextValue);
                              if (renameError && nextValue.trim().length > 0) {
                                setRenameError('');
                              }
                            }}
                            onKeyDown={handleRenameKeyDown(item.id)}
                          />
                          <div className={styles.inlineActions}>
                            <cr-button
                              variant="primary"
                              size="sm"
                              oncr-click={() => submitRename(item.id)}
                            >
                              Guardar nombre
                            </cr-button>
                            <cr-button variant="ghost" size="sm" oncr-click={cancelRename}>
                              Cancelar
                            </cr-button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className={styles.titleRow}>
                            <h3 className={styles.itemName}>{item.name}</h3>
                            {isActive ? (
                              <cr-badge variant="mint" size="sm" dot>
                                Activa
                              </cr-badge>
                            ) : null}
                          </div>
                          <span className={styles.timestamp}>
                            {formatSavedTimestampEsVe(item.updatedAt)}
                          </span>
                        </>
                      )}
                    </div>

                    <div className={styles.metaBadges}>
                      <cr-badge variant="default" size="sm">
                        Ejercicio {item.summary.fiscalYear}
                      </cr-badge>
                      <cr-badge variant="default" size="sm">
                        {regimeLabel}
                      </cr-badge>
                    </div>

                    <div className={styles.metricsGrid}>
                      <div className={styles.metricCell}>
                        <span className={styles.metricLabel}>Ingresos totales</span>
                        <span className={styles.metricValue}>
                          {formatBs(item.summary.totalIncomeBs)}
                        </span>
                        {item.summary.totalIncomeUsd !== null ? (
                          <span className={styles.metricSubValue}>
                            {formatUsd(item.summary.totalIncomeUsd)}
                          </span>
                        ) : null}
                      </div>

                      <div className={styles.metricCell}>
                        <span className={styles.metricLabel}>{outcome.label}</span>
                        <span className={`${styles.metricValue} ${outcome.toneClass}`}>
                          {outcome.value}
                        </span>
                        {outcome.subValue ? (
                          <span className={styles.metricSubValue}>{outcome.subValue}</span>
                        ) : null}
                      </div>
                    </div>

                    {isConfirmingDelete ? (
                      <fieldset
                        className={styles.deleteConfirmBar}
                        aria-label={`Confirmar eliminación de ${item.name}`}
                      >
                        <cr-text as="p" size="xs" tone="secondary">
                          ¿Eliminar esta simulación del historial?
                        </cr-text>
                        <div className={styles.inlineActions}>
                          <cr-button
                            variant="ghost"
                            size="sm"
                            oncr-click={() => setConfirmDeleteId(null)}
                          >
                            Cancelar
                          </cr-button>
                          <cr-button
                            variant="danger"
                            size="sm"
                            oncr-click={() => confirmDelete(item.id)}
                          >
                            Confirmar eliminación
                          </cr-button>
                        </div>
                      </fieldset>
                    ) : !isRenaming ? (
                      <div className={styles.cardActions}>
                        <cr-button variant="outline" size="sm" oncr-click={() => onLoad(item.id)}>
                          Cargar
                        </cr-button>
                        <cr-button variant="outline" size="sm" oncr-click={() => startRename(item)}>
                          Renombrar
                        </cr-button>
                        <cr-button
                          variant="outline"
                          size="sm"
                          oncr-click={() => onDuplicate(item.id)}
                        >
                          Duplicar
                        </cr-button>
                        <cr-button
                          variant="ghost"
                          size="sm"
                          oncr-click={() => startDeleteConfirm(item.id)}
                        >
                          Eliminar
                        </cr-button>
                      </div>
                    ) : null}
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div slot="footer" className={styles.footer}>
        <span className={styles.footerCount}>{countLabel}</span>
        <div className={styles.footerActions}>
          <cr-button variant="outline" size="sm" oncr-click={onRequestSave}>
            Guardar actual
          </cr-button>
          <cr-button variant="primary" size="sm" oncr-click={onClose}>
            Cerrar
          </cr-button>
        </div>
      </div>
    </cr-drawer>
  );
}
