import '@carlosreyesdev/ui/button';
import '@carlosreyesdev/ui/dialog';
import '@carlosreyesdev/ui/input';
import '@carlosreyesdev/ui/text';
import { type FormEvent, type KeyboardEvent, useEffect, useState } from 'react';
import { formatBs, formatUsd } from '../domain/numeric';
import {
  formatDefaultSimulationName,
  MAX_SIMULATION_NAME_LENGTH,
  type SavedSimulationSummary,
} from '../domain/simulation';
import styles from './SaveSimulationDialog.module.css';

export interface SaveSimulationDialogProps {
  open: boolean;
  summary: SavedSimulationSummary;
  initialName?: string | null;
  onClose: () => void;
  onSave: (name: string) => void;
}

function readInputEventValue(event: CustomEvent<{ value: string }>): string {
  if (typeof event.detail?.value === 'string') {
    return event.detail.value;
  }
  const target = event.currentTarget as (HTMLElement & { value?: string }) | null;
  return typeof target?.value === 'string' ? target.value : '';
}

function formatOutcomePreview(summary: SavedSimulationSummary): {
  label: string;
  value: string;
  toneClass: string;
} {
  if (summary.outcome === 'tax-payable') {
    return {
      label: 'Impuesto a pagar',
      value: formatBs(summary.taxPayableBs),
      toneClass: styles.outcomePayable ?? '',
    };
  }
  if (summary.outcome === 'tax-credit') {
    return {
      label: 'Saldo a favor',
      value: formatBs(summary.taxCreditBs),
      toneClass: styles.outcomeCredit ?? '',
    };
  }
  return {
    label: 'Resultado final',
    value: formatBs(0),
    toneClass: styles.outcomeZero ?? '',
  };
}

export function SaveSimulationDialog({
  open,
  summary,
  initialName,
  onClose,
  onSave,
}: SaveSimulationDialogProps) {
  const resolveDefaultName = () => {
    const trimmed = initialName?.trim() ?? '';
    return trimmed.length > 0
      ? trimmed.slice(0, MAX_SIMULATION_NAME_LENGTH)
      : formatDefaultSimulationName(summary.fiscalYear);
  };

  const [nameDraft, setNameDraft] = useState(resolveDefaultName);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      const trimmed = initialName?.trim() ?? '';
      setNameDraft(
        trimmed.length > 0
          ? trimmed.slice(0, MAX_SIMULATION_NAME_LENGTH)
          : formatDefaultSimulationName(summary.fiscalYear),
      );
      setError('');
    }
  }, [open, summary.fiscalYear, initialName]);

  const validateAndSubmit = () => {
    const trimmed = nameDraft.trim();
    if (trimmed.length === 0) {
      setError('Ingresa un nombre para identificar esta simulación.');
      return;
    }
    if (trimmed.length > MAX_SIMULATION_NAME_LENGTH) {
      setError(`El nombre no puede superar los ${MAX_SIMULATION_NAME_LENGTH} caracteres.`);
      return;
    }
    setError('');
    onSave(trimmed);
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    validateAndSubmit();
  };

  const handleInput = (event: CustomEvent<{ value: string }>) => {
    const nextValue = readInputEventValue(event);
    setNameDraft(nextValue);
    if (
      error &&
      nextValue.trim().length > 0 &&
      nextValue.trim().length <= MAX_SIMULATION_NAME_LENGTH
    ) {
      setError('');
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      validateAndSubmit();
    }
  };

  const outcomePreview = formatOutcomePreview(summary);
  const regimeLabel =
    summary.activeRegime === 'itemized' ? 'Desgravamen detallado' : 'Desgravamen único';

  return (
    <cr-dialog
      open={open}
      heading="Guardar simulación"
      closeLabel="Cerrar diálogo"
      oncr-close={onClose}
      data-testid="save-simulation-dialog"
    >
      <form className={styles.form} onSubmit={handleFormSubmit} noValidate>
        <cr-text as="p" size="sm" tone="secondary">
          Guarda una instantánea completa de tus ingresos, desgravámenes, rebajas, retenciones,
          tasas BCV y parámetros fiscales en el historial local del navegador.
        </cr-text>

        <cr-input
          name="simulationName"
          label="Nombre de la simulación"
          type="text"
          value={nameDraft}
          hint={`Puedes editar el nombre sugerido (máx. ${MAX_SIMULATION_NAME_LENGTH} caracteres).`}
          error={error}
          clearable
          clearLabel="Limpiar nombre"
          oncr-input={handleInput}
          oncr-clear={() => setNameDraft('')}
          onKeyDown={handleKeyDown}
        />

        <section className={styles.previewBox} aria-label="Resumen de la simulación a guardar">
          <div className={styles.previewRow}>
            <span className={styles.previewLabel}>Ejercicio fiscal</span>
            <span className={styles.previewValue}>{summary.fiscalYear}</span>
          </div>
          <div className={styles.previewRow}>
            <span className={styles.previewLabel}>Régimen activo</span>
            <span className={styles.previewValue}>{regimeLabel}</span>
          </div>
          <div className={styles.previewRow}>
            <span className={styles.previewLabel}>Ingresos totales</span>
            <span className={styles.previewValue}>
              {formatBs(summary.totalIncomeBs)}
              {summary.totalIncomeUsd !== null ? ` · ${formatUsd(summary.totalIncomeUsd)}` : ''}
            </span>
          </div>
          <div className={styles.previewRow}>
            <span className={styles.previewLabel}>{outcomePreview.label}</span>
            <span className={`${styles.previewValue} ${outcomePreview.toneClass}`}>
              {outcomePreview.value}
            </span>
          </div>
        </section>
      </form>

      <div slot="footer" className={styles.footerActions}>
        <cr-button variant="ghost" size="sm" oncr-click={onClose}>
          Cancelar
        </cr-button>
        <cr-button variant="primary" size="sm" oncr-click={validateAndSubmit}>
          Guardar
        </cr-button>
      </div>
    </cr-dialog>
  );
}
