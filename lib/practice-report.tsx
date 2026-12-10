/**
 * NPCollab practice history summary (all entries), A4 portrait.
 * Built with @react-pdf/renderer, like lib/cpd-report.tsx.
 * Server only: call from API routes.
 *
 * This is a self-reported summary. It is not, and must not be titled as, an
 * employer-signed Statement of Service.
 */

import React from 'react';
import { Document, Page, View, Text, StyleSheet, renderToBuffer } from '@react-pdf/renderer';
import type { PracticeListEntry } from './practice';
import { formatIsoDate } from './cpd-shared';
import { formatPracticeHours, practiceCategoryLabel } from './practice-shared';

const NAVY   = '#0B1829';
const TEAL   = '#1B6F73';
const MUTED  = '#4A6080';
const BORDER = '#DDE3EC';
const TINT   = '#F4F8F8';

const styles = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 64, paddingHorizontal: 40, fontSize: 9, color: NAVY, fontFamily: 'Helvetica' },
  brand: { fontSize: 10, color: TEAL, fontFamily: 'Helvetica-Bold', letterSpacing: 1, marginBottom: 6 },
  title: { fontSize: 18, fontFamily: 'Helvetica-Bold', marginBottom: 10 },
  metaRow: { flexDirection: 'row', marginBottom: 3 },
  metaLabel: { width: 150, color: MUTED },
  metaValue: { flex: 1, fontFamily: 'Helvetica-Bold' },
  table: { marginTop: 16, borderTopWidth: 1, borderTopColor: BORDER },
  headRow: { flexDirection: 'row', backgroundColor: TEAL, color: '#FFFFFF', fontFamily: 'Helvetica-Bold' },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: BORDER },
  rowAlt: { backgroundColor: TINT },
  cell: { paddingVertical: 5, paddingHorizontal: 5 },
  cPeriod: { width: 120 },
  cWorkplace: { flex: 1 },
  cRole: { width: 100 },
  cCategory: { width: 70 },
  cHours: { width: 50, textAlign: 'right' },
  totalRow: { flexDirection: 'row', fontFamily: 'Helvetica-Bold' },
  totalRowFirst: { borderTopWidth: 2, borderTopColor: TEAL },
  empty: { marginTop: 16, color: MUTED },
  footer: { position: 'absolute', bottom: 28, left: 40, right: 40, flexDirection: 'row', justifyContent: 'space-between', fontSize: 8, color: MUTED },
  footerText: { flex: 1, paddingRight: 12 },
});

export interface PracticeReportProps {
  memberName: string;
  entries: PracticeListEntry[];
  totals: { general: string; advanced: string; all: string };
  generatedOn: string;
}

export async function renderPracticeReport(props: PracticeReportProps): Promise<Buffer> {
  const { memberName, entries, totals, generatedOn } = props;

  const doc = (
    <Document title="Practice history summary" author="NPCollab">
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>NPCOLLAB</Text>
        <Text style={styles.title}>Practice history summary</Text>

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Member</Text>
          <Text style={styles.metaValue}>{memberName}</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>{practiceCategoryLabel('general')}</Text>
          <Text style={styles.metaValue}>{formatPracticeHours(totals.general)} hours</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>{practiceCategoryLabel('advanced')}</Text>
          <Text style={styles.metaValue}>{formatPracticeHours(totals.advanced)} hours</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>All categories</Text>
          <Text style={styles.metaValue}>{formatPracticeHours(totals.all)} hours</Text>
        </View>

        {entries.length === 0 ? (
          <Text style={styles.empty}>No practice entries recorded.</Text>
        ) : (
          <View style={styles.table}>
            <View style={styles.headRow} fixed>
              <Text style={[styles.cell, styles.cPeriod]}>Period</Text>
              <Text style={[styles.cell, styles.cWorkplace]}>Workplace</Text>
              <Text style={[styles.cell, styles.cRole]}>Role</Text>
              <Text style={[styles.cell, styles.cCategory]}>Category</Text>
              <Text style={[styles.cell, styles.cHours]}>Hours</Text>
            </View>
            {entries.map((e, i) => (
              <View key={e.id} style={i % 2 === 1 ? [styles.row, styles.rowAlt] : styles.row} wrap={false}>
                <Text style={[styles.cell, styles.cPeriod]}>
                  {formatIsoDate(e.periodStart)} to {formatIsoDate(e.periodEnd)}
                </Text>
                <Text style={[styles.cell, styles.cWorkplace]}>{e.workplace}</Text>
                <Text style={[styles.cell, styles.cRole]}>{e.role}</Text>
                <Text style={[styles.cell, styles.cCategory]}>{e.category === 'advanced' ? 'Advanced' : 'General'}</Text>
                <Text style={[styles.cell, styles.cHours]}>{formatPracticeHours(e.hours)}</Text>
              </View>
            ))}
            <View style={[styles.totalRow, styles.totalRowFirst]} wrap={false}>
              <Text style={[styles.cell, styles.cWorkplace]}>Total, {practiceCategoryLabel('general').toLowerCase()}</Text>
              <Text style={[styles.cell, styles.cHours]}>{formatPracticeHours(totals.general)}</Text>
            </View>
            <View style={styles.totalRow} wrap={false}>
              <Text style={[styles.cell, styles.cWorkplace]}>Total, {practiceCategoryLabel('advanced').toLowerCase()}</Text>
              <Text style={[styles.cell, styles.cHours]}>{formatPracticeHours(totals.advanced)}</Text>
            </View>
            <View style={styles.totalRow} wrap={false}>
              <Text style={[styles.cell, styles.cWorkplace]}>
                Total, all categories ({entries.length} {entries.length === 1 ? 'entry' : 'entries'})
              </Text>
              <Text style={[styles.cell, styles.cHours]}>{formatPracticeHours(totals.all)}</Text>
            </View>
          </View>
        )}

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            Self-reported record generated by NPCollab on {generatedOn}. Not an employer-signed Statement of Service.
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );

  return renderToBuffer(doc);
}
