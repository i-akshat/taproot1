import { h } from '../lib/dom.js';
import { analysis } from '../lib/data.js';
import { pct } from '../lib/format.js';
import { caseLabel, cell, dataTable } from '../ui.js';

const DIMENSIONS = [
  ['ward', 'Ward'], ['dept_filed', 'Department filed'], ['closure_remark', 'Closure remark'], ['transfers', 'Transfer count'], ['category', 'Category'],
];

export function patternsView() {
  const host = h('div', {});
  const buttons = DIMENSIONS.map(([key, label]) => h('button', { type: 'button', class: 'tab', 'aria-pressed': 'false', onclick: () => show(key) }, label));
  function show(key) {
    DIMENSIONS.forEach(([k], i) => buttons[i].setAttribute('aria-pressed', String(k === key)));
    const label = DIMENSIONS.find(([k]) => k === key)[1];
    host.replaceChildren(dataTable(`Repeat rate by ${label.toLowerCase()} (groups of 5 or more complaints)`, [
      { label }, { label: 'Complaints', num: true }, { label: 'Re-filings', num: true }, { label: 'Repeat rate', num: true },
    ], analysis.groupings[key].map((r) => h('tr', {}, cell(String(r.value)), cell(r.complaints, true), cell(r.repeats, true), cell(pct(r.repeat_rate), true)))));
  }
  show('ward');
  return h('section', { 'aria-labelledby': 'title' },
    caseLabel('PATTERNS'),
    h('h1', { id: 'title' }, 'Where complaints recur: ward, department, closure remark, transfers'),
    h('div', { class: 'tabs', role: 'group', 'aria-label': 'Group repeat complaints by' }, buttons),
    host,
  );
}
