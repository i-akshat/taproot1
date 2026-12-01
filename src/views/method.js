import { h } from '../lib/dom.js';
import { analysis, causes, judgements } from '../lib/data.js';
import { caseLabel, cell, dataTable } from '../ui.js';

const generated = (data, label) =>
  Object.keys(data).length ? `${Object.keys(data).length} ${label} generated` : 'Not generated yet';

const SCHEMAS = [
  [
    'S3 root cause and S4 self-critique',
    '{"hypotheses":[{"hypothesis":str,"evidence_ids":[str],"confidence":0-1,"what_would_disprove_it":str,"critique":str}]}\nevidence_ids not present in the input are dropped in code; a hypothesis left with none is rejected.',
  ],
  [
    'S5 prevention',
    '{"action":str,"owner_role":str,"deadline_days":int,"success_metric":str,"expected_effect":str}\nexpected_effect must be qualitative: a number followed by % is rejected.',
  ],
  ['S6 closure judgement', '{"judgements":[{"id":str,"addressed":bool,"reason":str}]}'],
];

export function methodView() {
  const stages = [
    [
      'S0 Data and metrics',
      'Computed',
      'Repeat-complaint rate, false-closure detection, duplicates and transfer counts from the synthetic complaint records.',
      `${analysis.meta.complaints} complaints analysed`,
    ],
    [
      'S1 Classify',
      'Not built',
      'Categories come from the dataset. A Gemini classification pass is not implemented.',
      'Skipped',
    ],
    [
      'S2 Cluster',
      'Computed',
      'Groups by category and ward, plus citywide rollups. No embeddings are used.',
      `${analysis.clusters.length} clusters`,
    ],
    [
      'D1 Operational diagnosis',
      'Computed evidence rules',
      'Closure-return and multi-department handoff signals become reviewable hypotheses with linked cases and a way to disprove each lead.',
      `${analysis.clusters.length} cluster reviews available`,
    ],
    [
      'D2 Optional AI enrichment',
      'Gemini, temperature 0.3',
      'Cached model analysis supplements the rule-based leads; it is never required to see the evidence or prepare a pilot.',
      generated(causes, 'clusters'),
    ],
    [
      'P1 Prevention pilot',
      'Computed, per cluster',
      'A concrete action, accountable role, 14-day setup deadline, observed baseline, matured 30-day measure and anti-gaming guardrail.',
      `${analysis.clusters.length} pilot briefs available`,
    ],
    [
      'S6 False closure',
      'Code flags, optional Gemini review',
      'Code finds same-issue re-filings within 30 days. Cached Gemini judgements are clearly supplementary.',
      `${analysis.false_closures.length} pairs flagged; ${generated(judgements, 'judgements')}`,
    ],
  ];
  return h(
    'section',
    { 'aria-labelledby': 'title', class: 'method-page' },
    h(
      'div',
      { class: 'page-heading' },
      caseLabel('METHOD', 'EVIDENCE FIRST'),
      h('h1', { id: 'title' }, 'A clear line from record to recommendation.'),
      h(
        'p',
        { class: 'lede' },
        'Every repeat signal leads to a case-linked diagnosis and a measurable prevention pilot. All records are synthetic; an association is never presented as proof of cause.',
      ),
    ),
    h(
      'section',
      { class: 'method-alignment', 'aria-labelledby': 'alignment-title' },
      h(
        'div',
        { class: 'method-alignment-heading' },
        h('span', { class: 'eyebrow' }, 'Problem statement alignment'),
        h('h2', { id: 'alignment-title' }, 'From recurring complaint to service change'),
      ),
      h(
        'div',
        { class: 'method-alignment-grid' },
        h(
          'article',
          {},
          h('span', { class: 'method-step' }, '01 · Identify'),
          h('h3', {}, 'What keeps coming back?'),
          h(
            'p',
            {},
            `${analysis.summary.repeats} of ${analysis.summary.complaints} complaints are repeat filings. Compare them by ward, department, category, closure remark and transfer count.`,
          ),
        ),
        h(
          'article',
          {},
          h('span', { class: 'method-step' }, '02 · Diagnose'),
          h('h3', {}, 'What process may be failing?'),
          h(
            'p',
            {},
            'Compare closure returns and department handoffs, open the cited case records, and check what evidence would disprove each operational hypothesis.',
          ),
        ),
        h(
          'article',
          {},
          h('span', { class: 'method-step' }, '03 · Prevent'),
          h('h3', {}, 'How will the team know?'),
          h(
            'p',
            {},
            'Download a named-owner pilot brief with a two-week setup, an anti-gaming guardrail and a 30-day follow-up after the cohort matures.',
          ),
        ),
      ),
    ),
    dataTable(
      'Pipeline stages and their status',
      [
        { label: 'Stage' },
        { label: 'Type' },
        { label: 'What it does', cls: 'hide-sm' },
        { label: 'Status' },
      ],
      stages.map((s) =>
        h('tr', {}, cell(s[0]), cell(s[1]), cell(s[2], false, 'hide-sm'), cell(s[3])),
      ),
    ),
    h('h2', {}, 'Output schemas'),
    SCHEMAS.map(([name, text]) =>
      h(
        'div',
        {},
        h('p', { class: 'note' }, name),
        h('pre', { class: 'schema', tabindex: '0' }, text),
      ),
    ),
    h('h2', {}, 'Rules'),
    h(
      'ul',
      {},
      h('li', {}, 'Strict JSON only, schema-validated, one retry on failure.'),
      h('li', {}, 'Temperature 0 for judging, 0.3 for reasoning.'),
      h('li', {}, 'Outputs are cached as static JSON, so the demo never depends on a live API.'),
      h(
        'li',
        {},
        'No forecasts: the "how much is at stake" figures are counterfactual arithmetic on recorded data and are labelled as such.',
      ),
    ),
  );
}
