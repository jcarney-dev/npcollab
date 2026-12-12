// Unit tests for csvHours (lib/csv.ts): the plain number format used for
// hours in the CSV exports. No database. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvHours, toCsv } from '../lib/csv';
import { PRACTICE_HOURS_DECIMALS } from '../lib/practice-shared';

test('csvHours pads to the given decimal places', () => {
  assert.equal(csvHours('450', 1), '450.0');
  assert.equal(csvHours('450.0', 1), '450.0');
  assert.equal(csvHours(7.5, 2), '7.50');
});

test('csvHours writes a zero total like any other total', () => {
  // A category with no entries comes back from the query as '0'
  assert.equal(csvHours('0', PRACTICE_HOURS_DECIMALS), '0.0');
});

test('csvHours never adds a thousands separator', () => {
  assert.equal(csvHours('1234.5', 1), '1234.5');
  assert.equal(csvHours(12345.6, 1), '12345.6');
});

test('csvHours sums without float noise', () => {
  assert.equal(csvHours(0.1 + 0.2, 1), '0.3');
});

test('csvHours turns a non-number into zero', () => {
  assert.equal(csvHours('', 1), '0.0');
  assert.equal(csvHours('abc', 1), '0.0');
});

test('practice totals and rows share one format in the CSV', () => {
  const csv = toCsv([
    ['Hours'],
    [csvHours('450.0', PRACTICE_HOURS_DECIMALS)],
    [csvHours('0', PRACTICE_HOURS_DECIMALS)],
    [csvHours((450 + 0).toFixed(1), PRACTICE_HOURS_DECIMALS)],
  ]);
  assert.equal(csv, '﻿"Hours"\r\n"450.0"\r\n"0.0"\r\n"450.0"\r\n');
});
