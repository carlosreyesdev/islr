import '@carlosreyesdev/ui/badge';
import '@carlosreyesdev/ui/card';
import '@carlosreyesdev/ui/heading';
import '@carlosreyesdev/ui/text';
import styles from '../styles/layout.module.css';

export interface WorkspacePlaceholderProps {
  fiscalYear: number;
}

const CALCULATOR_MODULES = [
  {
    title: 'Parámetros fiscales configurables',
    description:
      'Unidad Tributaria (UT), desgravamen único, rebajas personales y tramos progresivos ajustables por ejercicio.',
  },
  {
    title: 'Ingresos en bolívares y dólares (BCV)',
    description:
      'Conversión referencial a tasa oficial del Banco Central de Venezuela por fecha de cobro o tasa manual.',
  },
  {
    title: 'Cálculo reactivo — Tarifa N° 1',
    description:
      'Determinación del enriquecimiento neto en UT, comparación de desgravamen único vs. detallado y saldo final.',
  },
  {
    title: '100% en tu navegador',
    description:
      'Sin cuentas ni servidores externos: tus cifras se procesan localmente en tu dispositivo.',
  },
] as const;

export function WorkspacePlaceholder({ fiscalYear }: WorkspacePlaceholderProps) {
  return (
    <main id="main-content" className={styles.main}>
      <div className={`${styles.container} ${styles.workspaceStack}`}>
        <cr-card variant="outlined" padding="lg">
          <div slot="header" className={styles.cardHeaderRow}>
            <cr-heading level={2} size="md">
              Declaración Definitiva Anual — Ejercicio {fiscalYear}
            </cr-heading>
            <cr-badge variant="outline" size="sm">
              Art. 50 · Ley de ISLR
            </cr-badge>
          </div>

          <div className={styles.cardBodyStack}>
            <cr-text as="p" size="base" tone="secondary" measure="wide">
              Simulador interactivo para estimar el Impuesto Sobre la Renta anual de personas
              naturales residentes en Venezuela bajo la Tarifa N° 1.
            </cr-text>

            <ul className={styles.scopeList}>
              {CALCULATOR_MODULES.map((item) => (
                <li key={item.title} className={styles.scopeItem}>
                  <span className={styles.scopeTitle}>{item.title}</span>
                  <cr-text as="p" size="sm" tone="secondary">
                    {item.description}
                  </cr-text>
                </li>
              ))}
            </ul>
          </div>
        </cr-card>
      </div>
    </main>
  );
}
