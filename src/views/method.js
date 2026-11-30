import { h } from '../lib/dom.js';
import { analysis, causes, judgements } from '../lib/data.js';
import { caseLabel, cell, dataTable } from '../ui.js';

const generated = (data, label) => (Object.keys(data).length ? `${Object.keys(data).length} ${label} generated` : 'Not generated yet');

const SCHEMAS = [
  ['S3 root cause and S4 self-critique', '{"hypotheses":[{"hypothesis":str,"evidence_ids":[str],"confidence":0-1,"what_would_disprove_it":str,"critique":str}]}\nevidence_ids not present in the input are dropped in code; a hypothesis left with none is rejected.'],
  ['S5 prevention', '{"action":str,"owner_role":str,"deadline_days":int,"success_metric":str,"expected_effect":str}\nexpected_effect must be qualitative: a number followed by % is rejected.'],
  ['S6 closure judgement', '{"judgements":[{"id":str,"addressed":bool,"reason":str}]}'],
];

export function methodView() {
  const stages = [
    ['S0 Data and metrics', 'Computed', 'Repeat-complaint rate, false-closure detection, duplicates and transfer counts from the synthetic complaint records.', `${analysis.meta.complaints} complaints analysed`],
    ['S1 Classify', 'Not built', 'Categories come from the dataset. A Gemini classification pass is not implemented.', 'Skipped'],
    ['S2 Cluster', 'Computed', 'Groups by category and ward, plus citywide rollups. No embeddings are used.', `${analysis.clusters.length} clusters`],
    ['S3 Root cause', 'Gemini, temperature 0.3', 'Three hypotheses per cluster, each citing complaint IDs from the sample it was shown.', generated(causes, 'clusters')],
    ['S4 Self-critique', 'Gemini, temperature 0.3', 'The root-cause call tries to disprove each hypothesis from the same evidence and revises confidence before showing it.', generated(causes, 'clusters')],
    ['S5 Prevention', 'Gemini, temperature 0.3', 'One action with owner, deadline and success metric. Effects are qualitative.', generated(causes, 'clusters')],
    ['S6 False closure', 'Code flags, Gemini judges', 'Code finds closed tickets re-filed within 30 days; Gemini judges whether the closure remark addressed the complaint.', `${analysis.false_closures.length} flagged; ${generated(judgements, 'judgements')}`],
  ];
  return h('section', { 'aria-labelledby': 'title', class: 'method-page' },
    h('div', { class: 'page-heading' },
      caseLabel('METHOD', 'EVIDENCE FIRST'),
      h('h1', { id: 'title' }, 'A clear line from record to recommendation.'),
      h('p', { class: 'lede' }, 'Taproot separates measured signals from model-generated hypotheses. Every number is computed from synthetic complaint records; AI text is cached and checked before it appears.'),
    ),
    dataTable('Pipeline stages and their status', [{ label: 'Stage' }, { label: 'Type' }, { label: 'What it does', cls: 'hide-sm' }, { label: 'Status' }],
      stages.map((s) => h('tr', {}, cell(s[0]), cell(s[1]), cell(s[2], false, 'hide-sm'), cell(s[3])))),
    h('h2', {}, 'Output schemas'),
    SCHEMAS.map(([name, text]) => h('div', {}, h('p', { class: 'note' }, name), h('pre', { class: 'schema', tabindex: '0' }, text))),
    h('h2', {}, 'Rules'),
    h('ul', {},
      h('li', {}, 'Strict JSON only, schema-validated, one retry on failure.'),
      h('li', {}, 'Temperature 0 for judging, 0.3 for reasoning.'),
      h('li', {}, 'Outputs are cached as static JSON, so the demo never depends on a live API.'),
      h('li', {}, 'No forecasts: the "how much is at stake" figures are counterfactual arithmetic on recorded data and are labelled as such.')),
  );
}
