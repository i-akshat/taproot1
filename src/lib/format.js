export const pct = (ratio, digits = 1) => `${(ratio * 100).toFixed(digits)}%`;

export const rate = (part, whole) => (whole ? part / whole : 0);

export const days = (value) => (value == null ? 'n/a' : `${value.toFixed(1)} d`);

export const wardLabel = (ward) => (ward == null ? 'All wards' : `Ward ${ward}`);

export const dateOnly = (iso) => (iso ? iso.slice(0, 10) : 'n/a');

/** Language tag for a complaint's text: Devanagari is lang="hi", Roman-script Hindi is hi-Latn. */
export function langTag(text, language) {
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return language === 'english' ? 'en' : 'hi-Latn';
}
