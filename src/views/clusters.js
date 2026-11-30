import { h } from '../lib/dom.js';
import { analysis } from '../lib/data.js';
import { pct } from '../lib/format.js';
import { caseLabel, cell, dataTable, stat } from '../ui.js';

export function clustersView() {
  const { summary, clusters, meta } = analysis;
  const lead = clusters[0];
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
    { 'aria-labelledby': 'title' },
    caseLabel('RECURRING CLUSTERS'),
    h('h1', { id: 'title' }, 'Recurring grievance patterns, ranked by repeat rate'),
    h('p', { class: 'lede' }, `${meta.complaints} synthetic complaints, ${meta.window.start} to ${meta.window.end}. A complaint is a symptom: open a cluster to trace the underlying service-delivery issue and what would prevent complaints from recurring.`),
    h('a', { class: 'lead', href: `#/cluster/${lead.id}` },
      h('span', { class: 'case' }, 'LEAD CASE ', h('span', { class: 'chip' }, 'RECURRING')),
      h('strong', {}, lead.label),
      h('span', {}, `${pct(lead.repeat_rate)} of its complaints are re-filings; ${lead.false_closures} tickets were closed, then re-filed.`),
      h('span', { class: 'go' }, 'Open case file')),
    h('dl', { class: 'stats' },
      stat('Repeat-complaint rate', pct(summary.repeat_rate), `${summary.repeats} of ${summary.complaints} complaints re-file an earlier closed one (within 30 days)`, 'RECURRING'),
      stat('False closures', summary.false_closures, `${pct(summary.false_closure_rate)} of ${summary.closed} closed tickets were re-filed`, 'FALSE CLOSURE'),
      stat('Bounced between departments', summary.ping_pong.bounced, `${pct(summary.ping_pong.share)} of complaints had 3 or more transfers`),
    ),
    dataTable('Clusters ranked by repeat rate', [
      { label: 'Case' }, { label: 'Cluster' }, { label: 'Department filed', cls: 'hide-sm' }, { label: 'Complaints', num: true },
      { label: 'Re-filings', num: true }, { label: 'Repeat rate', num: true }, { label: 'False closures', num: true, cls: 'hide-sm' }, { label: 'Transfers', num: true, cls: 'hide-sm' },
    ], rows),
    h('p', { class: 'note' }, `Cluster scope: category by single ward, or all wards; a citywide rollup is shown only when it differs from one ward. All figures are computed from the data, not estimated.`),
  );
}
