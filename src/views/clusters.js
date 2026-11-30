import { h } from '../lib/dom.js';
import { analysis } from '../lib/data.js';
import { downloadDistrictBrief } from '../lib/briefing.js';
import { pct } from '../lib/format.js';
import { caseLabel, cell, clusterAtlas, dataTable, stat } from '../ui.js';

function challengePath(summary, lead) {
  const steps = [
    { n: '01', label: 'Find what repeats', detail: `${summary.repeats} of ${summary.complaints} complaints re-filed. Compare recurrence across wards, departments, categories, closure remarks, and handoffs.`, href: '#/patterns', action: 'Explore recurring patterns' },
    { n: '02', label: 'Test why it returns', detail: 'Open case-linked signals, inspect real records, and challenge each operational hypothesis before treating it as a cause.', href: `#/cluster/${lead.id}`, action: 'Inspect the evidence' },
    { n: '03', label: 'Run a prevention pilot', detail: 'Leave with a named owner, a 14-day setup plan, an observed baseline, and a matured 30-day outcome measure.', href: `#/cluster/${lead.id}`, action: 'Prepare a pilot brief' },
  ];
  return h('section', { class: 'challenge-path', 'aria-labelledby': 'challenge-path-title' },
    h('div', { class: 'challenge-path-heading' },
      h('span', { class: 'eyebrow' }, 'PATTERN → DIAGNOSIS → PREVENTION'),
      h('h2', { id: 'challenge-path-title' }, 'A complaint is the start of the investigation.'),
    ),
    h('ol', { class: 'challenge-steps' }, steps.map((step) => h('li', {},
      h('span', { class: 'challenge-step-number' }, step.n),
      h('h3', {}, step.label),
      h('p', {}, step.detail),
      h('a', { href: step.href, class: 'text-link' }, step.action, h('span', { 'aria-hidden': 'true' }, ' ↗')),
    ))),
  );
}

function districtBriefing() {
  const status = h('span', { class: 'sr', role: 'status', 'aria-live': 'polite' });
  return h('aside', { class: 'district-briefing', 'aria-labelledby': 'district-brief-title' },
    h('div', { class: 'briefing-mark', 'aria-hidden': 'true' },
      h('span', {}, 'TR'),
      h('span', { class: 'briefing-mark-line' }),
    ),
    h('div', { class: 'briefing-copy' },
      h('span', { class: 'eyebrow' }, 'OFFICER BRIEF · GENERATED FROM THIS SNAPSHOT'),
      h('h2', { id: 'district-brief-title' }, 'Carry the evidence into the next review.'),
      h('p', {}, 'A concise district briefing with the top three repeat clusters, case-linked diagnostic leads, named owners, pilot measures, and safeguards.'),
    ),
    h('div', { class: 'briefing-action' },
      h('button', { class: 'btn briefing-download', type: 'button', onclick: () => {
        downloadDistrictBrief(analysis);
        status.textContent = 'District briefing downloaded.';
      } }, h('span', { 'aria-hidden': 'true' }, '↓'), ' Download district brief'),
      h('span', { class: 'briefing-format' }, 'Markdown · synthetic data'),
    ),
    status,
  );
}

