/**
 * Defensive readers for the AI-generated JSON (causes.json, closure_judgements.json).
 * The Python validators already check these files, but they are plain files anyone can edit or
 * regenerate with an older script version. A single malformed entry must not blank a whole page,
 * so the UI reads them through these functions and shows "awaiting analysis" for anything unusable.
 */
const isText = (v) => typeof v === 'string' && v.trim() !== '';

export function cleanHypothesis(x) {
  if (!x || !isText(x.hypothesis)) return null;
  const confidence = Number(x.confidence);
  return {
    hypothesis: x.hypothesis,
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0,
    evidence_ids: Array.isArray(x.evidence_ids) ? x.evidence_ids.filter(isText) : [],
    what_would_disprove_it: isText(x.what_would_disprove_it) ? x.what_would_disprove_it : null,
    critique: isText(x.critique) ? x.critique : null,
  };
}

export function cleanPrevention(p) {
  if (!p || !isText(p.action)) return null;
  const deadline = Number(p.deadline_days);
  return {
    action: p.action,
    owner_role: isText(p.owner_role) ? p.owner_role : 'Not stated',
    deadline_days: Number.isFinite(deadline) ? deadline : null,
    success_metric: isText(p.success_metric) ? p.success_metric : 'Not stated',
    expected_effect: isText(p.expected_effect) ? p.expected_effect : 'Not stated',
  };
}

/** Map of cluster id -> { hypotheses, prevention, dropped_ids }. Entries with no usable hypothesis are left out. */
export function cleanCauses(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, entry] of Object.entries(raw)) {
    const hypotheses = Array.isArray(entry?.hypotheses) ? entry.hypotheses.map(cleanHypothesis).filter(Boolean) : [];
    if (!hypotheses.length) continue;
    out[id] = {
      hypotheses,
      prevention: cleanPrevention(entry.prevention),
      dropped_ids: Number.isFinite(entry.dropped_ids) ? entry.dropped_ids : 0,
    };
  }
  return out;
}

/** Map of closed-ticket id -> { addressed: boolean, reason: string }. */
export function cleanJudgements(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, j] of Object.entries(raw)) {
    if (typeof j?.addressed === 'boolean') out[id] = { addressed: j.addressed, reason: isText(j.reason) ? j.reason : 'no reason given' };
  }
  return out;
}
