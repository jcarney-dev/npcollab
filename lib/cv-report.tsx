/**
 * NPCollab CV export, A4 portrait. Built with @react-pdf/renderer, like the
 * other Record exports. Server only: call from API routes.
 *
 * Everything in it is self-reported. It must not claim that registration,
 * endorsement or any hours are verified, and it is not an employer-signed
 * Statement of Service.
 */

import React from 'react';
import { Document, Page, View, Text, StyleSheet, renderToBuffer } from '@react-pdf/renderer';
import type { CvData } from './cv';
import { CV_FOOTER, CV_TITLE, type CvSelection } from './cv-shared';
import { activityTypeLabel, formatHours, formatIsoDate } from './cpd-shared';
import { formatPracticeHours, practiceCategoryLabel } from './practice-shared';
import { NP_STATUSES } from './np-status';
import {
  NP_STANDARDS_SOURCE,
  npStandardLabel,
  registrationYearLabel,
  registrationYearLongLabel,
} from './record-rules';

const NAVY   = '#0B1829';
const TEAL   = '#1B6F73';
const MUTED  = '#4A6080';
const BORDER = '#DDE3EC';
const TINT   = '#F4F8F8';

const styles = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 64, paddingHorizontal: 40, fontSize: 9.5, color: NAVY, fontFamily: 'Helvetica' },
  brand: { fontSize: 10, color: TEAL, fontFamily: 'Helvetica-Bold', letterSpacing: 1, marginBottom: 6 },
  title: { fontSize: 18, fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  name: { fontSize: 13, fontFamily: 'Helvetica-Bold', marginBottom: 4 },
  sub: { color: MUTED, marginBottom: 6 },
  section: { marginTop: 16 },
  sectionTitle: { fontSize: 12, fontFamily: 'Helvetica-Bold', color: TEAL, paddingBottom: 3, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: TEAL },
  subTitle: { fontFamily: 'Helvetica-Bold', marginTop: 8, marginBottom: 3 },
  metaRow: { flexDirection: 'row', marginBottom: 3 },
  metaLabel: { width: 140, color: MUTED },
  metaValue: { flex: 1, fontFamily: 'Helvetica-Bold' },
  note: { color: MUTED, fontSize: 8.5, marginTop: 4 },
  headRow: { flexDirection: 'row', backgroundColor: TEAL, color: '#FFFFFF', fontFamily: 'Helvetica-Bold' },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: BORDER },
  rowAlt: { backgroundColor: TINT },
  cell: { paddingVertical: 4, paddingHorizontal: 5 },
  cDate: { width: 70 },
  cPeriod: { width: 120 },
  cFlex: { flex: 1 },
  cMid: { width: 110 },
  cHours: { width: 50, textAlign: 'right' },
  caseBlock: { marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: BORDER },
  caseTitle: { fontFamily: 'Helvetica-Bold' },
  caseMeta: { color: MUTED },
  label: { fontFamily: 'Helvetica-Bold', color: TEAL, marginTop: 4 },
  body: { lineHeight: 1.4 },
  empty: { color: MUTED },
  footer: { position: 'absolute', bottom: 28, left: 40, right: 40, flexDirection: 'row', justifyContent: 'space-between', fontSize: 8, color: MUTED },
  footerText: { flex: 1, paddingRight: 12 },
});

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

export interface CvReportProps {
  memberName: string;
  selection: CvSelection;
  data: CvData;
  generatedOn: string;
}

