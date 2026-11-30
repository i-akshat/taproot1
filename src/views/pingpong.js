import { h } from '../lib/dom.js';
import { analysis } from '../lib/data.js';
import { pct } from '../lib/format.js';
import { caseLabel, cell, dataTable, idButton, stat } from '../ui.js';

export function pingPongView() {
  const { ping_pong: pp } = analysis.summary;
  return h('section', { 'aria-labelledby': 'title' },
    caseLabel('PING-PONG', 'TRANSFER AUDIT'),
    h('h1', { id: 'title' }, 'Complaints bounced between departments'),
    h('dl', { class: 'stats' }, stat('Bounced tickets', pp.bounced, `${pct(pp.share)} of all complaints, 3 or more transfers`)),
    dataTable('Tickets with 3 or more transfers, most transfers first', [
      { label: 'Ticket' }, { label: 'Category' }, { label: 'Ward', num: true }, { label: 'Department filed' }, { label: 'Transfers', num: true }, { label: 'Days', num: true }, { label: 'Status' },
    ], analysis.ping_pong_cases.map((c) => h('tr', {}, cell(idButton(c.id)), cell(c.category), cell(c.ward, true), cell(c.dept_filed), cell(c.transfers, true), cell(c.days.toFixed(1), true), cell(c.status === 'open' ? 'open (days so far)' : 'closed')))),
  );
}
