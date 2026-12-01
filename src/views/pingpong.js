import { h } from '../lib/dom.js';
import { downloadCsv, toCsv } from '../lib/csv.js';
import { analysis } from '../lib/data.js';
import { pct } from '../lib/format.js';
import { caseLabel, cell, dataTable, empty, idButton, stat } from '../ui.js';

const TRANSFER_HEADERS = [
  { label: 'Ticket' },
  { label: 'Category' },
  { label: 'Ward', num: true },
  { label: 'Department filed' },
  { label: 'Transfers', num: true },
  { label: 'Days', num: true },
  { label: 'Status' },
];

export function pingPongView() {
  const { ping_pong: pp } = analysis.summary;
  const cases = analysis.ping_pong_cases;
  const averageTransfers = cases.length
    ? (cases.reduce((sum, item) => sum + item.transfers, 0) / cases.length).toFixed(1)
    : '0.0';
  const maxTransfers = cases.reduce((max, item) => Math.max(max, item.transfers), 0);
  const [topCategory = 'No cases', topCategoryCount = 0] =
    Object.entries(pp.by_category).sort((a, b) => b[1] - a[1])[0] ?? [];
  const categorySelect = h(
    'select',
    { id: 'transfer-category', onchange: show },
    h('option', { value: '' }, 'All categories'),
    [...new Set(cases.map((item) => item.category))]
      .sort()
      .map((category) => h('option', { value: category }, category)),
  );
  const wardSelect = h(
    'select',
    { id: 'transfer-ward', onchange: show },
    h('option', { value: '' }, 'All wards'),
    [...new Set(cases.map((item) => item.ward))]
      .sort((a, b) => a - b)
      .map((ward) => h('option', { value: ward }, `Ward ${ward}`)),
  );
  const host = h('div', {});
  const status = h('p', { class: 'filter-summary', role: 'status', 'aria-live': 'polite' });
  let shown = cases;

  function show() {
    const category = categorySelect.value;
    const ward = wardSelect.value;
    shown = cases
      .filter(
        (item) =>
          (!category || item.category === category) && (!ward || String(item.ward) === ward),
      )
      .sort((a, b) => b.transfers - a.transfers || b.days - a.days || a.id.localeCompare(b.id));
    status.textContent = `Showing ${shown.length} of ${cases.length} tickets with three or more transfers.`;
    host.replaceChildren(
      shown.length
        ? dataTable(
            'Tickets with three or more transfers, highest count first',
            TRANSFER_HEADERS,
            shown.map((item) =>
              h(
                'tr',
                {},
                cell(idButton(item.id)),
                cell(item.category),
                cell(item.ward, true),
                cell(item.dept_filed),
                cell(item.transfers, true),
                cell(item.days.toFixed(1), true),
                cell(item.status === 'open' ? 'Open · days so far' : 'Closed'),
              ),
            ),
          )
        : empty(
            'No transfer records match these filters. Reset one or both selections to see the full review queue.',
            'NO MATCHES',
          ),
    );
  }

  const exportCsv = () =>
    downloadCsv(
      'taproot-transfer-audit.csv',
      toCsv(
        [
          'Ticket',
          'Category',
          'Ward',
          'Department filed',
          'Transfers',
          'Days open or total',
          'Status',
        ],
        shown.map((item) => [
          item.id,
          item.category,
          item.ward,
          item.dept_filed,
          item.transfers,
          item.days.toFixed(1),
          item.status,
        ]),
      ),
    );

  show();
  return h(
    'section',
    { 'aria-labelledby': 'title', class: 'pingpong-page' },
    h(
      'div',
      { class: 'page-heading' },
      caseLabel('HANDOFF AUDIT', '3 OR MORE TRANSFERS'),
      h('h1', { id: 'title' }, 'Follow the complaints passed between desks.'),
      h(
        'p',
        { class: 'lede' },
        'Trace each ticket that changed hands at least three times. Filter to a category or ward, then inspect the record before deciding whether ownership actually broke down.',
      ),
    ),
    h(
      'dl',
      { class: 'stats handoff-stats' },
      stat(
        'Tickets with repeated handoffs',
        pp.bounced,
        `${pct(pp.share)} of all complaints had at least three transfers`,
        'Review queue',
      ),
      stat('Average handoffs', averageTransfers, 'Among the tickets in this audit.'),
      stat('Most handoffs', maxTransfers, 'Maximum transfer count in this review queue.'),
      stat('Largest category', topCategory, `${topCategoryCount} of ${pp.bounced} transfer cases`),
    ),
    h(
      'div',
      { class: 'filter-panel' },
      h(
        'div',
        { class: 'filter-panel-intro' },
        h('span', { class: 'eyebrow' }, 'Trace the route'),
        h('p', {}, 'Narrow by category or ward, or export the filtered ticket list.'),
      ),
      h(
        'div',
        { class: 'filters' },
        h('label', { for: 'transfer-category' }, 'Category'),
        categorySelect,
        h('label', { for: 'transfer-ward' }, 'Ward'),
        wardSelect,
        h(
          'button',
          {
            class: 'btn btn-quiet small',
            type: 'button',
            onclick: () => {
              categorySelect.value = '';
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
            'aria-label': 'Download filtered handoff tickets as CSV',
          },
          'Download CSV',
        ),
      ),
    ),
    status,
    h(
      'div',
      { class: 'table-intro' },
      h('span', { class: 'eyebrow' }, 'Case files'),
      h('p', {}, 'Highest transfer count first · select a ticket to inspect its record.'),
    ),
    host,
  );
}
