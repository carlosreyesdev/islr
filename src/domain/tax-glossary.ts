export type TaxTermId =
  | 'ut'
  | 'sustraendo'
  | 'desgravamen'
  | 'carga-familiar'
  | 'tasa-efectiva'
  | 'tasa-marginal';

export interface TaxGlossaryEntry {
  readonly id: TaxTermId;
  readonly term: string;
  readonly shortLabel: string;
  readonly triggerAriaLabel: string;
  readonly summary: string;
  readonly legalReference: string;
}

export const TAX_TERM_IDS: readonly TaxTermId[] = Object.freeze([
  'ut',
  'sustraendo',
  'desgravamen',
  'carga-familiar',
  'tasa-efectiva',
  'tasa-marginal',
]);

export const TAX_GLOSSARY: Readonly<Record<TaxTermId, TaxGlossaryEntry>> = Object.freeze({
  ut: Object.freeze({
    id: 'ut',
    term: 'Unidad Tributaria (UT)',
    shortLabel: 'UT',
    triggerAriaLabel: '¿Qué es Unidad Tributaria (UT)?',
    summary:
      'Medida de valor en bolívares publicada por el SENIAT en Gaceta Oficial para expresar los tramos de la Tarifa N° 1, desgravámenes, rebajas y umbrales obligatorios de declaración.',
    legalReference: 'COT · Art. 77 Ley de ISLR',
  }),
  sustraendo: Object.freeze({
    id: 'sustraendo',
    term: 'Sustraendo (Tarifa N° 1)',
    shortLabel: 'Sustraendo',
    triggerAriaLabel: '¿Qué es el sustraendo?',
    summary:
      'Monto fijo en UT que se resta luego de multiplicar el enriquecimiento neto gravable por la tasa del tramo. Garantiza que cada alícuota más alta solo grave la porción que excede los tramos anteriores.',
    legalReference: 'Art. 50 · Ley de ISLR',
  }),
  desgravamen: Object.freeze({
    id: 'desgravamen',
    term: 'Desgravamen Único vs. Detallado',
    shortLabel: 'Desgravamen',
    triggerAriaLabel: '¿Qué es el desgravamen único y detallado?',
    summary:
      'Deducción que se resta del enriquecimiento neto anual antes de aplicar la tarifa. El Único (774 UT por defecto) no exige facturas; el Detallado permite deducir educación, seguros HCM, gastos médicos y vivienda principal con comprobantes fiscales en Venezuela.',
    legalReference: 'Arts. 59 y 60 · Ley de ISLR',
  }),
  'carga-familiar': Object.freeze({
    id: 'carga-familiar',
    term: 'Carga Familiar',
    shortLabel: 'Carga familiar',
    triggerAriaLabel: '¿Qué es la carga familiar?',
    summary:
      'Rebaja de 10 UT por cada dependiente elegible (cónyuge no separado de bienes, ascendientes o descendientes directos). Se resta directamente del impuesto según tarifa y su excedente no genera saldo a favor.',
    legalReference: 'Art. 61 · Ley de ISLR',
  }),
  'tasa-efectiva': Object.freeze({
    id: 'tasa-efectiva',
    term: 'Tasa Efectiva',
    shortLabel: 'Tasa efectiva',
    triggerAriaLabel: '¿Qué es la tasa efectiva?',
    summary:
      'Porcentaje real de tu enriquecimiento neto anual que termina destinado al impuesto del ejercicio (Impuesto del ejercicio ÷ Enriquecimiento neto anual × 100). Suele ser menor que la tasa marginal por efecto del desgravamen, el sustraendo y las rebajas.',
    legalReference: 'Indicador de carga fiscal real',
  }),
  'tasa-marginal': Object.freeze({
    id: 'tasa-marginal',
    term: 'Tasa Marginal',
    shortLabel: 'Tasa marginal',
    triggerAriaLabel: '¿Qué es la tasa marginal?',
    summary:
      'Porcentaje del tramo de la Tarifa N° 1 que grava la fracción más alta de tu enriquecimiento neto gravable. No se aplica sobre todo tu ingreso gracias al carácter progresivo del sustraendo.',
    legalReference: 'Art. 50 · Ley de ISLR',
  }),
});

export function getTaxGlossaryEntry(id: TaxTermId): TaxGlossaryEntry {
  return TAX_GLOSSARY[id];
}
