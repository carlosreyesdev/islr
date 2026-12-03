import {
  type DecodeSharePayloadResult,
  decodeShareToken,
  SHARE_HASH_KEY,
} from '../domain/share-codec';

export interface ReadShareLocationResult {
  hasShareParam: boolean;
  decoded: DecodeSharePayloadResult | null;
}

/**
 * Extracts the raw share token from a URL hash fragment (`#s=1.<payload>` or `#...&s=...`).
 * Returns `null` when the hash is absent or is a normal DOM anchor (e.g. `#main-content`).
 * Returns `""` when `#s=` is present with an empty payload so callers can surface a clear warning.
 */
export function extractShareTokenFromHash(hash: string): string | null {
  const trimmed = hash.trim();
  if (!trimmed || trimmed === '#') {
    return null;
  }

  const body = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (!body) {
    return null;
  }

  const segments = body.split('&');
  const prefix = `${SHARE_HASH_KEY}=`;

  for (const segment of segments) {
    if (segment.startsWith(prefix)) {
      const rawValue = segment.slice(prefix.length);
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }

  return null;
}

/**
 * Synchronously reads and decodes the current `#s=...` share payload from `window.location`.
 */
export function readShareStateFromLocation(
  locationLike?: Pick<Location, 'hash'>,
): ReadShareLocationResult {
  const loc = locationLike ?? (typeof window !== 'undefined' ? window.location : undefined);
  if (!loc) {
    return { hasShareParam: false, decoded: null };
  }

  const token = extractShareTokenFromHash(loc.hash);
  if (token === null) {
    return { hasShareParam: false, decoded: null };
  }

  return {
    hasShareParam: true,
    decoded: decodeShareToken(token),
  };
}

/**
 * Resolves the canonical base URL (`origin + pathname`) preserving GitHub Pages subpaths
 * (e.g. `/islr/`) while stripping query strings and hash fragments.
 */
export function getShareBaseUrl(locationLike?: Pick<Location, 'origin' | 'pathname'>): string {
  const loc = locationLike ?? (typeof window !== 'undefined' ? window.location : undefined);
  if (!loc) {
    return '';
  }

  const origin = loc.origin && loc.origin !== 'null' ? loc.origin : '';
  const pathname = loc.pathname || '/';
  return `${origin}${pathname}`;
}

/**
 * Removes the `#s=...` fragment via `history.replaceState` without reloading or adding history entries.
 */
export function clearShareHashFromUrl(win?: Window): void {
  const targetWindow = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!targetWindow?.history || typeof targetWindow.history.replaceState !== 'function') {
    return;
  }

  try {
    const { pathname, search } = targetWindow.location;
    targetWindow.history.replaceState(null, '', `${pathname}${search}`);
  } catch {
    // Ignore restricted history API environments (e.g. opaque origins / sandboxed iframes).
  }
}
