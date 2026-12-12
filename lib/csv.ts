// CSV building with protection against spreadsheet formula injection.

/**
 * A cell starting with = + - or @ (or a tab or carriage return, which some
 * spreadsheets also treat as a formula start) gets a leading single quote, so
 * it is shown as text rather than run as a formula.
 */
export function neutraliseFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** One CSV cell: formula-neutralised, always quoted, inner quotes doubled. */
export function csvCell(value: string | number | null | undefined): string {
  const text = neutraliseFormula(value === null || value === undefined ? '' : String(value));
  return `"${text.replace(/"/g, '""')}"`;
}

/** Rows to CSV text with CRLF line endings and a UTF-8 BOM, so Excel reads accents correctly. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/**
 * Hours for a CSV cell: a plain number with a fixed number of decimal places
 * and no thousands separator, as the CPD export writes them ("7.50"), so
 * spreadsheets read every cell, totals included, as the same kind of number.
 * 450 -> "450.0", "0" -> "0.0", 1234.5 -> "1234.5" (with decimals = 1).
 */
export function csvHours(value: string | number, decimals: number): string {
  const n = typeof value === 'number' ? value : Number(value);
  return (Number.isFinite(n) ? n : 0).toFixed(decimals);
}