export function clustersView() {
  const { summary, clusters, meta } = analysis;
  const lead = clusters[0];
  const leadGap = ((lead.repeat_rate - summary.repeat_rate) * 100).toFixed(1);
  const leadComparison = Number(leadGap) >= 0 ? `${leadGap} points above district` : `${Math.abs(Number(leadGap)).toFixed(1)} points below district`;
  const rows = clusters.map((c) =>
    h(
      'tr',
      {},
      cell(h('a', { href: `#/cluster/${c.id}`, class: 'mono' }, c.id)),
      cell(h('a', { href: `#/cluster/${c.id}` }, c.label)),
      cell(c.dept, false, 'hide-sm'),
      cell(c.complaints, true),
      cell(c.repeats, true),
      cell(
        h('span', { class: 'ratecell' }, h('span', { class: c.repeats ? 'alert mono' : 'mono' }, pct(c.repeat_rate)),
          h('span', { class: 'bar', 'aria-hidden': 'true' }, h('span', { class: 'fill', style: { width: `${Math.round(c.repeat_rate * 100)}%` } }))),
        true,
      ),
      cell(c.false_closures, true, 'hide-sm'),
      cell(c.bounced ? `avg ${c.avg_transfers} (${c.bounced} bounced)` : `avg ${c.avg_transfers}`, true, 'hide-sm'),
    ),
  );
  return h(
    'section',
    { 'aria-labelledby': 'title', class: 'overview-page' },
    h('div', { class: 'page-heading' },
      caseLabel('DISTRICT OVERVIEW', 'SYNTHETIC DATA'),
      h('h1', { id: 'title' }, 'Find the service failures behind repeat complaints.'),
      h('p', { class: 'lede' }, `${meta.complaints} synthetic complaints, ${meta.window.start} to ${meta.window.end}. Start with the issues that keep returning, then follow the evidence to the service breakdown.`),
      h('p', { class: 'snapshot-line' }, h('span', { class: 'snapshot-dot', 'aria-hidden': 'true' }), 'Analysis snapshot · ', meta.window.end),
    ),
    h('a', { class: 'lead', href: `#/cluster/${lead.id}` },
      h('span', { class: 'lead-copy' },
        h('span', { class: 'lead-tag' }, '01 / PRIORITY REVIEW · ', lead.id),
        h('strong', { class: 'lead-title' }, lead.label),
        h('span', { class: 'lead-description' }, `${lead.repeats} of ${lead.complaints} complaints in this cluster re-filed within the 30-day window. Open the records before treating the pattern as a service failure.`),
        h('span', { class: 'go' }, 'Explore the evidence', h('span', { 'aria-hidden': 'true' }, ' ↗')),
      ),
      h('span', { class: 'lead-metric' },
        h('span', { class: 'lead-number' }, pct(lead.repeat_rate)),
        h('span', { class: 'lead-metric-label' }, 'repeat rate'),
        h('progress', { class: 'lead-progress', max: '1', value: lead.repeat_rate, 'aria-label': `${pct(lead.repeat_rate)} repeat rate in ${lead.label}` }),
        h('span', { class: 'lead-metric-foot' }, h('span', {}, `${lead.repeats} of ${lead.complaints}`), ' complaints re-filed'),
        h('span', { class: 'lead-comparison' }, leadComparison),
      ),
      h('span', { class: 'lead-arrow', 'aria-hidden': 'true' }, '↗')),
    h('h2', { class: 'section-title' }, 'District signals'),
    h('dl', { class: 'stats' },
      stat('Repeat-complaint rate', pct(summary.repeat_rate), `${summary.repeats} of ${summary.complaints} complaints re-file an earlier closed one (within 30 days)`, 'RECURRING'),
      stat('False closures', summary.false_closures, `${pct(summary.false_closure_rate)} of ${summary.closed} closed tickets were re-filed`, 'FALSE CLOSURE'),
      stat('Bounced between departments', summary.ping_pong.bounced, `${pct(summary.ping_pong.share)} of complaints had 3 or more transfers`),
      stat('Near-term duplicate reports', summary.duplicates, 'Same citizen, issue, and ward; filed within 24 hours while an earlier ticket remained open.'),
    ),
    challengePath(summary, lead),
    districtBriefing(),
    clusterAtlas(clusters, summary.repeat_rate),
    h('h2', { class: 'section-title' }, 'Clusters ranked by repeat rate'),
    dataTable('Clusters ranked by repeat rate', [
      { label: 'Case' }, { label: 'Cluster' }, { label: 'Department filed', cls: 'hide-sm' }, { label: 'Complaints', num: true },
      { label: 'Re-filings', num: true }, { label: 'Repeat rate', num: true }, { label: 'False closures', num: true, cls: 'hide-sm' }, { label: 'Transfers', num: true, cls: 'hide-sm' },
    ], rows),
    h('p', { class: 'note' }, `Cluster scope: category by single ward, or all wards; a citywide rollup is shown only when it differs from one ward. All figures are computed from the data, not estimated.`),
  );
}
