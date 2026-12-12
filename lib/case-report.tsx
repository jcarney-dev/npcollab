/**
 * NPCollab reflective case log (all entries, or one standard), A4 portrait.
 * Built with @react-pdf/renderer, like lib/practice-report.tsx.
 * Server only: call from API routes.
 *
 * Entries can be long (up to 4,000 characters of text), so an entry may break
 * across pages; only its heading is kept together.
 */

import React from 'react';
import { Document, Page, View, Text, StyleSheet, renderToBuffer } from '@react-pdf/renderer';
import type { CaseListEntry } from './cases';
import { formatIsoDate } from './cpd-shared';
import { CASE_LOG_FOOTER, CASE_LOG_TITLE } from './cases-shared';
import { NP_STANDARDS_SOURCE, npStandardLabel } from './record-rules';

const NAVY   = '#0B1829';
const TEAL   = '#1B6F73';
const MUTED  = '#4A6080';
const BORDER = '#DDE3EC';


const styles = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 64, paddingHorizontal: 40, fontSize: 9.5, color: NAVY, fontFamily: 'Helvetica' },
  brand: { fontSize: 10, color: TEAL, fontFamily: 'Helvetica-Bold', letterSpacing: 1, marginBottom: 6 },
  title: { fontSize: 18, fontFamily: 'Helvetica-Bold', marginBottom: 10 },
  metaRow: { flexDirection: 'row', marginBottom: 3 },
  metaLabel: { width: 110, color: MUTED },
  metaValue: { flex: 1, fontFamily: 'Helvetica-Bold' },
  entry: { marginTop: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: BORDER },
  entryTitle: { fontSize: 11.5, fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  entryMeta: { color: MUTED, marginBottom: 2 },
  label: { fontFamily: 'Helvetica-Bold', color: TEAL, marginTop: 6, marginBottom: 1 },
  body: { lineHeight: 1.4 },
  empty: { marginTop: 16, color: MUTED },
  note: { marginTop: 8, color: MUTED, fontSize: 8.5 },
  footer: { position: 'absolute', bottom: 28, left: 40, right: 40, flexDirection: 'row', justifyContent: 'space-between', fontSize: 8, color: MUTED },
  footerText: { flex: 1, paddingRight: 12 },
});

export interface CaseReportProps {
  memberName: string;
  entries: CaseListEntry[];
  /** The standard the export is limited to, or null for all entries. */
  standard: string | null;
  generatedOn: string;
}

export async function renderCaseReport({ memberName, entries, standard, generatedOn }: CaseReportProps): Promise<Buffer> {
  const doc = (
    <Document title={CASE_LOG_TITLE} author="NPCollab">
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>NPCOLLAB</Text>
        <Text style={styles.title}>{CASE_LOG_TITLE}</Text>

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Member</Text>
          <Text style={styles.metaValue}>{memberName}</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Entries</Text>
          <Text style={styles.metaValue}>
            {entries.length}{standard ? `, mapped to ${npStandardLabel(standard)}` : ''}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Generated</Text>
          <Text style={styles.metaValue}>{generatedOn}</Text>
        </View>
        <Text style={styles.note}>
          Standards are the NMBA Nurse practitioner standards for practice: {NP_STANDARDS_SOURCE.sourceUrl}
        </Text>

        {entries.length === 0 ? (
          <Text style={styles.empty}>No case log entries recorded.</Text>
        ) : (
          entries.map(e => (
            <View key={e.id} style={styles.entry}>
              <View wrap={false}>
                <Text style={styles.entryTitle}>{e.title}</Text>
                <Text style={styles.entryMeta}>
                  {formatIsoDate(e.entryDate)}{e.setting ? ` · ${e.setting}` : ''}
                </Text>
                <Text style={styles.entryMeta}>{e.standards.map(npStandardLabel).join('; ')}</Text>
              </View>
              {e.summary ? (<><Text style={styles.label}>Summary</Text><Text style={styles.body}>{e.summary}</Text></>) : null}
              {e.reflection ? (<><Text style={styles.label}>Reflection</Text><Text style={styles.body}>{e.reflection}</Text></>) : null}
              {e.learning ? (<><Text style={styles.label}>Learning</Text><Text style={styles.body}>{e.learning}</Text></>) : null}
            </View>
          ))
        )}

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>{CASE_LOG_FOOTER}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );

  return renderToBuffer(doc);
}
