import { describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard } from './clipboard';

describe('src/services/clipboard.ts', () => {
  it('succeeds when navigator.clipboard.writeText resolves', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const result = await copyTextToClipboard(
      'Resumen ISLR',
      { clipboard: { writeText } as unknown as Clipboard },
      true,
    );

    expect(result).toEqual({ ok: true });
    expect(writeText).toHaveBeenCalledWith('Resumen ISLR');
  });

  it('returns unavailable when not in a secure context or Clipboard API is missing', async () => {
    const writeText = vi.fn();
    const insecure = await copyTextToClipboard(
      'Resumen ISLR',
      { clipboard: { writeText } as unknown as Clipboard },
      false,
    );
    expect(insecure).toEqual({ ok: false, reason: 'unavailable' });
    expect(writeText).not.toHaveBeenCalled();

    const missingApi = await copyTextToClipboard('Resumen ISLR', {}, true);
    expect(missingApi).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('classifies NotAllowedError / SecurityError as denied and other rejections as failed', async () => {
    const deniedResult = await copyTextToClipboard(
      'Resumen ISLR',
      {
        clipboard: {
          writeText: vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')),
        } as unknown as Clipboard,
      },
      true,
    );
    expect(deniedResult).toEqual({ ok: false, reason: 'denied' });

    const securityResult = await copyTextToClipboard(
      'Resumen ISLR',
      {
        clipboard: {
          writeText: vi.fn().mockRejectedValue(new DOMException('Blocked', 'SecurityError')),
        } as unknown as Clipboard,
      },
      true,
    );
    expect(securityResult).toEqual({ ok: false, reason: 'denied' });

    const genericFailure = await copyTextToClipboard(
      'Resumen ISLR',
      {
        clipboard: {
          writeText: vi.fn().mockRejectedValue(new Error('Clipboard busy')),
        } as unknown as Clipboard,
      },
      true,
    );
    expect(genericFailure).toEqual({ ok: false, reason: 'failed' });
  });
});
