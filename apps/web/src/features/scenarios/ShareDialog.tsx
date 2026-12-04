import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Check, Copy, Share2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { buildShareUrl } from '../../core/share';
import { useCalculatorStore } from '../../core/store';
import { AppButton } from '../../ui/button';
import { AppDialog } from '../../ui/dialog';
import { appToast } from '../../ui/toast';

export interface ShareDialogProps {
  triggerClassName?: string;
}

export function ShareDialog({ triggerClassName = '' }: ShareDialogProps) {
  const draft = useCalculatorStore((state) => state.draft);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  const shareUrl = open ? buildShareUrl(draft) : '';

  const fallbackSelectUrl = () => {
    urlInputRef.current?.focus();
    urlInputRef.current?.select();
    setCopied(false);
    setCopyError('No se pudo copiar automáticamente. Copia el enlace seleccionado.');
    appToast('No se pudo copiar automáticamente', {
      description: 'El enlace quedó seleccionado para copiarlo manualmente.',
    });
  };

  const handleCopy = async () => {
    if (!shareUrl) {
      return;
    }
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      fallbackSelectUrl();
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyError(null);
      setCopied(true);
      appToast('Enlace copiado', {
        description: 'Listo para compartir tu simulación.',
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      fallbackSelectUrl();
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setCopied(false);
          setCopyError(null);
        }
      }}
      trigger={
        <>
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Compartir</span>
        </>
      }
      triggerLabel="Compartir simulación"
      triggerClassName={triggerClassName}
      title="Compartir simulación"
      description="Los datos viajan codificados en el enlace; nada se envía a servidores."
    >
      <div className="flex flex-col gap-3">
        <Field className="flex flex-col gap-1">
          <FieldLabel className="text-xs font-medium text-ink">Enlace compartible</FieldLabel>
          <Input
            ref={urlInputRef}
            name="share-url"
            readOnly
            spellCheck={false}
            value={shareUrl}
            onFocus={(event) => event.currentTarget.select()}
            className="h-10 rounded-xl border border-border-strong bg-surface-subtle px-3 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
          />
        </Field>
        <div className="flex items-center justify-between gap-2">
          <span
            aria-live="polite"
            className={`text-xs ${copyError ? 'text-danger' : 'text-credit'}`}
          >
            {copyError ?? (copied ? 'Copiado al portapapeles.' : '')}
          </span>
          <AppButton variant="primary" size="sm" className="shrink-0" onClick={handleCopy}>
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copiar enlace
              </>
            )}
          </AppButton>
        </div>
      </div>
    </AppDialog>
  );
}
