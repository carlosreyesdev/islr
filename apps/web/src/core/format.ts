const bsFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const usdFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const utFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const rateFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const percentFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat('es-VE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export interface ParsedDraftNumber {
  value: number;
  isEmpty: boolean;
  isInvalid: boolean;
}

export interface ParsedOptionalRate {
  value: number | null;
  isInvalid: boolean;
}

// Accepts both es-VE (1.250,50) and dot-decimal (1250.50) user input without breaking mid-typing.
export function parseDraftNumber(raw: string): ParsedDraftNumber {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (cleaned.length === 0) {
    return { value: 0, isEmpty: true, isInvalid: false };
  }

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized = cleaned;

  if (lastComma !== -1 && lastDot !== -1) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (lastComma !== -1) {
    const commaCount = (cleaned.match(/,/g) ?? []).length;
    normalized = commaCount > 1 ? cleaned.replace(/,/g, '') : cleaned.replace(',', '.');
  } else if (lastDot !== -1) {
    const parts = cleaned.split('.');
    if (parts.length > 2 && parts.slice(1).every((part) => part.length === 3)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return { value: Number.NaN, isEmpty: false, isInvalid: true };
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return { value: Number.NaN, isEmpty: false, isInvalid: true };
  }

  return { value: parsed, isEmpty: false, isInvalid: false };
}

export function parseOptionalPositiveRate(raw: string): ParsedOptionalRate {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { value: null, isInvalid: false };
  }

  const parsed = parseDraftNumber(trimmed);
  if (parsed.isInvalid || parsed.value <= 0) {
    return { value: Number.NaN, isInvalid: true };
  }

  return { value: parsed.value, isInvalid: false };
}

export function formatBs(amount: number): string {
  return `Bs.\u00A0${bsFormatter.format(Number.isFinite(amount) ? amount : 0)}`;
}

export function formatUsd(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) {
    return '—';
  }
  return `$\u00A0${usdFormatter.format(amount)}`;
}

export function formatUt(amount: number): string {
  return `${utFormatter.format(Number.isFinite(amount) ? amount : 0)}\u00A0UT`;
}

export function formatRate(rateBs: number | null): string {
  if (rateBs === null || !Number.isFinite(rateBs)) {
    return '—';
  }
  return `Bs. ${rateFormatter.format(rateBs)} / USD`;
}

export function formatPercent(ratePercent: number): string {
  return `${percentFormatter.format(Number.isFinite(ratePercent) ? ratePercent : 0)}%`;
}

export function formatIsoDate(isoDate: string | null): string {
  if (!isoDate) {
    return '—';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return isoDate;
  }
  const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(utc.getTime()) ? isoDate : dateFormatter.format(utc);
}
