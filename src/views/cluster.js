import { h } from '../lib/dom.js';
import { analysis, causes } from '../lib/data.js';
import { days, pct } from '../lib/format.js';
import { caseLabel, cell, dataTable, empty, idButton, monthlyChart, stat } from '../ui.js';

const NOT_RUN = 'Not generated yet. Run python pipeline/llm_stages.py with GEMINI_API_KEY and GEMINI_MODEL set, then rebuild.';

function signalsTable(c) {
  const s = c.signals;
  const rows = [
    ['Busiest filing days', s.weekdays.map((w) => `${w.day} ${pct(w.share)}`).join(', '), `two of seven weekdays would hold ${pct(2 / 7)} if filings were even`],
    ['Busiest two-hour window', `${s.hour_window}: ${pct(s.hour_window_share)}`, `${pct(2 / 24)} if filings were even across the day`],
    ['Closed on day 14 to 16', pct(s.closed_day_14_16_share), 'share of closed tickets'],
    ['Median days from closure to re-filing', days(s.median_days_to_refile), 're-filings only'],
    ['Most common closure remark', s.top_remark ? `\u201c${s.top_remark.remark}\u201d ${pct(s.top_remark.share)}` : 'n/a', 'share of closed tickets'],
    ['Citizens who filed more than once', pct(s.multi_filer_share), 'within this cluster'],
  ];
  return dataTable('Computed signals for this cluster (no AI)', [{ label: 'Signal' }, { label: 'Value' }, { label: 'Reference', cls: 'hide-sm' }],
    rows.map((r) => h('tr', {}, cell(r[0]), cell(r[1]), cell(r[2], false, 'hide-sm'))));
}

function hypotheses(found) {
  if (!found) return empty(`Root-cause hypotheses: ${NOT_RUN}`, 'AWAITING ANALYSIS');
  return h('ol', { class: 'hyp' }, found.hypotheses.map((x) =>
    h('li', {},
      h('p', {}, x.hypothesis),
      h('p', { class: 'meta' }, h('span', { class: 'mono' }, `confidence ${x.confidence.toFixed(2)}`), ' | cited: ', x.evidence_ids.map((id) => [idButton(id), ' '])),
      h('p', { class: 'meta' }, 'Would be disproved by: ', x.what_would_disprove_it),
      h('p', { class: 'meta' }, 'Self-critique: ', x.critique),
    )));
}

function prevention(found, cluster) {
  if (!found) return empty(`Prevention action: ${NOT_RUN}`, 'AWAITING ANALYSIS');
  const p = found.prevention;
  return h('dl', { class: 'fields' },
    h('dt', {}, 'Action'), h('dd', {}, p.action),
    h('dt', {}, 'Owner'), h('dd', {}, p.owner_role),
    h('dt', {}, 'Deadline'), h('dd', {}, `${p.deadline_days} days`),
    h('dt', {}, 'Success metric'), h('dd', {}, p.success_metric),
    h('dt', {}, 'Expected effect'), h('dd', {}, `${p.expected_effect} (qualitative)`),
    h('dt', {}, 'Baseline repeat rate'), h('dd', { class: 'mono' }, pct(cluster.repeat_rate)),
  );
}

export function clusterView(id) {
  const c = analysis.clusters.find((x) => x.id === id);
  if (!c) return h('section', {}, caseLabel('NOT FOUND', 'NO MATCH'), h('h1', {}, 'No such case'), h('a', { href: '#/' }, 'Back to clusters'));
  const found = causes[c.id];
  return h('section', { 'aria-labelledby': 'title' },
    h('a', { href: '#/' }, 'All clusters'),
    caseLabel(c.id),
    h('h1', { id: 'title' }, c.label),
    h('dl', { class: 'stats' },
      stat('Repeat rate', pct(c.repeat_rate), `${c.repeats} of ${c.complaints} complaints re-file a closed one`, c.repeats ? 'RECURRING' : null),
      stat('False closures', c.false_closures, 'closed, then re-filed by the same citizen', c.false_closures ? 'FALSE CLOSURE' : null),
      stat('Transfers', c.avg_transfers, `average; ${c.bounced} complaints bounced (3 or more), max ${c.max_transfers}`),
      stat('Median days to close', days(c.median_days_to_close), `${c.open} still open`),
    ),
    h('h2', {}, 'Computed signals'), signalsTable(c), h('p', { class: 'note' }, 'A concentration is a clue about the underlying service-delivery issue, not proof of it.'),
    h('h2', {}, 'Root cause hypotheses'), hypotheses(found),
    h('h2', {}, 'Prevention action'), prevention(found, c),
    h('h2', {}, 'Closure remarks'),
    dataTable('Closure remarks used in this cluster', [{ label: 'Remark' }, { label: 'Closed', num: true }, { label: 'Re-filed', num: true }, { label: 'Re-filed share', num: true }],
      c.remarks.map((r) => h('tr', {}, cell(r.remark), cell(r.closed, true), cell(r.refiled, true), cell(pct(r.refile_rate), true)))),
    h('h2', {}, 'Evidence: closed, then re-filed'),
    dataTable('Closed tickets re-filed by the same citizen, fastest first', [{ label: 'Closed ticket' }, { label: 'Re-filed as' }, { label: 'Days later', num: true }],
      c.pairs.map((p) => h('tr', {}, cell(idButton(p.closed)), cell(idButton(p.refiled)), cell(p.days.toFixed(1), true)))),
    h('h2', {}, 'Repeat rate by month filed'),
    monthlyChart(c.monthly),
    dataTable('Repeat rate by month, measured on synthetic grievance records', [{ label: 'Month' }, { label: 'Complaints', num: true }, { label: 'Re-filings', num: true }, { label: 'Repeat rate', num: true }],
      c.monthly.map((m) => h('tr', {}, cell(m.month), cell(m.complaints, true), cell(m.repeats, true), cell(pct(m.repeat_rate), true)))),
  );
}
