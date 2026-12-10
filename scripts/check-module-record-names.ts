// Checks lib/modules.ts against what the quiz pages actually sent.
//
// Until stage 4a, /api/cpd/complete stored the module_name each quiz page
// sent. It now stores recordName from lib/modules.ts instead, so every
// recordName must equal what the quiz page sent before that change, or new
// rows won't match existing production rows. This reads those pages from git
// at the commit before the change and compares them.
//
// It also checks the quiz pages in the working tree: every moduleId must be
// in lib/modules.ts, and every module there must have a quiz page.
//
// Run: npx tsx scripts/check-module-record-names.ts [git-ref]
// git-ref defaults to d4e3c6d, the last dev commit before the change.
// Exits 1 on any mismatch.

import { execFileSync } from 'node:child_process';
import { MODULES } from '../lib/modules';

const REF = process.argv[2] ?? 'd4e3c6d';
const PAIR = /moduleId="([^"]*)" moduleName="([^"]*)"/g;

function pairsFromGrep(args: string[]): Map<string, Set<string>> {
  let out = '';
  try {
    out = execFileSync('git', ['grep', '-h', '-o', '-E', 'moduleId="[^"]*" moduleName="[^"]*"', ...args], {
      encoding: 'utf8',
    });
  } catch {
    out = ''; // git grep exits 1 when nothing matches
  }
  const pairs = new Map<string, Set<string>>();
  for (const m of out.matchAll(PAIR)) {
    if (!pairs.has(m[1])) pairs.set(m[1], new Set());
    pairs.get(m[1])!.add(m[2]);
  }
  return pairs;
}

const problems: string[] = [];
const bySlug = new Map(MODULES.map(m => [m.slug, m]));

// 1. recordName equals what the quiz page sent at REF
const before = pairsFromGrep([REF, '--', 'app']);
if (before.size === 0) problems.push(`No quiz pages found at ${REF}.`);
for (const [slug, names] of before) {
  const mod = bySlug.get(slug);
  if (!mod) {
    problems.push(`${slug}: sent by a quiz page at ${REF} but missing from lib/modules.ts`);
  } else if (names.size !== 1) {
    problems.push(`${slug}: quiz pages at ${REF} sent more than one name (${[...names].join(' | ')})`);
  } else {
    const sent = [...names][0];
    if (mod.recordName !== sent) {
      problems.push(`${slug}: recordName "${mod.recordName}" but the quiz page sent "${sent}"`);
    }
  }
}
for (const mod of MODULES) {
  if (!before.has(mod.slug)) problems.push(`${mod.slug}: in lib/modules.ts but no quiz page at ${REF}`);
}

// 2. The quiz pages now: every moduleId is a known module, and vice versa
const now = pairsFromGrep(['--', 'app']);
for (const slug of now.keys()) {
  if (!bySlug.has(slug)) problems.push(`${slug}: quiz page in the working tree but missing from lib/modules.ts`);
}
for (const mod of MODULES) {
  if (!now.has(mod.slug)) problems.push(`${mod.slug}: in lib/modules.ts but no quiz page in the working tree`);
}

if (problems.length > 0) {
  console.error(`Module name check failed (${problems.length}):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
const differing = MODULES.filter(m => m.recordName !== m.name).map(m => `${m.slug} ("${m.recordName}")`);
console.log(`OK: all ${MODULES.length} recordNames match the quiz pages at ${REF}.`);
console.log(`recordName differs from the dashboard name for: ${differing.join(', ') || 'none'}.`);
