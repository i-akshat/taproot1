import { h } from '../lib/dom.js';
import { analysis, causes } from '../lib/data.js';
import { operationalDiagnosis, preventionPilot } from '../lib/diagnostics.js';
import { days, pct } from '../lib/format.js';
import { returnStrip } from '../lib/return-strip.js';
import { caseLabel, cell, dataTable, empty, idButton, monthlyChart, stat } from '../ui.js';

function signalsTable(c) {
  const s = c.signals;
  const rows = [
    [
      'Busiest filing days',
      s.weekdays.map((w) => `${w.day} ${pct(w.share)}`).join(', '),
      `two of seven weekdays would hold ${pct(2 / 7)} if filings were even`,
    ],
    [
      'Busiest two-hour window',
      `${s.hour_window}: ${pct(s.hour_window_share)}`,
      `${pct(2 / 24)} if filings were even across the day`,
    ],
    ['Closed on day 14 to 16', pct(s.closed_day_14_16_share), 'share of closed tickets'],
    ['Median days from closure to re-filing', days(s.median_days_to_refile), 're-filings only'],
    [
      'Most common closure remark',
      s.top_remark ? `\u201c${s.top_remark.remark}\u201d ${pct(s.top_remark.share)}` : 'n/a',
      'share of closed tickets',
    ],
    ['Citizens who filed more than once', pct(s.multi_filer_share), 'within this cluster'],
  ];
  return dataTable(
    'Computed signals for this cluster (no AI)',
    [{ label: 'Signal' }, { label: 'Value' }, { label: 'Reference', cls: 'hide-sm' }],
    rows.map((r) => h('tr', {}, cell(r[0]), cell(r[1]), cell(r[2], false, 'hide-sm'))),
  );
}

function hypotheses(found, cluster) {
  const leads = operationalDiagnosis(cluster, analysis.ping_pong_cases);
  const evidenceCards = leads.map((item, index) =>
    h(
      'li',
      { class: 'diagnosis-card' },
      h(
        'div',
        { class: 'diagnosis-head' },
        h('span', { class: 'diagnosis-index' }, `Lead 0${index + 1}`),
        h(
          'span',
          { class: 'diagnosis-kind' },
          item.key === 'closure' ? 'Closure control' : 'Ownership and handoff',
        ),
      ),
      h('h3', {}, item.title),
      h('p', { class: 'diagnosis-observation' }, item.observation),
      item.evidence.length > 0 &&
        h(
          'ul',
          { class: 'diagnosis-signals' },
          item.evidence.map((signal) => h('li', {}, signal)),
        ),
      h(
        'div',
        { class: 'diagnosis-check' },
        h('strong', {}, 'How to verify or disprove it'),
        h('p', {}, item.verify),
      ),
      item.ids.length > 0 &&
        h(
          'div',
          { class: 'diagnosis-citations' },
          h('span', { class: 'field-label' }, 'Evidence records'),
          h(
            'div',
            { class: 'citation-list' },
            item.ids.map((id) => idButton(id)),
          ),
        ),
    ),
  );
  const modelSection =
    found &&
    h(
      'details',
      { class: 'model-analysis' },
      h('summary', {}, 'Show supplementary Gemini analysis'),
      found.dropped_ids > 0 &&
        h(
          'p',
          { class: 'note' },
          `The validator removed ${found.dropped_ids} cited IDs that were not in the data.`,
        ),
      h(
        'ol',
        { class: 'hyp' },
        found.hypotheses.map((item, index) =>
          h(
            'li',
            { class: 'hypothesis-card' },
            h(
              'div',
              { class: 'hypothesis-head' },
              h('span', { class: 'hypothesis-index' }, `0${index + 1}`),
              h(
                'span',
                { class: 'hypothesis-confidence' },
                `Model confidence ${item.confidence.toFixed(2)}`,
              ),
            ),
            h('p', { class: 'hypothesis-text' }, item.hypothesis),
            h(
              'div',
              { class: 'hypothesis-evidence' },
              h('span', { class: 'field-label' }, 'Cited case files'),
              h(
                'div',
                { class: 'citation-list' },
                item.evidence_ids.map((id) => idButton(id)),
              ),
            ),
            h(
              'div',
              { class: 'hypothesis-audit' },
              item.what_would_disprove_it &&
                h('p', {}, h('strong', {}, 'What could disprove it'), item.what_would_disprove_it),
              item.critique && h('p', {}, h('strong', {}, 'Model self-critique'), item.critique),
            ),
          ),
        ),
      ),
    );
  return h(
    'div',
    { class: 'diagnosis' },
    h(
      'p',
      { class: 'diagnosis-caveat' },
      'These are testable operational hypotheses drawn from computed records, not proof of cause. Review the linked files before changing service policy.',
    ),
    evidenceCards.length
      ? h('ol', { class: 'diagnosis-list' }, evidenceCards)
      : empty('This cluster has no repeat-closure or high-transfer signal to diagnose yet.'),
    modelSection,
  );
}

