import { OFFICIAL_FISCAL_PARAMETERS } from '@carlosreyesdev/islr-engine';
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEY, useCalculatorStore } from './store';

describe('useCalculatorStore', () => {
  beforeEach(() => {
    localStorage.clear();
    useCalculatorStore.getState().resetDraft();
    useCalculatorStore.setState({ scenarios: [], theme: 'system' });
  });

  it('updates income entries and keeps at least one entry when deleting', () => {
    const store = useCalculatorStore.getState();
    store.setIncomeMode('entries');
    expect(useCalculatorStore.getState().draft.incomeEntries).toHaveLength(1);

    const firstId = useCalculatorStore.getState().draft.incomeEntries[0]?.id ?? '';
    store.addIncomeEntry();
    expect(useCalculatorStore.getState().draft.incomeEntries).toHaveLength(2);

    store.removeIncomeEntry(firstId);
    expect(useCalculatorStore.getState().draft.incomeEntries).toHaveLength(1);

    const remainingId = useCalculatorStore.getState().draft.incomeEntries[0]?.id ?? '';
    store.removeIncomeEntry(remainingId);
    expect(useCalculatorStore.getState().draft.incomeEntries).toHaveLength(1);
  });

  it('updates deduction categories, catastrophic flag, and validates custom fiscal parameters', () => {
    const store = useCalculatorStore.getState();
    store.setCatastrophicHealth(true);
    expect(useCalculatorStore.getState().draft.deductions.catastrophicHealth).toBe(true);

    store.updateDeduction('health', { amount: '15000' });
    expect(useCalculatorStore.getState().draft.deductions.health.amount).toBe('15000');

    store.updateLaborIncome('regular', { amount: '9000000' });
    expect(useCalculatorStore.getState().draft.laborIncome.regular.amount).toBe('9000000');

    store.setFiscalParameters({
      ...OFFICIAL_FISCAL_PARAMETERS,
      utValueBs: 50,
    });
    expect(useCalculatorStore.getState().draft.fiscalParameters?.utValueBs).toBe(50);

    store.resetFiscalParameters();
    expect(useCalculatorStore.getState().draft.fiscalParameters).toBeNull();
  });

  it('saves, loads, and deletes scenarios and persists to localStorage', () => {
    const store = useCalculatorStore.getState();
    store.updateLumpSumIncome({ amount: '3500' });
    const saved = store.saveScenario('Escenario base');

    store.updateLumpSumIncome({ amount: '9000' });
    expect(useCalculatorStore.getState().draft.lumpSumIncome.amount).toBe('9000');

    store.loadScenario(saved.id);
    expect(useCalculatorStore.getState().draft.lumpSumIncome.amount).toBe('3500');

    expect(localStorage.getItem(STORAGE_KEY)).toContain('Escenario base');

    store.deleteScenario(saved.id);
    expect(useCalculatorStore.getState().scenarios).toHaveLength(0);
  });
});
