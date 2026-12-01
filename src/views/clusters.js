import { h } from '../lib/dom.js';
import { analysis } from '../lib/data.js';
import { operationalDiagnosis } from '../lib/diagnostics.js';
import { downloadDistrictBrief } from '../lib/briefing.js';
import { pct } from '../lib/format.js';
import { returnStrip } from '../lib/return-strip.js';
import { cell, dataTable } from '../ui.js';

function returnedCluster(cluster, index) {
  const lead = operationalDiagnosis(cluster, analysis.ping_pong_cases)[0];
  return h(
    'li',
    { class: 'featured-return' },
    h(
      'div',
      { class: 'featured-return-heading' },
      h('span', { class: 'featured-index' }, `C${String(index + 1).padStart(2, '0')}`),
      h('h3', {}, cluster.label),
      h(
        'p',
        { class: 'featured-rate' },
        h('strong', {}, pct(cluster.repeat_rate)),
        h('span', {}, `${cluster.repeats} of ${cluster.complaints} filed again`),
      ),
    ),
    returnStrip(cluster, { compact: true }),
    h(
      'div',
      { class: 'featured-return-footer' },
      h(
        'p',
        {},
        h('span', { class: 'featured-clue-label' }, 'Lead to verify'),
        lead?.title ?? 'Review linked complaint records',
      ),
      h('a', { class: 'case-link', href: `#/cluster/${cluster.id}` }, 'Open case file'),
    ),
  );
}

function districtBriefRow() {
  const status = h('span', { class: 'sr', role: 'status', 'aria-live': 'polite' });
  return h(
    'aside',
    { class: 'brief-row', 'aria-labelledby': 'brief-row-title' },
    h(
      'div',
      {},
      h('h2', { id: 'brief-row-title' }, 'District briefing'),
      h(
        'p',
        {},
        'A portable summary of the three priority clusters, their evidence, proposed owners, measures, and safeguards.',
      ),
    ),
    h(
      'button',
      {
        class: 'text-button',
        type: 'button',
        onclick: () => {
          downloadDistrictBrief(analysis);
          status.textContent = 'District briefing downloaded.';
        },
      },
      'Download the briefing',
    ),
    status,
  );
}

export function clustersView() {
  const { summary, clusters, meta } = analysis;
  const featured = clusters.slice(0, 3);
  const rows = clusters.map((cluster) =>
    h(
      'tr',
      {},
      cell(h('a', { href: `#/cluster/${cluster.id}`, class: 'mono' }, cluster.id)),
      cell(h('a', { href: `#/cluster/${cluster.id}` }, cluster.label)),
      cell(cluster.dept),
      cell(cluster.complaints, true),
      cell(cluster.repeats, true),
      cell(pct(cluster.repeat_rate), true),
      cell(cluster.false_closures, true, 'hide-sm'),
      cell(cluster.bounced, true, 'hide-sm'),
    ),
  );
  return h(
    'section',
    { 'aria-labelledby': 'title', class: 'overview-page' },
    h(
      'div',
      { class: 'page-heading overview-heading' },
      h(
        'p',
        { class: 'overview-kicker' },
        h('span', { 'aria-hidden': 'true' }),
        'Return watch · 30-day repeat signal',
      ),
      h('h1', { id: 'title' }, `${summary.repeats} complaints were filed again after closure.`),
      h(
        'p',
        { class: 'lede' },
        `${pct(summary.repeat_rate)} of this synthetic snapshot is a same-citizen, same-issue, same-ward re-filing within 30 days. Start with the clusters where returns concentrate.`,
      ),
      h(
        'p',
        { class: 'snapshot-line' },
        `${summary.complaints} synthetic records · ${meta.window.start} to ${meta.window.end}`,
      ),
    ),
    h(
      'nav',
      { class: 'signal-links', 'aria-label': 'Other repeat signals' },
      h(
        'a',
        { href: '#/closures' },
        h('strong', {}, String(summary.false_closures)),
        h('span', {}, 'closed tickets followed by a re-filing'),
      ),
      h(
        'a',
        { href: '#/pingpong' },
        h('strong', {}, String(summary.ping_pong.bounced)),
        h('span', {}, 'tickets moved three or more times'),
      ),
      h(
        'a',
        { href: '#/patterns' },
        h('span', {}, 'Compare by ward, department, category, or closure remark'),
      ),
    ),
    h(
      'section',
      { class: 'priority-register', 'aria-labelledby': 'priority-title' },
      h(
        'div',
        { class: 'priority-heading' },
        h(
          'div',
          {},
          h('p', { class: 'return-kicker' }, 'Start with the repeat pattern'),
          h('h2', { id: 'priority-title' }, 'Where complaints keep coming back'),
          h(
            'p',
            {},
            'Each mark is a filed complaint. Red marks are re-filings after closure; open cases remain hollow. Select a mark to inspect its record.',
          ),
        ),
        h('span', { class: 'priority-period' }, `${meta.window.start} — ${meta.window.end}`),
      ),
      h('ol', { class: 'featured-returns' }, featured.map(returnedCluster)),
    ),
    h('h2', { class: 'section-title' }, 'All complaint clusters'),
    dataTable(
      'Clusters ranked by repeat rate in the synthetic dataset',
      [
        { label: 'File' },
        { label: 'Cluster' },
        { label: 'Department' },
        { label: 'Complaints', num: true },
        { label: 'Filed again', num: true },
        { label: 'Repeat rate', num: true },
        { label: 'Closed then re-filed', num: true, cls: 'hide-sm' },
        { label: '3+ transfers', num: true, cls: 'hide-sm' },
      ],
      rows,
    ),
    h(
      'p',
      { class: 'note' },
      'Cluster scope: one issue category within a ward, or a category-wide rollup when it adds a broader view. Counts and rates are computed from synthetic records.',
    ),
    districtBriefRow(),
  );
}