function whatIf(c) {
  const w = c.what_if;
  if (!w) return null;
  return h(
    'div',
    { class: 'what-if-panel' },
    h(
      'dl',
      { class: 'stats' },
      stat(
        'Share of all re-filings',
        pct(w.share_of_all_repeats),
        `${w.repeats} of the city's ${analysis.summary.repeats} re-filings come from this cluster`,
      ),
      stat(
        'City repeat rate if none re-filed',
        pct(w.citywide_rate_at_ceiling),
        `now ${pct(w.citywide_rate_now)}; the ceiling, every closure in this cluster holding`,
      ),
      stat(
        'Re-filings avoidable vs the rest of the city',
        w.avoidable_vs_benchmark,
        `if this cluster re-filed at ${pct(w.benchmark_rate)}, the rate of all other complaints; city rate would be ${pct(w.citywide_rate_at_benchmark)}`,
      ),
    ),
    h(
      'p',
      { class: 'note' },
      'Arithmetic on the recorded data, not a forecast: it shows how much of the problem sits here, not what any fix will achieve.',
    ),
  );
}

function downloadPilotBrief(cluster, leads, pilot) {
  const content = [
    `# Taproot prevention pilot · ${cluster.label}`,
    '',
    'Synthetic-data planning brief. Treat diagnosis as a hypothesis to verify before changing service policy.',
    '',
    '## Evidence-led hypotheses',
    ...leads.flatMap((item) => [
      `### ${item.title}`,
      item.observation,
      ...item.evidence,
      `Verify: ${item.verify}`,
      `Case IDs: ${item.ids.join(', ') || 'None available'}`,
      '',
    ]),
    '## Proposed 14-day pilot',
    `Action: ${pilot.action}`,
    `Accountable owner: ${pilot.owner}`,
    `Setup deadline: ${pilot.deadline} days`,
    `Observed baseline: ${pilot.baseline}`,
    `Baseline maturity: ${pilot.baselineNote}`,
    `Success measure: ${pilot.success}`,
    `Guardrail: ${pilot.guardrail}`,
    `Expected operational effect (not a forecast): ${pilot.expected}`,
    '',
  ].join('\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `taproot-${cluster.id.toLowerCase()}-prevention-pilot.md`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function prevention(found, cluster, leads) {
  const pilot = preventionPilot(cluster);
  const modelPlan = found?.prevention;
  return h(
    'div',
    { class: 'action-panel' },
    h(
      'div',
      { class: 'pilot-heading' },
      h('span', { class: 'action-panel-kicker' }, 'Proposed prevention pilot'),
      h('span', { class: 'pilot-duration' }, '14-day setup'),
    ),
    h('h3', { class: 'pilot-title' }, pilot.title),
    h(
      'dl',
      { class: 'fields prevention-fields' },
      h('dt', {}, 'Action'),
      h('dd', { class: 'action-copy' }, pilot.action),
      h('dt', {}, 'Accountable owner'),
      h('dd', {}, pilot.owner),
      h('dt', {}, 'Setup deadline'),
      h('dd', {}, `${pilot.deadline} days`),
      h('dt', {}, 'Observed baseline'),
      h('dd', { class: 'mono baseline-rate' }, pilot.baseline),
      h('dt', {}, 'Success measure'),
      h('dd', {}, pilot.success),
      h('dt', {}, 'Expected effect'),
      h('dd', {}, `${pilot.expected} This is an operational hypothesis, not a forecast.`),
      h('dt', {}, 'Guardrail'),
      h('dd', {}, pilot.guardrail),
    ),
    h('p', { class: 'pilot-baseline-note' }, pilot.baselineNote),
    h(
      'div',
      { class: 'pilot-actions' },
      h(
        'button',
        {
          class: 'btn small',
          type: 'button',
          onclick: () => downloadPilotBrief(cluster, leads, pilot),
        },
        'Download pilot brief',
      ),
      h('span', { class: 'pilot-note' }, 'Uses only measured, synthetic records.'),
    ),
    modelPlan &&
      h(
        'details',
        { class: 'model-analysis' },
        h('summary', {}, 'View supplementary Gemini prevention proposal'),
        h('p', {}, modelPlan.action),
        h(
          'p',
          {},
          `Suggested owner: ${modelPlan.owner_role}. Deadline: ${modelPlan.deadline_days ?? 'not stated'} days. Success metric: ${modelPlan.success_metric}.`,
        ),
      ),
  );
}

export function clusterView(id) {
  const c = analysis.clusters.find((x) => x.id === id);
  if (!c)
    return h(
      'section',
      {},
      caseLabel('NOT FOUND', 'NO MATCH'),
      h('h1', {}, 'No such case'),
      h('a', { href: '#/' }, 'Back to clusters'),
    );
  const found = causes[c.id];
  const leads = operationalDiagnosis(c, analysis.ping_pong_cases);
  return h(
    'section',
    { 'aria-labelledby': 'title', class: 'cluster-page' },
    h(
      'a',
      { class: 'breadcrumbs', href: '#/' },
      h('span', { 'aria-hidden': 'true' }, '← '),
      'All clusters',
    ),
    h(
      'div',
      { class: 'page-heading detail-heading' },
      caseLabel(`CLUSTER ${c.id}`, c.repeats ? 'RECURRING' : 'MONITOR'),
      h('h1', { id: 'title' }, c.label),
      h(
        'p',
        { class: 'lede' },
        `${c.complaints} complaints in this cluster. Trace the cases that returned, inspect what the records support, and decide what to verify in the field.`,
      ),
    ),
    h(
      'section',
      { class: 'return-register', 'aria-labelledby': 'return-register-title' },
      h(
        'div',
        { class: 'return-register-heading' },
        h('p', { class: 'return-kicker' }, 'The return register'),
        h(
          'h2',
          { id: 'return-register-title' },
          `${c.repeats} of ${c.complaints} complaints came back`,
        ),
        h(
          'p',
          {},
          'Each red mark is a re-filing. A red hook links a selected ticket to its earlier closure; select any mark to inspect its record.',
        ),
      ),
      h(
        'div',
        { class: 'return-register-layout' },
        returnStrip(c),
        dataTable(
          'Selected closed tickets and their later re-filings',
          [
            { label: 'Closed ticket' },
            { label: 'Re-filed as' },
            { label: 'Days later', num: true },
          ],
          c.pairs.map((p) =>
            h(
              'tr',
              {},
              cell(idButton(p.closed)),
              cell(idButton(p.refiled)),
              cell(p.days.toFixed(1), true),
            ),
          ),
        ),
      ),
    ),
    h(
      'dl',
      { class: 'stats' },
      stat(
        'Repeat rate',
        pct(c.repeat_rate),
        `${c.repeats} of ${c.complaints} complaints re-file a closed one`,
        c.repeats ? 'RECURRING' : null,
      ),
      stat(
        'False closures',
        c.false_closures,
        'closed, then re-filed by the same citizen',
        c.false_closures ? 'FALSE CLOSURE' : null,
      ),
      stat(
        'Transfers',
        c.avg_transfers,
        `average; ${c.bounced} complaints bounced (3 or more), max ${c.max_transfers}`,
      ),
      stat('Median days to close', days(c.median_days_to_close), `${c.open} still open`),
    ),
    h('h2', { id: 'cluster-evidence' }, 'Computed signals'),
    signalsTable(c),
    h(
      'p',
      { class: 'note' },
      'A concentration is a clue about the underlying service-delivery issue, not proof of it.',
    ),
    h('h2', { id: 'cluster-diagnosis' }, 'What may be driving repeat complaints'),
    hypotheses(found, c),
    h('h2', { id: 'cluster-pilot' }, 'Turn the diagnosis into a prevention pilot'),
    prevention(found, c, leads),
    c.what_if && h('h2', {}, 'How much is at stake'),
    whatIf(c),
    h('h2', {}, 'Closure remarks'),
    dataTable(
      'Closure remarks used in this cluster',
      [
        { label: 'Remark' },
        { label: 'Closed', num: true },
        { label: 'Re-filed', num: true },
        { label: 'Re-filed share', num: true },
      ],
      c.remarks.map((r) =>
        h(
          'tr',
          {},
          cell(r.remark),
          cell(r.closed, true),
          cell(r.refiled, true),
          cell(pct(r.refile_rate), true),
        ),
      ),
    ),
    h('h2', { id: 'cluster-monitoring' }, 'Repeat rate by filing month'),
    h(
      'p',
      { class: 'note monitoring-note' },
      'Use this monthly series as a reference when reviewing the pilot. Compare like-for-like filing periods after enough time has passed for closures and re-filings to mature.',
    ),
    monthlyChart(c.monthly),
    dataTable(
      'Repeat rate by month, measured on synthetic grievance records',
      [
        { label: 'Month' },
        { label: 'Complaints', num: true },
        { label: 'Re-filings', num: true },
        { label: 'Repeat rate', num: true },
      ],
      c.monthly.map((m) =>
        h(
          'tr',
          {},
          cell(m.month),
          cell(m.complaints, true),
          cell(m.repeats, true),
          cell(pct(m.repeat_rate), true),
        ),
      ),
    ),
  );
}
