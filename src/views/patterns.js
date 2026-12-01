import { h } from '../lib/dom.js';
import { analysis } from '../lib/data.js';
import { pct } from '../lib/format.js';
import { caseLabel, cell, dataTable } from '../ui.js';

const DIMENSIONS = [
  ['ward', 'Ward'],
  ['dept_filed', 'Department filed'],
  ['closure_remark', 'Closure remark'],
  ['transfers', 'Transfer count'],
  ['category', 'Category'],
];

export function patternsView() {
  const host = h('div', { id: 'pattern-results' });
  const insights = h('dl', {
    class: 'pattern-insights',
    'aria-label': 'Highlights for the selected grouping',
  });
  const summary = h('p', { class: 'filter-summary', role: 'status', 'aria-live': 'polite' });
  const buttons = DIMENSIONS.map(([key, label]) =>
    h(
      'button',
      {
        type: 'button',
        class: 'tab',
        'aria-pressed': 'false',
        'aria-controls': 'pattern-results',
        onclick: () => show(key),
      },
      label,
    ),
  );
  function show(key) {
    DIMENSIONS.forEach(([k], i) => buttons[i].setAttribute('aria-pressed', String(k === key)));
    const label = DIMENSIONS.find(([k]) => k === key)[1];
    const rows = analysis.groupings[key];
    summary.textContent = `${rows.length} ${label.toLowerCase()} groups shown. Groups include at least five complaints.`;
    const highestRate = rows[0];
    const largestBurden = rows.reduce(
      (best, row) => (!best || row.repeats > best.repeats ? row : best),
      null,
    );
    insights.replaceChildren(
      h(
        'div',
        {},
        h('dt', {}, 'Highest observed rate'),
        h('dd', {}, highestRate ? pct(highestRate.repeat_rate) : 'n/a'),
        h(
          'p',
          {},
          highestRate
            ? `${highestRate.value} · ${highestRate.complaints} cases`
            : 'No groups meet the minimum size.',
        ),
      ),
      h(
        'div',
        {},
        h('dt', {}, 'Largest repeat count'),
        h('dd', {}, largestBurden?.repeats ?? '0'),
        h(
          'p',
          {},
          largestBurden
            ? `${largestBurden.value} · ${largestBurden.complaints} cases`
            : 'No repeat cases in this lens.',
        ),
      ),
      h(
        'div',
        {},
        h('dt', {}, 'Groups in view'),
        h('dd', {}, rows.length),
        h('p', {}, 'Minimum five complaints per group'),
      ),
    );
    host.replaceChildren(
      dataTable(
        `Repeat rate by ${label.toLowerCase()} (groups of 5 or more complaints)`,
        [
          { label },
          { label: 'Complaints', num: true },
          { label: 'Re-filings', num: true },
          { label: 'Repeat rate', num: true },
        ],
        rows.map((r) =>
          h(
            'tr',
            {},
            cell(String(r.value)),
            cell(r.complaints, true),
            cell(r.repeats, true),
            cell(pct(r.repeat_rate), true),
          ),
        ),
      ),
    );
  }
  show('ward');
  return h(
    'section',
    { 'aria-labelledby': 'title', class: 'patterns-page' },
    h(
      'div',
      { class: 'page-heading' },
      caseLabel('PATTERN EXPLORER', 'COMPUTED FROM RECORDS'),
      h('h1', { id: 'title' }, 'See where repeat complaints cluster.'),
      h(
        'p',
        { class: 'lede' },
        'Compare repeat rates across wards, departments, closure remarks, transfer counts, and categories. A higher rate shows where to investigate first.',
      ),
    ),
    h(
      'div',
      { class: 'explorer-panel' },
      h(
        'div',
        { class: 'panel-heading' },
        h('div', {}, h('span', { class: 'eyebrow' }, 'Breakdown'), h('h2', {}, 'Choose a lens')),
        h('p', { class: 'panel-note' }, 'Only groups with five or more complaints are included.'),
      ),
      h(
        'div',
        { class: 'tabs', role: 'group', 'aria-label': 'Group repeat complaints by' },
        buttons,
      ),
      insights,
      summary,
      host,
    ),
  );
}
