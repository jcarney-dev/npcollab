// The clinical modules that have a quiz, in the order the dashboard shows
// them. This is the one list to edit when a module is added: the dashboard
// badge grid and /api/cpd/complete both read it. `slug` matches
// module_completions.module_slug and the moduleId each quiz page passes.
// `name` is what the dashboard shows. `recordName` is what a completion and
// its CPD entry are stored under: it must stay exactly what the quiz pages
// sent before the route stopped trusting them, so new rows match existing
// ones (scripts/check-module-record-names.mjs checks this against git).
// Client-safe: no database imports.

export interface ClinicalModule {
  slug: string;
  name: string;
  /** Name stored in module_completions.module_name and cpd_entries.title. */
  recordName: string;
  emoji: string;
}

export const MODULES: readonly ClinicalModule[] = [
  { slug: 'aged-care',                   name: 'Aged Care',               recordName: 'Aged Care',               emoji: '🏥' },
  { slug: 'cardiac',                     name: 'Cardiac',                 recordName: 'Cardiac',                 emoji: '❤️' },
  { slug: 'cardiovascular',              name: 'Cardiovascular',          recordName: 'Cardiovascular',          emoji: '🩺' },
  { slug: 'drugs-alcohol',               name: 'Drugs & Alcohol',         recordName: 'Drugs & Alcohol',         emoji: '💊' },
  { slug: 'endocrine',                   name: 'Endocrine',               recordName: 'Endocrine',               emoji: '🔬' },
  { slug: 'ent',                         name: 'ENT',                     recordName: 'ENT',                     emoji: '👂' },
  { slug: 'eyes',                        name: 'Ophthalmology',           recordName: 'Ophthalmology',           emoji: '👁️' },
  { slug: 'general-medical',             name: 'General Medical',         recordName: 'General Medical',         emoji: '🩻' },
  { slug: 'gi-hepatobiliary',            name: 'GI & Hepatobiliary',      recordName: 'GI & Hepatobiliary',      emoji: '🫁' },
  { slug: 'gu-nephrology',               name: 'GU & Nephrology',         recordName: 'GU & Nephrology',         emoji: '🫘' },
  { slug: 'integumentary',               name: 'Integumentary',           recordName: 'Integumentary',           emoji: '🩹' },
  { slug: 'maxillofacial-dental',        name: 'Maxillofacial & Dental',  recordName: 'Maxillofacial & Dental',  emoji: '🦷' },
  { slug: 'mens-health',                 name: "Men's Health",            recordName: "Men's Health",            emoji: '🧔' },
  { slug: 'mental-health',               name: 'Mental Health',           recordName: 'Mental Health',           emoji: '🧠' },
  // MSK sub-modules (all live)
  { slug: 'musculoskeletal/shoulder',    name: 'MSK — Shoulder',          recordName: 'MSK — Shoulder',          emoji: '🦴' },
  { slug: 'musculoskeletal/back',        name: 'MSK — Back',              recordName: 'MSK — Back',              emoji: '🦴' },
  { slug: 'musculoskeletal/neck',        name: 'MSK — Neck',              recordName: 'MSK — Neck',              emoji: '🦴' },
  { slug: 'musculoskeletal/knee',        name: 'MSK — Knee',              recordName: 'MSK — Knee',              emoji: '🦴' },
  { slug: 'musculoskeletal/hip-pelvis',  name: 'MSK — Hip & Pelvis',      recordName: 'MSK — Hip & Pelvis',      emoji: '🦴' },
  { slug: 'musculoskeletal/elbow',       name: 'MSK — Elbow',             recordName: 'MSK — Elbow',             emoji: '🦴' },
  { slug: 'musculoskeletal/wrist',       name: 'MSK — Wrist',             recordName: 'MSK — Wrist',             emoji: '🦴' },
  { slug: 'musculoskeletal/foot-ankle',  name: 'MSK — Foot & Ankle',      recordName: 'MSK — Foot & Ankle',      emoji: '🦴' },
  { slug: 'musculoskeletal/chest',       name: 'MSK — Chest Wall',        recordName: 'MSK — Chest',             emoji: '🦴' },
  // Remaining modules
  { slug: 'neurology',                   name: 'Neurology',               recordName: 'Neurology',               emoji: '🧬' },
  { slug: 'onco-haematology',            name: 'Oncology & Haem',         recordName: 'Oncology & Haematology',  emoji: '🔴' },
  { slug: 'paediatrics',                 name: 'Paediatrics',             recordName: 'Paediatrics',             emoji: '👶' },
  { slug: 'palliative-care',             name: 'Palliative Care',         recordName: 'Palliative Care',         emoji: '🕊️' },
  { slug: 'respiratory',                 name: 'Respiratory',             recordName: 'Respiratory',             emoji: '🫀' },
  { slug: 'surgical',                    name: 'Surgical',                recordName: 'Surgical',                emoji: '🔪' },
  { slug: 'toxicology',                  name: 'Toxicology',              recordName: 'Toxicology',              emoji: '☠️' },
  { slug: 'womens-health',               name: "Women's Health",          recordName: "Women's Health",          emoji: '🌸' },
];

const BY_SLUG: ReadonlyMap<string, ClinicalModule> = new Map(MODULES.map(m => [m.slug, m]));

/** The module with this slug, or undefined for anything else (including non-strings). */
export function moduleBySlug(slug: unknown): ClinicalModule | undefined {
  return typeof slug === 'string' ? BY_SLUG.get(slug) : undefined;
}

/** The module's page, for example /modules/cardiac. */
export function modulePath(slug: string): string {
  return `/modules/${slug}`;
}
