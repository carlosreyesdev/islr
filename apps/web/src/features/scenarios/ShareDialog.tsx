import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Check, Copy, Share2 } from 'lucide-react';
import { useState } from 'react';
import { buildShareUrl } from '../../core/share';
import { useCalculatorStore } from '../../core/store';
import { AppButton } from '../../ui/button';
import { AppDialog } from '../../ui/dialog';

export function ShareDialog() {
  const draft = useCalculatorStore((state) => state.draft);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = open ? buildShareUrl(draft) : '';

  const handleCopy = async () => {
    if (!shareUrl || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setCopied(false);
        }
      }}
      trigger={
        <>
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Compartir</span>
        </>
      }
      triggerLabel="Compartir simulación"
      title="Compartir simulación"
      description="Los datos viajan codificados en el enlace; nada se envía a servidores."
    >
      <div className="flex flex-col gap-3">
        <Field className="flex flex-col gap-1">
          <FieldLabel className="text-xs font-medium text-ink">Enlace compartible</FieldLabel>
          <Input
            readOnly
            value={shareUrl}
            className="h-9 rounded-lg border border-border-strong bg-surface-muted px-3 font-mono text-xs text-ink outline-none"
          />
        </Field>
        <div className="flex justify-end">
          <AppButton variant="primary" size="sm" onClick={handleCopy}>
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
