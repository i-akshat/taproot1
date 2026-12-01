import { h } from '../lib/dom.js';
import { analysis, judgements } from '../lib/data.js';
import { dateOnly, pct } from '../lib/format.js';
import { downloadCsv, toCsv } from '../lib/csv.js';
import { caseLabel, cell, dataTable, empty, idButton, stat } from '../ui.js';

function verdict(id) {
  const j = judgements[id];
  if (!j) return 'Not yet judged';
  return j.addressed
    ? `Remark addressed it: ${j.reason}`
    : h(
        'span',
        {},
        h('span', { class: 'chip' }, 'Returned after closure'),
        ` Remark did not address it: ${j.reason}`,
      );
}

function verdictText(id) {
  const j = judgements[id];
  if (!j) return 'Not yet judged';
  return `${j.addressed ? 'Addressed' : 'Not addressed'}: ${j.reason}`;
}

const HEADERS = [
  { label: 'Closed ticket' },
  { label: 'Re-filed as' },
  { label: 'Days later', num: true },
  { label: 'Category', cls: 'hide-sm' },
  { label: 'Ward', num: true, cls: 'hide-sm' },
  { label: 'Closed on', cls: 'hide-sm' },
  { label: 'Closure remark' },
  { label: 'Did the remark address it?', cls: 'hide-sm' },
];

export function closuresView() {
  const all = analysis.false_closures;
  const host = h('div', {});
  const count = h('p', { class: 'filter-summary', role: 'status', 'aria-live': 'polite' });
  const select = h(
    'select',
    { id: 'cat', onchange: () => show() },
    h('option', { value: '' }, 'All categories'),
    [...new Set(all.map((r) => r.category))].sort().map((c) => h('option', { value: c }, c)),
  );
  const wardSelect = h(
    'select',
    { id: 'ward', onchange: () => show() },
    h('option', { value: '' }, 'All wards'),
    [...new Set(all.map((r) => r.ward))]
      .sort((a, b) => a - b)
      .map((w) => h('option', { value: w }, `Ward ${w}`)),
  );
  let shown = all;
  function show() {
    const category = select.value;
    const ward = wardSelect.value;
    const rows = all.filter(
      (r) => (!category || r.category === category) && (!ward || String(r.ward) === ward),
    );
    shown = rows;
    count.textContent = `Showing ${rows.length} of ${all.length} false closures.`;
    host.replaceChildren(
      rows.length
        ? dataTable(
            'False closures, fastest re-filing first',
            HEADERS,
            rows.map((r) =>
              h(
                'tr',
                {},
                cell(idButton(r.id)),
                cell(idButton(r.refiled_by)),
                cell(r.days_to_refile, true),
                cell(r.category, false, 'hide-sm'),
                cell(r.ward, true, 'hide-sm'),
                cell(dateOnly(r.closed_at), false, 'hide-sm nowrap'),
                cell(r.closure_remark),
                cell(verdict(r.id), false, 'hide-sm'),
              ),
            ),
          )
        : empty(
            'No closure records match these filters. Clear one or both selections to see the full set.',
            'NO MATCHES',
          ),
    );
  }
  const exportCsv = () =>
    downloadCsv(
      'taproot-false-closures.csv',
      toCsv(
        [
          'Closed ticket',
          'Re-filed as',
          'Days later',
          'Category',
          'Ward',
          'Closed on',
          'Closure remark',
          'AI judgement',
        ],
        shown.map((r) => [
          r.id,
          r.refiled_by,
          r.days_to_refile,
          r.category,
          r.ward,
          dateOnly(r.closed_at),
          r.closure_remark,
          verdictText(r.id),
        ]),
      ),
    );
  show();
  return h(
    'section',
    { 'aria-labelledby': 'title', class: 'closures-page' },
    h(
      'div',
      { class: 'page-heading' },
      caseLabel('CLOSURE AUDIT', 'RE-FILED WITHIN 30 DAYS'),
      h('h1', { id: 'title' }, 'Trace the complaints that returned after closure.'),
      h(
        'p',
        { class: 'lede' },
        `${all.length} closed records were followed by a same-citizen, same-issue, same-ward filing within 30 days. Treat each link as a review candidate, then inspect both records.`,
      ),
    ),
    h(
      'dl',
      { class: 'stats closure-stats' },
      stat(
        'Re-filed closed records',
        all.length,
        'Each row links the original ticket to its later filing.',
        'Review queue',
      ),
      stat(
        'Share of closed tickets',
        pct(analysis.summary.false_closure_rate),
        `${analysis.summary.closed} closed records in the snapshot`,
      ),
      stat(
        'Categories represented',
        new Set(all.map((row) => row.category)).size,
        'Distinct issue categories in this review queue.',
      ),
    ),
    h(
      'div',
      { class: 'filter-panel' },
      h(
        'div',
        { class: 'filter-panel-intro' },
        h('span', { class: 'eyebrow' }, 'Review controls'),
        h('p', {}, 'Narrow by category or ward, then export the current set.'),
      ),
      h(
        'div',
        { class: 'filters' },
        h('label', { for: 'cat' }, 'Category'),
        select,
        h('label', { for: 'ward' }, 'Ward'),
        wardSelect,
        h(
          'button',
          {
            class: 'btn btn-quiet small',
            type: 'button',
            onclick: () => {
              select.value = '';
              wardSelect.value = '';
              show();
            },
          },
          'Reset',
        ),
        h(
          'button',
          {
            class: 'btn small',
            type: 'button',
            onclick: exportCsv,
            'aria-label': 'Download the filtered false closure records as CSV',
          },
          'Download CSV',
        ),
      ),
    ),
    count,
    host,
  );
}
