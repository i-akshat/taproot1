import { h } from '../lib/dom.js';
import { analysis, judgements } from '../lib/data.js';
import { dateOnly } from '../lib/format.js';
import { caseLabel, cell, dataTable, idButton } from '../ui.js';

function verdict(id) {
  const j = judgements[id];
  if (!j) return 'Not yet judged';
  return j.addressed ? `Remark addressed it: ${j.reason}` : h('span', {}, h('span', { class: 'chip' }, 'FALSE CLOSURE'), ` Remark did not address it: ${j.reason}`);
}

const HEADERS = [
  { label: 'Closed ticket' }, { label: 'Re-filed as' }, { label: 'Days later', num: true }, { label: 'Category', cls: 'hide-sm' },
  { label: 'Ward', num: true, cls: 'hide-sm' }, { label: 'Closed on', cls: 'hide-sm' }, { label: 'Closure remark' }, { label: 'Did the remark address it?', cls: 'hide-sm' },
];

export function closuresView() {
  const all = analysis.false_closures;
  const host = h('div', {});
  const count = h('p', { class: 'note', 'aria-live': 'polite' });
  const select = h('select', { id: 'cat', onchange: () => show(select.value) },
    h('option', { value: '' }, 'All categories'),
    [...new Set(all.map((r) => r.category))].sort().map((c) => h('option', { value: c }, c)));
  function show(category) {
    const rows = category ? all.filter((r) => r.category === category) : all;
    count.textContent = `Showing ${rows.length} of ${all.length} false closures.`;
    host.replaceChildren(dataTable('False closures, fastest re-filing first', HEADERS, rows.map((r) => h('tr', {},
      cell(idButton(r.id)), cell(idButton(r.refiled_by)), cell(r.days_to_refile, true), cell(r.category, false, 'hide-sm'), cell(r.ward, true, 'hide-sm'),
      cell(dateOnly(r.closed_at), false, 'hide-sm'), cell(r.closure_remark), cell(verdict(r.id), false, 'hide-sm')))));
  }
  show('');
  return h('section', { 'aria-labelledby': 'title' },
    caseLabel('FALSE CLOSURES', 'FALSE CLOSURE'),
    h('h1', { id: 'title' }, 'Tickets marked closed that citizens had to re-file'),
    h('p', { class: 'lede' }, `${all.length} closed tickets were re-filed by the same citizen, for the same issue and ward, within 30 days of closure. The last column comes from an AI judgement of the closure remark, shown only once pipeline/llm_stages.py --closures has been run.`),
    h('div', { class: 'filters' }, h('label', { for: 'cat' }, 'Category'), select),
    count, host);
}
