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
  const dropped = found.dropped_ids ?? 0;
  const entries = found.hypotheses.map((x, index) =>
    h('li', { class: 'hypothesis-card' },
      h('div', { class: 'hypothesis-head' },
        h('span', { class: 'hypothesis-index' }, `0${index + 1}`),
        h('span', { class: 'hypothesis-confidence' }, `Confidence ${x.confidence.toFixed(2)}`),
      ),
      h('p', { class: 'hypothesis-text' }, x.hypothesis),
      h('div', { class: 'hypothesis-evidence' },
        h('span', { class: 'field-label' }, 'Cited case files'),
        h('div', { class: 'citation-list' }, x.evidence_ids.map((id) => idButton(id))),
      ),
      h('div', { class: 'hypothesis-audit' },
        x.what_would_disprove_it && h('p', {}, h('strong', {}, 'What could disprove it'), x.what_would_disprove_it),
        x.critique && h('p', {}, h('strong', {}, 'Self-critique'), x.critique),
      ),
    ),
  );
  return h('div', {},
    dropped > 0 && h('p', { class: 'note' }, `The validator removed ${dropped} cited complaint ID${dropped === 1 ? '' : 's'} that ${dropped === 1 ? 'does' : 'do'} not exist in the data. Every ID shown below opens a real complaint.`),
    h('ol', { class: 'hyp' }, entries),
  );
}

function whatIf(c) {
  const w = c.what_if;
  if (!w) return null;
  return h('div', { class: 'what-if-panel' },
    h('dl', { class: 'stats' },
      stat('Share of all re-filings', pct(w.share_of_all_repeats), `${w.repeats} of the city's ${analysis.summary.repeats} re-filings come from this cluster`),
      stat('City repeat rate if none re-filed', pct(w.citywide_rate_at_ceiling), `now ${pct(w.citywide_rate_now)}; the ceiling, every closure in this cluster holding`),
      stat('Re-filings avoidable vs the rest of the city', w.avoidable_vs_benchmark, `if this cluster re-filed at ${pct(w.benchmark_rate)}, the rate of all other complaints; city rate would be ${pct(w.citywide_rate_at_benchmark)}`),
    ),
    h('p', { class: 'note' }, 'Arithmetic on the recorded data, not a forecast: it shows how much of the problem sits here, not what any fix will achieve.'),
  );
}

function prevention(found, cluster) {
  const p = found?.prevention;
  if (!p) return empty(`Prevention action: ${NOT_RUN}`, 'AWAITING ANALYSIS');
  return h('div', { class: 'action-panel' },
    h('span', { class: 'action-panel-kicker' }, 'PROPOSED SERVICE CHANGE'),
    h('dl', { class: 'fields prevention-fields' },
      h('dt', {}, 'Action'), h('dd', { class: 'action-copy' }, p.action),
      h('dt', {}, 'Accountable owner'), h('dd', {}, p.owner_role),
      h('dt', {}, 'Target deadline'), h('dd', {}, p.deadline_days == null ? 'Not stated' : `${p.deadline_days} days`),
      h('dt', {}, 'Success measure'), h('dd', {}, p.success_metric),
      h('dt', {}, 'Expected effect'), h('dd', {}, `${p.expected_effect} (qualitative)`),
      h('dt', {}, 'Baseline repeat rate'), h('dd', { class: 'mono baseline-rate' }, pct(cluster.repeat_rate)),
    ),
  );
}

export function clusterView(id) {
  const c = analysis.clusters.find((x) => x.id === id);
  if (!c) return h('section', {}, caseLabel('NOT FOUND', 'NO MATCH'), h('h1', {}, 'No such case'), h('a', { href: '#/' }, 'Back to clusters'));
  const found = causes[c.id];
  return h('section', { 'aria-labelledby': 'title', class: 'cluster-page' },
    h('a', { class: 'breadcrumbs', href: '#/' }, h('span', { 'aria-hidden': 'true' }, '← '), 'All clusters'),
    h('div', { class: 'page-heading detail-heading' },
      caseLabel(`CLUSTER ${c.id}`, c.repeats ? 'RECURRING' : 'MONITOR'),
      h('h1', { id: 'title' }, c.label),
      h('p', { class: 'lede' }, `${c.complaints} complaints in this cluster. Review the observed patterns, then treat each cause as a lead to verify against the cited case files.`),
    ),
    h('dl', { class: 'stats' },
      stat('Repeat rate', pct(c.repeat_rate), `${c.repeats} of ${c.complaints} complaints re-file a closed one`, c.repeats ? 'RECURRING' : null),
      stat('False closures', c.false_closures, 'closed, then re-filed by the same citizen', c.false_closures ? 'FALSE CLOSURE' : null),
      stat('Transfers', c.avg_transfers, `average; ${c.bounced} complaints bounced (3 or more), max ${c.max_transfers}`),
      stat('Median days to close', days(c.median_days_to_close), `${c.open} still open`),
    ),
    h('h2', {}, 'Computed signals'), signalsTable(c), h('p', { class: 'note' }, 'A concentration is a clue about the underlying service-delivery issue, not proof of it.'),
    h('h2', {}, 'Root cause hypotheses'), hypotheses(found),
    h('h2', {}, 'Prevention action'), prevention(found, c),
    c.what_if && h('h2', {}, 'How much is at stake'), whatIf(c),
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
