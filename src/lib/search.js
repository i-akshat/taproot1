function normalize(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase();
}

export function normalizeSearchQuery(value) {
  return normalize(value).trim();
}

function searchFields(complaint) {
  return [
    complaint.id,
    complaint.citizen_id,
    complaint.text,
    complaint.category,
    'Ward ' + complaint.ward,
    complaint.dept_filed,
    complaint.status,
    complaint.channel,
    complaint.filed_at,
    complaint.closed_at,
    complaint.closure_remark,
  ].map(normalize);
}

function score(complaint, query, terms) {
  const fields = searchFields(complaint);
  if (!terms.every((term) => fields.some((field) => field.includes(term)))) return -1;

  const id = normalize(complaint.id);
  let result = id === query ? 10000 : id.startsWith(query) ? 5000 : id.includes(query) ? 3000 : 0;
  for (const term of terms) {
    const index = fields.findIndex((field) => field.includes(term));
    result += Math.max(1, 100 - index * 5);
  }
  return result;
}

/** Rank complaints by query relevance, then filing date and ID for stable ties. */
export function searchComplaints(complaints, value) {
  const query = normalizeSearchQuery(value);
  if (!query) return [];
  const terms = query.split(/\s+/).filter(Boolean);
  return [...complaints]
    .map((complaint) => ({ complaint, score: score(complaint, query, terms) }))
    .filter((match) => match.score >= 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        String(b.complaint.filed_at).localeCompare(String(a.complaint.filed_at)) ||
        String(a.complaint.id).localeCompare(String(b.complaint.id)),
    );
}
