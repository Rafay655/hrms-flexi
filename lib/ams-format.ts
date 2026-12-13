/**
 * One place for how AMS shows money and dates, so every screen reads the same.
 *   formatMoney('90000')      -> "PKR 90,000.00"
 *   formatAmount('90000')     -> "90,000.00"     (when the column or label already says PKR)
 *   formatDate('2026-12-04')  -> "4 Dec 2026"
 *   formatDateTime(iso)       -> "4 Dec 2026, 9:05 pm"
 * Missing values show an em dash, never "null", "NaN" or an empty cell.
 */

const EMPTY = '—';

const amountFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

export function formatAmount(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return EMPTY;
  const n = Number(value);
  return Number.isFinite(n) ? amountFormat.format(n) : EMPTY;
}

export function formatMoney(value: string | number | null | undefined): string {
  const a = formatAmount(value);
  return a === EMPTY ? EMPTY : `PKR ${a}`;
}

/** A calendar date (`YYYY-MM-DD` or a full ISO string). Date-only strings are read as that day, never shifted by time zone. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return EMPTY;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value;
  const d = new Date(day);
  return Number.isNaN(d.getTime()) ? EMPTY : dateFormat.format(d);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return EMPTY;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? EMPTY : dateTimeFormat.format(d).replace(/\b(am|pm)\b/i, (m) => m.toLowerCase());
}
