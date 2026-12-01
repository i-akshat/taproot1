import { pct } from './format.js';

/** Turn measured cluster signals into reviewable hypotheses, never causal claims. */
export function operationalDiagnosis(cluster, transferCases) {
  const closed = cluster.complaints - cluster.open;
  const closureRate = closed ? cluster.false_closures / closed : 0;
  const pairIds = [...new Set(cluster.pairs.flatMap((pair) => [pair.closed, pair.refiled]))].slice(
    0,
    6,
  );
  const scopedTransfers = transferCases
    .filter(
      (item) =>
        item.category === cluster.category && (cluster.ward == null || item.ward === cluster.ward),
    )
    .sort((a, b) => b.transfers - a.transfers || a.id.localeCompare(b.id));
  const diagnoses = [];

  if (cluster.false_closures > 0) {
    const remark = cluster.signals.top_remark;
    diagnoses.push({
      key: 'closure',
      priority: cluster.false_closures,
      title: 'The recorded close may be ahead of verified resolution',
      observation: `${cluster.false_closures} closed tickets in this cluster were followed by a same-issue re-filing within 30 days: ${pct(closureRate)} of its ${closed} closed tickets.`,
      evidence: [
        cluster.signals.median_days_to_refile == null
          ? null
          : `The median time to re-file was ${cluster.signals.median_days_to_refile} days.`,
        remark
          ? `The most common closure remark was “${remark.remark}” (${pct(remark.share)} of closed tickets).`
          : null,
      ].filter(Boolean),
      verify:
        'Review the cited closure records for a field outcome or citizen confirmation. If restoration was verified and the same failure returned later, this lead weakens.',
      ids: pairIds,
    });
  }

  if (cluster.bounced > 0) {
    diagnoses.push({
      key: 'ownership',
      priority: cluster.bounced,
      title: 'Repeated handoffs may be obscuring ownership',
      observation: `${cluster.bounced} tickets in this cluster moved through at least three departments. The cluster averaged ${cluster.avg_transfers} transfers per ticket, with a maximum of ${cluster.max_transfers}.`,
      evidence: [
        'The cited transfer cases are from the same category and ward scope as this cluster.',
      ],
      verify:
        'Trace each receiving desk, acceptance time, and next action. If the handoffs were timely specialist referrals with a clear owner, investigate service capacity or closure practice instead.',
      ids: scopedTransfers.slice(0, 4).map((item) => item.id),
    });
  }

  return diagnoses.sort((a, b) => b.priority - a.priority);
}

/** A small, measurable pilot proposal based only on the cluster's observed signals. */
export function preventionPilot(cluster) {
  const handoffLed = cluster.bounced > cluster.false_closures;
  const scope =
    cluster.ward == null
      ? `${cluster.category}, all wards`
      : `${cluster.category}, Ward ${cluster.ward}`;
  const localOwner =
    cluster.ward == null ? 'district grievance officer' : `Ward ${cluster.ward} grievance officer`;
  const rateBaseline = `${cluster.repeats}/${cluster.complaints} complaints (${pct(cluster.repeat_rate)})`;

  return {
    title: handoffLed ? 'Single-owner routing pilot' : 'Verified-resolution closure pilot',
    action: handoffLed
      ? `For ${scope}, assign one named nodal owner for a 14-day pilot. A receiving department must accept a handoff with a next action and due date, or return it with a reason; the named owner follows the ticket until a verified resolution.`
      : `For ${scope}, run a 14-day pilot that requires a recorded service outcome or citizen confirmation before closure. If resolution cannot be verified, keep the ticket open with a named owner and next-review date.`,
    owner: handoffLed
      ? `${cluster.dept} nodal officer with the district grievance officer`
      : `${cluster.dept} service supervisor with the ${localOwner}`,
    deadline: 14,
    baseline: rateBaseline,
    success: `After each complaint has a full 30-day observation window, compare same-citizen, same-issue, same-scope re-filings with a pre-pilot cohort given the same 30 days. Report numerator and denominator; also track overdue tickets and ${handoffLed ? 'handoffs per ticket' : 'closures without a verified outcome'}.`,
    baselineNote:
      'The dashboard rate is an observed snapshot. Recent tickets may not yet have a full 30-day follow-up; recompute a fully matured baseline before scoring the pilot.',
    guardrail:
      'Do not reward lower ticket counts or faster closures by themselves. Keep unresolved work visible and report the cohort size alongside every rate.',
    expected: handoffLed
      ? 'A named owner should make stalled handoffs visible and keep follow-up responsibility clear.'
      : 'Recording the service outcome should make premature closure easier to catch and unresolved work easier to follow.',
  };
}
