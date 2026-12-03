import { useEffect, useRef, useState } from 'react';
import type { IslrCalculationResult } from '../domain/islr';
import type { DeductionComparisonResult } from '../domain/itemized-deductions';

type TaxOutcome = IslrCalculationResult['outcome'];

export interface UseCalculationAnnouncementsOptions {
  comparison: DeductionComparisonResult;
  isOnline: boolean;
  outcomeDebounceMs?: number;
}

const DEFAULT_OUTCOME_DEBOUNCE_MS = 700;

function formatOutcomeAnnouncement(outcome: TaxOutcome): string {
  switch (outcome) {
    case 'tax-payable':
      return 'Resultado actualizado: Impuesto a pagar.';
    case 'tax-credit':
      return 'Resultado actualizado: Saldo a favor.';
    case 'zero':
      return 'Resultado actualizado: Sin impuesto a pagar.';
  }
}

export function useCalculationAnnouncements({
  comparison,
  isOnline,
  outcomeDebounceMs = DEFAULT_OUTCOME_DEBOUNCE_MS,
}: UseCalculationAnnouncementsOptions): string {
  const [announcement, setAnnouncement] = useState('');

  const recommendedRegime: 'single' | 'itemized' | null = comparison.isTie
    ? null
    : comparison.optimalRegime;
  const isFilingMandatory = comparison.activeResult.filingObligation.isMandatory;
  const outcome = comparison.activeResult.outcome;

  const isMountedRef = useRef(false);
  const prevRecommendedRef = useRef<'single' | 'itemized' | null>(recommendedRegime);
  const prevFilingMandatoryRef = useRef<boolean>(isFilingMandatory);
  const prevOnlineRef = useRef<boolean>(isOnline);
  const announcedOutcomeRef = useRef<TaxOutcome>(outcome);

  useEffect(() => {
    if (!isMountedRef.current) {
      isMountedRef.current = true;
      prevRecommendedRef.current = recommendedRegime;
      prevFilingMandatoryRef.current = isFilingMandatory;
      prevOnlineRef.current = isOnline;
      announcedOutcomeRef.current = outcome;
      return;
    }

    const messages: string[] = [];

    if (prevOnlineRef.current !== isOnline) {
      prevOnlineRef.current = isOnline;
      messages.push(
        isOnline
          ? 'Conexión restablecida.'
          : 'Sin conexión a internet. La calculadora sigue funcionando con tasas guardadas o manuales.',
      );
    }

    if (prevRecommendedRef.current !== recommendedRegime) {
      prevRecommendedRef.current = recommendedRegime;
      if (recommendedRegime === 'itemized') {
        messages.push('Régimen recomendado actualizado: Desgravamen detallado.');
      } else if (recommendedRegime === 'single') {
        messages.push('Régimen recomendado actualizado: Desgravamen único.');
      }
    }

    if (prevFilingMandatoryRef.current !== isFilingMandatory) {
      prevFilingMandatoryRef.current = isFilingMandatory;
      messages.push(
        isFilingMandatory
          ? 'Estado de declaración actualizado: Obligado a declarar ISLR.'
          : 'Estado de declaración actualizado: Por debajo del umbral obligatorio de declaración.',
      );
    }

    if (messages.length > 0) {
      setAnnouncement(messages.join(' '));
    }
  }, [recommendedRegime, isFilingMandatory, isOnline, outcome]);

  useEffect(() => {
    if (!isMountedRef.current) {
      return;
    }
    if (outcome === announcedOutcomeRef.current) {
      return;
    }

    const timer = setTimeout(() => {
      if (outcome !== announcedOutcomeRef.current) {
        announcedOutcomeRef.current = outcome;
        setAnnouncement(formatOutcomeAnnouncement(outcome));
      }
    }, outcomeDebounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [outcome, outcomeDebounceMs]);

  return announcement;
}
