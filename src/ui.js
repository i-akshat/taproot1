import { h } from './lib/dom.js';
import { langTag, dateOnly, pct } from './lib/format.js';
import { analysis, loadComplaints } from './lib/data.js';

export const idButton = (id) =>
  h('button', { class: 'id', type: 'button', 'aria-label': `Open complaint ${id}`, onclick: () => openComplaint(id) }, id);

export const caseLabel = (section, status = 'RECURRING AUDIT') =>
  h('p', { class: 'case' }, h('span', { class: 'folder' }, `CASE FILE: TRP-01 / ${section}`), h('span', { class: 'chip' }, status));

export function dataTable(caption, headers, rows) {
  rows.forEach((tr, i) => tr.style.setProperty('--row-delay', `${Math.min(i, 12) * 18}ms`));
  const table = h(
    'table',
    {},
    h('caption', {}, caption),
    h('thead', {}, h('tr', {}, headers.map((t) => h('th', { scope: 'col', class: `${t.num ? 'num ' : ''}${t.cls ?? ''}`.trim() }, t.label)))),
    h('tbody', {}, rows),
  );
  return h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': caption }, table);
}

export const cell = (content, num = false, cls = '') => h('td', { class: `${num ? 'num ' : ''}${cls}`.trim() }, content);

export const stat = (label, value, note, flag) =>
  h('div', { class: 'stat' }, h('dt', {}, label), h('dd', {}, h('span', { class: flag ? 'big alert' : 'big' }, h('span', { 'aria-hidden': 'true', 'data-count': String(value) }, value), h('span', { class: 'sr' }, value)), flag && h('span', { class: 'chip' }, flag)), h('dd', { class: 'note' }, note));

export const empty = (text, tag = 'NO DATA') => h('div', { class: 'empty' }, h('span', { class: 'chip' }, tag), h('p', {}, text));

const dialog = () => document.getElementById('complaint');

// Closed-then-re-filed links, so an officer can walk a chain of tickets. The list is sorted fastest first; the first match wins.
const refiledAs = new Map();
const refilingOf = new Map();
for (const r of analysis.false_closures) {
  if (!refiledAs.has(r.id)) refiledAs.set(r.id, r.refiled_by);
  if (!refilingOf.has(r.refiled_by)) refilingOf.set(r.refiled_by, r.id);
}

let activeComplaintRequest = 0;

export async function openComplaint(id) {
  const box = dialog();
  const request = ++activeComplaintRequest;
  const header = h('div', { class: 'dhead' }, h('h2', { id: 'complaint-title' }, id), h('button', { class: 'btn small', type: 'button', autofocus: true, onclick: () => box.close() }, 'Close'));
  const content = h('div', { class: 'dialog-content' }, h('p', { class: 'loading-status', role: 'status' }, 'Loading complaint record…'));
  content.setAttribute('aria-busy', 'true');
  box.replaceChildren(header, content);
  if (!box.open) box.showModal();
  header.querySelector('button').focus();

  let complaint;
  try {
    complaint = (await loadComplaints()).get(id);
  } catch {
    if (request !== activeComplaintRequest) return;
    content.removeAttribute('aria-busy');
    content.replaceChildren(
      empty('The complaint record could not be loaded. Try again.', 'LOAD ERROR'),
      h('button', { class: 'btn small', type: 'button', onclick: () => openComplaint(id) }, 'Try again'),
    );
    return;
  }

  if (request !== activeComplaintRequest) return;
  content.removeAttribute('aria-busy');
  if (!complaint) {
    content.replaceChildren(empty('No complaint with ID ' + id + ' exists in this dataset.'));
    return;
  }

  const filed = typeof complaint.filed_at === 'string' ? complaint.filed_at.replace('T', ' ') : 'n/a';
  const text = String(complaint.text ?? '');
  const fields = [
    ['Filed', filed],
    ['Channel', complaint.channel],
    ['Ward', complaint.ward],
    ['Category', complaint.category],
    ['Department filed', complaint.dept_filed],
    ['Status', complaint.status],
    ['Closed', dateOnly(complaint.closed_at)],
    ['Closure remark', complaint.closure_remark ?? 'none'],
    ['Transfers', complaint.transfers],
    refiledAs.has(id) && ['Closed, then re-filed as', idButton(refiledAs.get(id))],
    refilingOf.has(id) && ['Re-filing of closed ticket', idButton(refilingOf.get(id))],
  ].filter(Boolean);
  content.replaceChildren(
    h('blockquote', { lang: langTag(text, complaint.language) }, text),
    h('dl', { class: 'fields' }, fields.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
  );
}

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  node.append(...kids.filter((k) => k != null));
  return node;
};

/** Hand-written SVG bars: repeat rate by month. The table below it is the text alternative. */
export function monthlyChart(rows) {
  const w = 320, plot = 80, top = 22, step = w / rows.length;
  const max = Math.max(...rows.map((m) => m.repeat_rate), 0.01);
  const label = `Repeat rate by month: ${rows.map((m) => `${m.month} ${pct(m.repeat_rate)}`).join(', ')}`;
  const bars = rows.map((m, i) => {
    const height = Math.max((m.repeat_rate / max) * plot, 1);
    const x = i * step + step * 0.2;
    return svg('g', {},
      svg('rect', { class: 'chart-bar', x, y: top + plot - height, width: step * 0.6, height }),
      svg('text', { class: 'chart-val', x: x + step * 0.3, y: top + plot - height - 5, 'text-anchor': 'middle' }, pct(m.repeat_rate)),
      svg('text', { class: 'chart-lab', x: x + step * 0.3, y: top + plot + 14, 'text-anchor': 'middle' }, m.month));
  });
  return svg('svg', { class: 'chart', viewBox: `0 0 ${w} ${top + plot + 20}`, role: 'img', 'aria-label': label },
    svg('line', { class: 'chart-axis', x1: 0, x2: w, y1: top + plot, y2: top + plot }), ...bars);
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export { calm };

/** Count headline numbers up from zero. The real value is always in the visually hidden text beside it. */
export function countUp(root) {
  if (calm()) return;
  root.querySelectorAll('[data-count]').forEach((el) => {
    const target = el.dataset.count;
    const match = /^([\d.]+)(.*)$/.exec(target);
    if (!match) return;
    const end = parseFloat(match[1]);
    const decimals = (match[1].split('.')[1] ?? '').length;
    const began = performance.now();
    el.textContent = `${(0).toFixed(decimals)}${match[2]}`;
    const tick = (now) => {
      const t = Math.min((now - began) / 800, 1);
      el.textContent = t < 1 ? `${(end * (1 - (1 - t) ** 3)).toFixed(decimals)}${match[2]}` : target;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
