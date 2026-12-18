export interface FormatSlaAmountOptions {
  unit?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

/**
 * Formats an SLA currency/penalty numeric value consistently.
 */
export function formatSlaAmount(
  value: number | null | undefined,
  options: FormatSlaAmountOptions = {}
): string {
  const {
    unit = 'USDC',
    minimumFractionDigits = 2,
    maximumFractionDigits = 2,
  } = options;

  if (value === null || value === undefined || !Number.isFinite(value)) {
    return unit ? `0.00 ${unit}` : '0.00';
  }

  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(value);

  return unit ? `${formatted} ${unit}` : formatted;
}

/**
 * Formats an SLA minute threshold consistently.
 */
export function formatSlaMinutes(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '0';
  }
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(value);
}