export async function renderCvReport({ memberName, selection, data, generatedOn }: CvReportProps): Promise<Buffer> {
  const { profile, practice, cpd, cases } = data;
  const statusLabel = profile?.npStatus ? NP_STATUSES.find(s => s.value === profile.npStatus)?.label : null;

  const doc = (
    <Document title={`${CV_TITLE}: ${memberName}`} author="NPCollab">
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>NPCOLLAB</Text>
        <Text style={styles.title}>{CV_TITLE}</Text>
        <Text style={styles.name}>{profile?.name ?? memberName}</Text>
        <Text style={styles.sub}>Generated from the member’s NPCollab Record on {generatedOn}. All details are self-reported.</Text>

        {selection.profile && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Profile</Text>
            <Meta label="Name" value={profile?.name ?? memberName} />
            <Meta label="Registration status" value={statusLabel ? `${statusLabel} (self-declared)` : 'Not provided'} />
            <Meta label="Specialty" value={profile?.specialtyArea ?? 'Not provided'} />
            <Meta label="Employer" value={profile?.employer ?? 'Not provided'} />
            <Text style={styles.note}>
              Registration status is declared by the member and has not been checked. Check registration
              and any endorsement on the Ahpra register of practitioners.
            </Text>
          </View>
        )}

        {selection.practice && practice && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Practice history</Text>
            <Meta label={practiceCategoryLabel('general')} value={`${formatPracticeHours(practice.totals.general)} hours`} />
            <Meta label={practiceCategoryLabel('advanced')} value={`${formatPracticeHours(practice.totals.advanced)} hours`} />
            <Meta label="All categories" value={`${formatPracticeHours(practice.totals.all)} hours`} />
            {practice.entries.length === 0 ? (
              <Text style={styles.empty}>No practice entries recorded.</Text>
            ) : (
              <View style={{ marginTop: 6 }}>
                <View style={styles.headRow} wrap={false}>
                  <Text style={[styles.cell, styles.cPeriod]}>Period</Text>
                  <Text style={[styles.cell, styles.cFlex]}>Workplace</Text>
                  <Text style={[styles.cell, styles.cMid]}>Role</Text>
                  <Text style={[styles.cell, styles.cHours]}>Hours</Text>
                </View>
                {practice.entries.map((e, i) => (
                  <View key={e.id} style={i % 2 === 1 ? [styles.row, styles.rowAlt] : styles.row} wrap={false}>
                    <Text style={[styles.cell, styles.cPeriod]}>{formatIsoDate(e.periodStart)} to {formatIsoDate(e.periodEnd)}</Text>
                    <Text style={[styles.cell, styles.cFlex]}>{e.workplace}</Text>
                    <Text style={[styles.cell, styles.cMid]}>{e.role}{e.category === 'advanced' ? ' (advanced)' : ''}</Text>
                    <Text style={[styles.cell, styles.cHours]}>{formatPracticeHours(e.hours)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {selection.cpd && cpd && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Continuing professional development</Text>
            {cpd.map(y => (
              <View key={y.year}>
                <Text style={styles.subTitle}>
                  {registrationYearLabel(y.year)} ({registrationYearLongLabel(y.year)}): {formatHours(y.total)} {Number(y.total) === 1 ? 'hour' : 'hours'}
                  {Number(y.npSpecific) > 0 ? `, of which ${formatHours(y.npSpecific)} flagged NP-specific` : ''}
                </Text>
                {y.entries.length === 0 ? (
                  <Text style={styles.empty}>No CPD recorded in this registration year.</Text>
                ) : (
                  <View>
                    <View style={styles.headRow} wrap={false}>
                      <Text style={[styles.cell, styles.cDate]}>Date</Text>
                      <Text style={[styles.cell, styles.cFlex]}>Activity</Text>
                      <Text style={[styles.cell, styles.cMid]}>Type</Text>
                      <Text style={[styles.cell, styles.cHours]}>Hours</Text>
                    </View>
                    {y.entries.map((e, i) => (
                      <View key={e.id} style={i % 2 === 1 ? [styles.row, styles.rowAlt] : styles.row} wrap={false}>
                        <Text style={[styles.cell, styles.cDate]}>{formatIsoDate(e.activityDate)}</Text>
                        <Text style={[styles.cell, styles.cFlex]}>{e.title}{e.provider ? ` (${e.provider})` : ''}</Text>
                        <Text style={[styles.cell, styles.cMid]}>{activityTypeLabel(e.activityType)}</Text>
                        <Text style={[styles.cell, styles.cHours]}>{formatHours(e.hours)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ))}
          </View>
        )}

        {selection.cases && cases && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Reflective case log</Text>
            <Text style={styles.note}>
              Reflections on the member’s own learning, mapped to the NMBA Nurse practitioner standards for
              practice ({NP_STANDARDS_SOURCE.sourceUrl}). Contains no patient information.
            </Text>
            {cases.length === 0 ? (
              <Text style={[styles.empty, { marginTop: 6 }]}>No case log entries recorded.</Text>
            ) : (
              cases.map(e => (
                <View key={e.id} style={styles.caseBlock} wrap={selection.caseText}>
                  <Text style={styles.caseTitle}>{e.title}</Text>
                  {/* Setting is part of the entry text: only with full text ticked. */}
                  <Text style={styles.caseMeta}>{formatIsoDate(e.entryDate)}{selection.caseText && e.setting ? ` · ${e.setting}` : ''}</Text>
                  <Text style={styles.caseMeta}>{e.standards.map(npStandardLabel).join('; ')}</Text>
                  {selection.caseText && e.summary ? (<><Text style={styles.label}>Summary</Text><Text style={styles.body}>{e.summary}</Text></>) : null}
                  {selection.caseText && e.reflection ? (<><Text style={styles.label}>Reflection</Text><Text style={styles.body}>{e.reflection}</Text></>) : null}
                  {selection.caseText && e.learning ? (<><Text style={styles.label}>Learning</Text><Text style={styles.body}>{e.learning}</Text></>) : null}
                </View>
              ))
            )}
          </View>
        )}

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>{CV_FOOTER}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );

  return renderToBuffer(doc);
}
