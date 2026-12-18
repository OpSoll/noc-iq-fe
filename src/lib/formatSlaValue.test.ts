import { describe, expect, it } from 'vitest';
import { formatSlaAmount, formatSlaMinutes } from './formatSlaValue';

describe('formatSlaValue', () => {
  it('formats currency/penalty amounts with consistent decimals and unit', () => {
    expect(formatSlaAmount(1250)).toBe('1,250.00 USDC');
    expect(formatSlaAmount(5.5)).toBe('5.50 USDC');
    expect(formatSlaAmount(0, { unit: '' })).toBe('0.00');
  });

  it('handles null, undefined, and non-finite inputs safely', () => {
    expect(formatSlaAmount(null)).toBe('0.00 USDC');
    expect(formatSlaAmount(undefined)).toBe('0.00 USDC');
    expect(formatSlaAmount(Number.NaN)).toBe('0.00 USDC');
  });

  it('formats threshold minutes with grouping', () => {
    expect(formatSlaMinutes(1440)).toBe('1,440');
    expect(formatSlaMinutes(null)).toBe('0');
  });
});
