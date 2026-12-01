import { operationalDiagnosis, preventionPilot } from './diagnostics.js';
import { pct } from './format.js';

const text = (value) =>
  String(value ?? '')
    .replaceAll('|', '\\|')
    .replaceAll('\r', ' ')
    .replaceAll('\n', ' ')
    .trim();

function clusterSection(cluster, index, analysis) {
  const leads = operationalDiagnosis(cluster, analysis.ping_pong_cases);
  const pilot = preventionPilot(cluster);
  const comparison = cluster.repeat_rate >= analysis.summary.repeat_rate ? 'at or above' : 'below';
  const lines = [
    `### ${String(index + 1).padStart(2, '0')} · ${text(cluster.label)} (${cluster.id})`,
    '',
    `- Department filed: ${text(cluster.dept)}`,
    `- Volume: ${cluster.complaints} complaints; ${cluster.open} remain open`,
    `- Repeat filings: ${cluster.repeats} (${pct(cluster.repeat_rate)}), ${comparison} the district rate of ${pct(analysis.summary.repeat_rate)}`,
    `- Closed tickets followed by re-filing: ${cluster.false_closures}`,
    `- Tickets with three or more transfers: ${cluster.bounced}`,
    '',
    '#### Evidence to review',
  ];

  if (leads.length) {
    for (const lead of leads) {
      lines.push(`- **Lead:** ${text(lead.title)}. ${text(lead.observation)}`);
      for (const signal of lead.evidence) lines.push(`  - Signal: ${text(signal)}`);
      lines.push(`  - Verify or disprove: ${text(lead.verify)}`);
      lines.push(`  - Case IDs: ${lead.ids.map(text).join(', ') || 'None available'}`);
    }
  } else {
    lines.push(
      '- No repeat-closure or high-transfer diagnostic lead is available for this cluster in the current snapshot.',
    );
  }

  lines.push(
    '',
    '#### Proposed prevention pilot',
    `- Action: ${text(pilot.action)}`,
    `- Accountable owner: ${text(pilot.owner)}`,
    `- Setup deadline: ${pilot.deadline} days`,
    `- Observed baseline: ${text(pilot.baseline)}`,
    `- Success measure: ${text(pilot.success)}`,
    `- Guardrail: ${text(pilot.guardrail)}`,
    `- Baseline maturity: ${text(pilot.baselineNote)}`,
    '',
  );
  return lines;
}

/** Build a shareable officer briefing from computed evidence and deterministic pilot plans. */
export function buildDistrictBrief(analysis) {
  const priorities = [...analysis.clusters]
    .sort(
      (a, b) =>
        b.repeat_rate - a.repeat_rate || b.complaints - a.complaints || a.id.localeCompare(b.id),
    )
    .slice(0, 3);
  const { summary, meta } = analysis;
  const lines = [
    '# Taproot · District repeat-complaint briefing',
    '',
    `**Analysis window:** ${meta.window.start} to ${meta.window.end}  `,
    `**Snapshot through:** ${meta.window.end}  `,
    `**Data status:** Synthetic demonstration data; not a live government grievance feed.`,
    '',
    '## District snapshot',
    '',
    `- Complaints: ${summary.complaints}`,
    `- Closed complaints: ${summary.closed}`,
    `- Repeat filings: ${summary.repeats} (${pct(summary.repeat_rate)})`,
    `- Closed tickets followed by a same-issue re-filing: ${summary.false_closures} (${pct(summary.false_closure_rate)} of closed tickets)`,
    `- Duplicate filings while an earlier same-issue ticket remained open: ${summary.duplicates}`,
    `- Tickets with at least three department transfers: ${summary.ping_pong.bounced} (${pct(summary.ping_pong.share)})`,
    '',
    '## Priority review queue',
    '',
    'The clusters below are ranked by observed repeat rate, with volume used to break ties. They are investigation priorities, not confirmed causes or forecasts.',
    '',
  ];

  priorities.forEach((cluster, index) => lines.push(...clusterSection(cluster, index, analysis)));
  lines.push(
    '## How to use this briefing',
    '',
    '1. Open the cited records in Taproot and verify the closure or handoff history.',
    '2. Treat each diagnosis as a lead; check the stated disconfirming evidence before changing service policy.',
    '3. Assign the pilot owner and setup deadline, then record the eligible cohort and baseline.',
    '4. Assess re-filings only after each cohort has had a full 30-day observation window. Report numerator and denominator.',
    '',
    '**Interpretation guardrail:** A repeated filing is a proxy for recurrence under the stated same-citizen, same-category, same-ward rule. It does not by itself prove that the original service action failed. Counterfactual dashboard figures are arithmetic scenarios, not forecasts.',
    '',
  );
  return lines.join('\n');
}

export function downloadDistrictBrief(analysis) {
  const content = buildDistrictBrief(analysis);
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `taproot-district-brief-${analysis.meta.window.end}.md`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
