import { h } from '../lib/dom.js';
import { analysis } from '../lib/data.js';
import { pct } from '../lib/format.js';
import { caseLabel, cell, dataTable, idButton, stat } from '../ui.js';

export function pingPongView() {
  const { ping_pong: pp } = analysis.summary;
  const cases = analysis.ping_pong_cases;
  const averageTransfers = cases.length ? (cases.reduce((sum, item) => sum + item.transfers, 0) / cases.length).toFixed(1) : '0.0';
  const maxTransfers = cases.reduce((max, item) => Math.max(max, item.transfers), 0);
  return h('section', { 'aria-labelledby': 'title', class: 'pingpong-page' },
    h('div', { class: 'page-heading' },
      caseLabel('TRANSFER AUDIT', '3 OR MORE TRANSFERS'),
      h('h1', { id: 'title' }, 'Follow the complaints passed between desks.'),
      h('p', { class: 'lede' }, 'These tickets changed hands at least three times. The table preserves each case so a reviewer can trace where ownership may have broken down.'),
    ),
    h('dl', { class: 'stats' },
      stat('Bounced complaints', pp.bounced, `${pct(pp.share)} of all complaints had 3 or more transfers`, 'TRANSFER AUDIT'),
      stat('Average handoffs', averageTransfers, 'among the complaints in this list'),
      stat('Most handoffs', maxTransfers, 'on a single complaint'),
    ),
    h('div', { class: 'table-intro' }, h('span', { class: 'eyebrow' }, 'CASE FILES'), h('p', {}, 'Most transfers first · select a ticket ID to open its record.')),
    dataTable('Tickets with 3 or more transfers, most transfers first', [
      { label: 'Ticket' }, { label: 'Category' }, { label: 'Ward', num: true }, { label: 'Department filed' }, { label: 'Transfers', num: true }, { label: 'Days', num: true }, { label: 'Status' },
    ], cases.map((c) => h('tr', {}, cell(idButton(c.id)), cell(c.category), cell(c.ward, true), cell(c.dept_filed), cell(c.transfers, true), cell(c.days.toFixed(1), true), cell(c.status === 'open' ? 'open (days so far)' : 'closed')))),
  );
}
