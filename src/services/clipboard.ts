export type ClipboardWriteFailureReason = 'unavailable' | 'denied' | 'failed';

export type ClipboardWriteResult =
  | { ok: true }
  | { ok: false; reason: ClipboardWriteFailureReason };

function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const name = 'name' in error ? String((error as { name?: unknown }).name) : '';
  return name === 'NotAllowedError' || name === 'SecurityError';
}

/**
 * Guarded Clipboard API writer that classifies unavailable, permission-denied,
 * and unexpected runtime errors so UI can degrade cleanly to a manual copy dialog.
 */
export async function copyTextToClipboard(
  text: string,
  nav?: Partial<Pick<Navigator, 'clipboard'>>,
  isSecureContextOverride?: boolean,
): Promise<ClipboardWriteResult> {
  const isSecureContext =
    isSecureContextOverride ?? (typeof window !== 'undefined' ? window.isSecureContext : true);

  if (!isSecureContext) {
    return { ok: false, reason: 'unavailable' };
  }

  const targetNavigator = nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const clipboard = targetNavigator?.clipboard;
  if (!clipboard || typeof clipboard.writeText !== 'function') {
    return { ok: false, reason: 'unavailable' };
  }

  try {
    await clipboard.writeText(text);
    return { ok: true };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return { ok: false, reason: 'denied' };
    }
    return { ok: false, reason: 'failed' };
  }
}
