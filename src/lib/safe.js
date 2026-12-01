/**
 * Defensive readers for generated JSON. The pipeline validates these files, but they can also
 * be edited by hand or produced by an older script. Keep one malformed entry from breaking a page.
 */
const MAX_TEXT = 1200;
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const cleanText = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  return value.trim().slice(0, MAX_TEXT);
};
const hasInventedPercent = (value) => /\d\s*(%|percent|per\s*cent)/i.test(value);

export function cleanHypothesis(value) {
  if (!isRecord(value)) return null;
  const hypothesis = cleanText(value.hypothesis);
  const disproof = cleanText(value.what_would_disprove_it);
  if (typeof value.confidence !== 'number' || !Number.isFinite(value.confidence)) return null;
  if (!hypothesis || !Array.isArray(value.evidence_ids)) return null;

  const evidence_ids = [...new Set(value.evidence_ids.map(cleanText).filter(Boolean))];
  if (!evidence_ids.length) return null;
  return {
    hypothesis,
    confidence: Math.max(0, Math.min(1, value.confidence)),
    evidence_ids,
    what_would_disprove_it: disproof,
    critique: cleanText(value.critique),
  };
}

export function cleanPrevention(value) {
  if (!isRecord(value)) return null;
  const action = cleanText(value.action);
  const owner_role = cleanText(value.owner_role);
  const success_metric = cleanText(value.success_metric);
  const expected_effect = cleanText(value.expected_effect);
  const deadline = value.deadline_days;
  if (!action || !owner_role || !success_metric || !expected_effect) return null;
  if (
    !Number.isInteger(deadline) ||
    deadline < 1 ||
    deadline > 365 ||
    hasInventedPercent(expected_effect)
  )
    return null;

  return { action, owner_role, deadline_days: deadline, success_metric, expected_effect };
}

/** Map cluster id -> usable hypotheses and prevention. Malformed entries are omitted. */
export function cleanCauses(raw) {
  const out = {};
  if (!isRecord(raw)) return out;
  for (const [id, entry] of Object.entries(raw)) {
    if (!isRecord(entry)) continue;
    const hypotheses = Array.isArray(entry.hypotheses)
      ? entry.hypotheses.map(cleanHypothesis).filter(Boolean)
      : [];
    if (!hypotheses.length) continue;
    out[id] = {
      hypotheses,
      prevention: cleanPrevention(entry.prevention),
      dropped_ids:
        Number.isInteger(entry.dropped_ids) && entry.dropped_ids >= 0 ? entry.dropped_ids : 0,
    };
  }
  return out;
}

/** Map closed-ticket id -> { addressed: boolean, reason: string }. */
export function cleanJudgements(raw) {
  const out = {};
  if (!isRecord(raw)) return out;
  for (const [id, judgement] of Object.entries(raw)) {
    if (!isRecord(judgement) || typeof judgement.addressed !== 'boolean') continue;
    out[id] = {
      addressed: judgement.addressed,
      reason: cleanText(judgement.reason) ?? 'no reason given',
    };
  }
  return out;
}
