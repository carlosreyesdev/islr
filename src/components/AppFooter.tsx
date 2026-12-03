import '@carlosreyesdev/ui/divider';
import '@carlosreyesdev/ui/text';
import styles from '../styles/layout.module.css';

export function AppFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`${styles.container} ${styles.footerStack}`}>
        <cr-divider />
        <cr-text as="p" size="xs" tone="muted" measure="wide">
          Cálculo estrictamente referencial para la Declaración Definitiva Anual de ISLR de Personas
          Naturales Residentes en Venezuela (Tarifa N° 1). No constituye asesoría fiscal ni
          sustituye la declaración oficial en el portal del SENIAT.
        </cr-text>
        <div className={styles.footerMeta}>
          <cr-text as="p" size="xs" tone="muted" mono>
            100% local en tu navegador · sin envío a servidores
          </cr-text>
          <cr-text as="p" size="xs" tone="muted">
            Ley de ISLR (Venezuela) · Tarifa N° 1
          </cr-text>
        </div>
      </div>
    </footer>
  );
}
