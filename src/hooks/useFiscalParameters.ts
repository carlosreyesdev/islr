import { useCallback, useMemo, useState } from 'react';
import {
  cloneFiscalParameters,
  createDefaultFiscalParameters,
  type EditableBracketField,
  type FiscalParameters,
  type FiscalParametersDraft,
  type FiscalParametersValidationErrors,
  type FiscalScalarField,
  hasValidationErrors,
  isFiscalParametersCustomized,
  isValidFiscalParameters,
  toFiscalParametersDraft,
  updateDraftBracketField,
  updateDraftScalar,
  validateFiscalParametersDraft,
} from '../domain/fiscal-parameters';

interface FiscalParametersState {
  parameters: FiscalParameters;
  draft: FiscalParametersDraft;
  errors: FiscalParametersValidationErrors;
}

const EMPTY_ERRORS: FiscalParametersValidationErrors = {
  fields: {},
  brackets: {},
};

function createInitialState(initialParameters?: FiscalParameters): FiscalParametersState {
  const safeParameters =
    initialParameters && isValidFiscalParameters(initialParameters)
      ? cloneFiscalParameters(initialParameters)
      : createDefaultFiscalParameters();

  return {
    parameters: safeParameters,
    draft: toFiscalParametersDraft(safeParameters),
    errors: EMPTY_ERRORS,
  };
}

export interface UseFiscalParametersResult {
  parameters: FiscalParameters;
  draft: FiscalParametersDraft;
  errors: FiscalParametersValidationErrors;
  hasErrors: boolean;
  isCustomized: boolean;
  setScalarField: (field: FiscalScalarField, rawValue: string) => void;
  setBracketField: (index: number, field: EditableBracketField, rawValue: string) => void;
  restoreDefaults: () => void;
  loadParameters: (next: FiscalParameters) => void;
}

export function useFiscalParameters(
  initialParameters?: FiscalParameters,
): UseFiscalParametersResult {
  const [state, setState] = useState<FiscalParametersState>(() =>
    createInitialState(initialParameters),
  );

  const setScalarField = useCallback((field: FiscalScalarField, rawValue: string) => {
    setState((prev) => {
      const nextDraft = updateDraftScalar(prev.draft, field, rawValue);
      const validation = validateFiscalParametersDraft(nextDraft, prev.parameters);
      return {
        parameters: validation.effectiveParameters,
        draft: nextDraft,
        errors: validation.errors,
      };
    });
  }, []);

  const setBracketField = useCallback(
    (index: number, field: EditableBracketField, rawValue: string) => {
      setState((prev) => {
        const nextDraft = updateDraftBracketField(prev.draft, index, field, rawValue);
        const validation = validateFiscalParametersDraft(nextDraft, prev.parameters);
        return {
          parameters: validation.effectiveParameters,
          draft: nextDraft,
          errors: validation.errors,
        };
      });
    },
    [],
  );

  const restoreDefaults = useCallback(() => {
    setState(createInitialState());
  }, []);

  const loadParameters = useCallback((next: FiscalParameters) => {
    if (!isValidFiscalParameters(next)) {
      return;
    }
    const cloned = cloneFiscalParameters(next);
    setState({
      parameters: cloned,
      draft: toFiscalParametersDraft(cloned),
      errors: EMPTY_ERRORS,
    });
  }, []);

  const hasErrors = useMemo(() => hasValidationErrors(state.errors), [state.errors]);
  const isCustomized = useMemo(
    () => isFiscalParametersCustomized(state.parameters),
    [state.parameters],
  );

  return {
    parameters: state.parameters,
    draft: state.draft,
    errors: state.errors,
    hasErrors,
    isCustomized,
    setScalarField,
    setBracketField,
    restoreDefaults,
    loadParameters,
  };
}
