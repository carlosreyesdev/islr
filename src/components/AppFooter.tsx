import '@carlosreyesdev/ui/alert';
import '@carlosreyesdev/ui/divider';
import '@carlosreyesdev/ui/text';
import styles from '../styles/layout.module.css';

export function AppFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`${styles.container} ${styles.footerStack}`}>
        <cr-divider />
        <cr-alert variant="info" live="off" heading="Aviso informativo y de referencia">
          Esta herramienta ofrece un cálculo estrictamente referencial para la Declaración
          Definitiva Anual de ISLR de Personas Naturales Residentes en Venezuela (Tarifa N° 1). No
          constituye asesoría fiscal ni contable profesional, ni sustituye la declaración oficial a
          través del portal del SENIAT.
        </cr-alert>
        <div className={styles.footerMeta}>
          <cr-text as="p" size="xs" tone="muted" mono>
            Cálculo local en el navegador · Sin almacenamiento en servidores
          </cr-text>
          <cr-text as="p" size="xs" tone="muted">
            Ley de Impuesto Sobre la Renta (Venezuela) · Tarifa N° 1
          </cr-text>
        </div>
      </div>
    </footer>
  );
}
