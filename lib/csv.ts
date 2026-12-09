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
