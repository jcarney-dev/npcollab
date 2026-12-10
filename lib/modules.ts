// The clinical modules that have a quiz, in the order the dashboard shows
// them. This is the one list to edit when a module is added: the dashboard
// badge grid and /api/cpd/complete both read it. `slug` matches
// module_completions.module_slug and the moduleId each quiz page passes;
// `name` is what the dashboard shows and what a new completion and its CPD
// entry are recorded under. Client-safe: no database imports.

export interface ClinicalModule {
  slug: string;
  name: string;
  emoji: string;
}

export const MODULES: readonly ClinicalModule[] = [
  { slug: 'aged-care',                   name: 'Aged Care',               emoji: '🏥' },
  { slug: 'cardiac',                     name: 'Cardiac',                 emoji: '❤️' },
  { slug: 'cardiovascular',              name: 'Cardiovascular',          emoji: '🩺' },
  { slug: 'drugs-alcohol',               name: 'Drugs & Alcohol',         emoji: '💊' },
  { slug: 'endocrine',                   name: 'Endocrine',               emoji: '🔬' },
  { slug: 'ent',                         name: 'ENT',                     emoji: '👂' },
  { slug: 'eyes',                        name: 'Ophthalmology',           emoji: '👁️' },
  { slug: 'general-medical',             name: 'General Medical',         emoji: '🩻' },
  { slug: 'gi-hepatobiliary',            name: 'GI & Hepatobiliary',      emoji: '🫁' },
  { slug: 'gu-nephrology',               name: 'GU & Nephrology',         emoji: '🫘' },
  { slug: 'integumentary',               name: 'Integumentary',           emoji: '🩹' },
  { slug: 'maxillofacial-dental',        name: 'Maxillofacial & Dental',  emoji: '🦷' },
  { slug: 'mens-health',                 name: "Men's Health",            emoji: '🧔' },
  { slug: 'mental-health',               name: 'Mental Health',           emoji: '🧠' },
  // MSK sub-modules (all live)
  { slug: 'musculoskeletal/shoulder',    name: 'MSK — Shoulder',          emoji: '🦴' },
  { slug: 'musculoskeletal/back',        name: 'MSK — Back',              emoji: '🦴' },
  { slug: 'musculoskeletal/neck',        name: 'MSK — Neck',              emoji: '🦴' },
  { slug: 'musculoskeletal/knee',        name: 'MSK — Knee',              emoji: '🦴' },
  { slug: 'musculoskeletal/hip-pelvis',  name: 'MSK — Hip & Pelvis',      emoji: '🦴' },
  { slug: 'musculoskeletal/elbow',       name: 'MSK — Elbow',             emoji: '🦴' },
  { slug: 'musculoskeletal/wrist',       name: 'MSK — Wrist',             emoji: '🦴' },
  { slug: 'musculoskeletal/foot-ankle',  name: 'MSK — Foot & Ankle',      emoji: '🦴' },
  { slug: 'musculoskeletal/chest',       name: 'MSK — Chest Wall',        emoji: '🦴' },
  // Remaining modules
  { slug: 'neurology',                   name: 'Neurology',               emoji: '🧬' },
  { slug: 'onco-haematology',            name: 'Oncology & Haem',         emoji: '🔴' },
  { slug: 'paediatrics',                 name: 'Paediatrics',             emoji: '👶' },
  { slug: 'palliative-care',             name: 'Palliative Care',         emoji: '🕊️' },
  { slug: 'respiratory',                 name: 'Respiratory',             emoji: '🫀' },
  { slug: 'surgical',                    name: 'Surgical',                emoji: '🔪' },
  { slug: 'toxicology',                  name: 'Toxicology',              emoji: '☠️' },
  { slug: 'womens-health',               name: "Women's Health",          emoji: '🌸' },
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
