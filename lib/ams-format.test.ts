import { describe, expect, it } from 'vitest';
import { formatAmount, formatDate, formatDateTime, formatMoney } from './ams-format';

describe('AMS formatting', () => {
  it('shows money with a currency, thousands separators and two decimals', () => {
    expect(formatMoney('90000.00')).toBe('PKR 90,000.00');
    expect(formatMoney(78500)).toBe('PKR 78,500.00');
    expect(formatMoney(1234567.5)).toBe('PKR 1,234,567.50');
    expect(formatAmount('90000')).toBe('90,000.00');
  });

  it('shows a dash for missing or unusable values, never null or NaN', () => {
    for (const v of [null, undefined, '', 'abc']) {
      expect(formatMoney(v)).toBe('—');
      expect(formatAmount(v)).toBe('—');
    }
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not a date')).toBe('—');
    expect(formatDateTime(undefined)).toBe('—');
  });

  it('formats zero as money, not as missing', () => {
    expect(formatMoney(0)).toBe('PKR 0.00');
  });

  it('reads a date-only string as that calendar day whatever the time zone', () => {
    expect(formatDate('2026-12-04')).toBe('4 Dec 2026');
    expect(formatDate('2026-01-01')).toBe('1 Jan 2026');
    expect(formatDate('2026-12-31')).toBe('31 Dec 2026');
  });

  it('formats a full timestamp with the date and a lower-case am/pm time', () => {
    expect(formatDateTime('2026-12-04T16:05:00Z')).toMatch(/^4 Dec 2026, \d{1,2}:05 (am|pm)$/);
  });
});
