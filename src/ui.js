import { h } from './lib/dom.js';
import { langTag, dateOnly, pct } from './lib/format.js';
import { analysis, loadComplaints } from './lib/data.js';

export const idButton = (id) =>
  h(
    'button',
    {
      class: 'id',
      type: 'button',
      'aria-label': `Open complaint ${id}`,
      onclick: () => openComplaint(id),
    },
    id,
  );

export const caseLabel = (section, status = 'RECURRING AUDIT') =>
  h(
    'p',
    { class: 'case' },
    h('span', { class: 'folder' }, `TRP / ${section}`),
    h('span', { class: 'chip' }, status),
  );

export function dataTable(caption, headers, rows) {
  const body = h('tbody', {}, rows);
  const sortableHeaders = headers.map((header, columnIndex) => {
    const cell = h('th', {
      scope: 'col',
      class: `${header.num ? 'num ' : ''}${header.cls ?? ''}`.trim(),
      'aria-sort': 'none',
    });
    const control = h(
      'button',
      {
        class: 'sort-control',
        type: 'button',
        'aria-label': `Sort ascending by ${header.label}`,
        onclick: () => {
          const ascending = cell.getAttribute('aria-sort') !== 'ascending';
          const direction = ascending ? 'ascending' : 'descending';
          cell
            .closest('tr')
            .querySelectorAll('th')
            .forEach((item) => {
              item.setAttribute('aria-sort', 'none');
              const button = item.querySelector('.sort-control');
              if (button) button.querySelector('.sort-glyph').textContent = '↕';
            });
          cell.setAttribute('aria-sort', direction);
          control.setAttribute(
            'aria-label',
            `Sort ${ascending ? 'descending' : 'ascending'} by ${header.label}`,
          );
          control.querySelector('.sort-glyph').textContent = ascending ? '↑' : '↓';
          const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
          const sorted = [...body.rows].sort((a, b) => {
            const first = a.cells[columnIndex]?.textContent.trim() ?? '';
            const second = b.cells[columnIndex]?.textContent.trim() ?? '';
            if (header.num) {
              const left = Number.parseFloat(first.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)?.[0]);
              const right = Number.parseFloat(
                second.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)?.[0],
              );
              if (Number.isFinite(left) && Number.isFinite(right) && left !== right)
                return (left - right) * (ascending ? 1 : -1);
            }
            return collator.compare(first, second) * (ascending ? 1 : -1);
          });
          body.append(...sorted);
        },
      },
      h('span', {}, header.label),
      h('span', { class: 'sort-glyph', 'aria-hidden': 'true' }, '↕'),
    );
    cell.append(control);
    return cell;
  });
  const table = h(
    'table',
    {},
    h('caption', {}, caption),
    h('thead', {}, h('tr', {}, sortableHeaders)),
    body,
  );
  return h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': caption }, table);
}

export const cell = (content, num = false, cls = '') =>
  h('td', { class: `${num ? 'num ' : ''}${cls}`.trim() }, content);

export const stat = (label, value, note, flag) =>
  h(
    'div',
    { class: 'stat' },
    h('dt', {}, label),
    h(
      'dd',
      {},
      h(
        'span',
        { class: flag ? 'big alert' : 'big' },
        h('span', { 'aria-hidden': 'true', 'data-count': String(value) }, value),
        h('span', { class: 'sr' }, value),
      ),
      flag && h('span', { class: 'chip' }, flag),
    ),
    h('dd', { class: 'note' }, note),
  );

export const empty = (text, tag = 'No data') =>
  h('div', { class: 'empty' }, h('span', { class: 'chip' }, tag), h('p', {}, text));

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
  const header = h(
    'div',
    { class: 'dhead' },
    h(
      'div',
      { class: 'dialog-title-group' },
      h('p', { class: 'dialog-kicker' }, 'Synthetic evidence record'),
      h('h2', { id: 'complaint-title' }, id),
    ),
    h(
      'button',
      { class: 'btn small', type: 'button', autofocus: true, onclick: () => box.close() },
      'Close',
    ),
  );
  const content = h(
    'div',
    { class: 'dialog-content' },
    h('p', { class: 'loading-status', role: 'status' }, 'Loading complaint record…'),
  );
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
      empty('The complaint record could not be loaded. Try again.', 'Load error'),
      h(
        'button',
        { class: 'btn small', type: 'button', onclick: () => openComplaint(id) },
        'Try again',
      ),
    );
    return;
  }

  if (request !== activeComplaintRequest) return;
  content.removeAttribute('aria-busy');
  if (!complaint) {
    content.replaceChildren(empty('No complaint with ID ' + id + ' exists in this dataset.'));
    return;
  }

  const filed =
    typeof complaint.filed_at === 'string' ? complaint.filed_at.replace('T', ' ') : 'n/a';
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
  ].filter(Boolean);
  const chain = [
    refiledAs.has(id) &&
      h(
        'li',
        {},
        h('span', { class: 'record-chain-label' }, 'Closed, then re-filed as'),
        idButton(refiledAs.get(id)),
      ),
    refilingOf.has(id) &&
      h(
        'li',
        {},
        h('span', { class: 'record-chain-label' }, 'Re-filing of closed ticket'),
        idButton(refilingOf.get(id)),
      ),
  ].filter(Boolean);
  content.replaceChildren(
    h(
      'section',
      { class: 'record-statement', 'aria-labelledby': 'record-statement-title' },
      h('p', { class: 'record-section-kicker' }, 'Citizen statement'),
      h('h3', { id: 'record-statement-title' }, 'What was reported'),
      h('blockquote', { lang: langTag(text, complaint.language) }, text),
    ),
    chain.length > 0 &&
      h(
        'section',
        { class: 'record-chain-panel', 'aria-labelledby': 'record-chain-title' },
        h('p', { class: 'record-section-kicker' }, 'Repeat trail'),
        h('h3', { id: 'record-chain-title' }, 'Related complaint records'),
        h('ul', { class: 'record-chain' }, chain),
      ),
    h(
      'section',
      { class: 'record-metadata', 'aria-labelledby': 'record-metadata-title' },
      h('p', { class: 'record-section-kicker' }, 'Record details'),
      h('h3', { id: 'record-metadata-title' }, 'Service and handling'),
      h(
        'dl',
        { class: 'fields record-fields' },
        fields.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]),
      ),
    ),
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
  const w = 320,
    plot = 80,
    top = 22,
    step = w / rows.length;
  const max = Math.max(...rows.map((m) => m.repeat_rate), 0.01);
  const label = `Repeat rate by month: ${rows.map((m) => `${m.month} ${pct(m.repeat_rate)}`).join(', ')}`;
  const bars = rows.map((m, i) => {
    const height = Math.max((m.repeat_rate / max) * plot, 1);
    const x = i * step + step * 0.2;
    return svg(
      'g',
      {},
      svg('rect', { class: 'chart-bar', x, y: top + plot - height, width: step * 0.6, height }),
      svg(
        'text',
        {
          class: 'chart-val',
          x: x + step * 0.3,
          y: top + plot - height - 5,
          'text-anchor': 'middle',
        },
        pct(m.repeat_rate),
      ),
      svg(
        'text',
        { class: 'chart-lab', x: x + step * 0.3, y: top + plot + 14, 'text-anchor': 'middle' },
        m.month,
      ),
    );
  });
  return svg(
    'svg',
    { class: 'chart', viewBox: `0 0 ${w} ${top + plot + 20}`, role: 'img', 'aria-label': label },
    svg('line', { class: 'chart-axis', x1: 0, x2: w, y1: top + plot, y2: top + plot }),
    ...bars,
  );
}

/** Interactive cluster portfolio: exact rates, case volume, and the district benchmark. */
export function clusterAtlas(clusters, districtRate) {
  const maxRate = Math.max(
    0.6,
    Math.ceil(Math.max(...clusters.map((item) => item.repeat_rate)) * 10) / 10,
  );
  const width = 960;
  const left = 252;
  const plotWidth = 540;
  const top = 58;
  const rowHeight = 27;
  const filters = [
    ['all', 'All clusters', () => true],
    [
      'exposure',
      'High exposure',
      (item) => item.complaints >= 40 && item.repeat_rate >= districtRate,
    ],
    ['above', 'Above district rate', (item) => item.repeat_rate >= districtRate],
    ['below', 'Below district rate', (item) => item.repeat_rate < districtRate],
  ];
  const counts = Object.fromEntries(
    filters.map(([key, , matches]) => [key, clusters.filter(matches).length]),
  );
  const status = h('p', { class: 'atlas-status', role: 'status', 'aria-live': 'polite' });
  const plot = h('div', {
    class: 'atlas-scroll',
    tabindex: '0',
    role: 'region',
    'aria-label': 'Scrollable cluster risk chart',
  });
  let activeFilter = 'all';

  function draw() {
    const filter = filters.find(([key]) => key === activeFilter);
    const visible = clusters.filter(filter[2]);
    const height = top + visible.length * rowHeight + 42;
    const rateX = (value) => left + (Math.min(maxRate, value) / maxRate) * plotWidth;
    const chart = svg('svg', {
      class: 'atlas-chart',
      viewBox: `0 0 ${width} ${height}`,
      role: 'group',
      'aria-label': `Clusters by repeat rate compared with the ${(districtRate * 100).toFixed(0)} percent district rate. Select any row to open its evidence.`,
    });
    const axisBottom = top + visible.length * rowHeight;
    const ticks = [0, 0.25, 0.5, 0.75, 1];
    chart.append(
      svg('text', { class: 'atlas-column-label', x: 18, y: 27 }, 'CLUSTER'),
      svg('text', { class: 'atlas-column-label', x: left, y: 27 }, 'REPEAT RATE'),
      svg('text', { class: 'atlas-column-label', x: left + plotWidth + 34, y: 27 }, 'CASE VOLUME'),
    );
    for (const tick of ticks) {
      const value = maxRate * tick;
      const x = rateX(value);
      chart.append(
        svg('line', { class: 'atlas-grid', x1: x, y1: top - 4, x2: x, y2: axisBottom }),
        svg(
          'text',
          { class: 'atlas-tick', x, y: axisBottom + 21, 'text-anchor': 'middle' },
          pct(value),
        ),
      );
    }
    const benchmarkX = rateX(districtRate);
    chart.append(
      svg('line', {
        class: 'atlas-benchmark',
        x1: benchmarkX,
        y1: top - 10,
        x2: benchmarkX,
        y2: axisBottom,
      }),
      svg(
        'text',
        { class: 'atlas-benchmark-label', x: benchmarkX, y: top - 17, 'text-anchor': 'middle' },
        `DISTRICT ${pct(districtRate)}`,
      ),
    );

    const maxVolume = Math.max(...clusters.map((item) => item.complaints), 1);
    visible.forEach((item, index) => {
      const y = top + index * rowHeight + rowHeight / 2;
      const x = rateX(item.repeat_rate);
      const radius = 5 + Math.sqrt(item.complaints / maxVolume) * 6;
      const row = svg('a', {
        class: `atlas-row ${item.repeat_rate >= districtRate ? 'is-above' : 'is-below'}`,
        href: `#/cluster/${item.id}`,
        role: 'link',
        'aria-label': `${item.id}, ${item.label}, ${pct(item.repeat_rate)} repeat rate, ${item.complaints} complaints, ${item.repeats} re-filings. Open evidence.`,
      });
      row.append(
        svg(
          'title',
          {},
          `${item.id} · ${item.label} · ${pct(item.repeat_rate)} repeat rate · ${item.complaints} complaints`,
        ),
        svg('rect', {
          class: 'atlas-row-hit',
          x: 4,
          y: y - 12,
          width: width - 8,
          height: 24,
          rx: 6,
        }),
        svg('text', { class: 'atlas-row-id', x: 17, y: y + 3.5 }, item.id),
        svg('text', { class: 'atlas-row-name', x: 58, y: y + 4 }, item.label),
        svg('line', { class: 'atlas-track', x1: left, y1: y, x2: left + plotWidth, y2: y }),
        svg('line', { class: 'atlas-fill', x1: left, y1: y, x2: x, y2: y }),
        svg('circle', { class: 'atlas-dot', cx: x, cy: y, r: radius }),
        svg(
          'text',
          { class: 'atlas-volume', x: left + plotWidth + 34, y: y + 4 },
          `${item.complaints} cases`,
        ),
      );
      chart.append(row);
    });

    plot.replaceChildren(chart);
    status.textContent = `${visible.length} of ${clusters.length} clusters · ${counts.above} at or above the district repeat rate · larger marks indicate more complaints.`;
  }

  const controls = h(
    'div',
    { class: 'atlas-filters', role: 'group', 'aria-label': 'Filter clusters in the exposure map' },
    ...filters.map(([key, label]) =>
      h(
        'button',
        {
          class: 'atlas-filter',
          type: 'button',
          'aria-pressed': String(key === activeFilter),
          'aria-controls': 'cluster-atlas-plot',
          onclick: (event) => {
            activeFilter = key;
            controls
              .querySelectorAll('button')
              .forEach((button) =>
                button.setAttribute('aria-pressed', String(button === event.currentTarget)),
              );
            draw();
          },
        },
        label,
        h('span', { class: 'atlas-filter-count' }, counts[key]),
      ),
    ),
  );
  plot.id = 'cluster-atlas-plot';
  draw();

  return h(
    'section',
    { class: 'atlas-panel', 'aria-labelledby': 'atlas-title' },
    h(
      'div',
      { class: 'atlas-heading' },
      h(
        'div',
        {},
        h('span', { class: 'eyebrow' }, 'PORTFOLIO INTELLIGENCE'),
        h('h2', { id: 'atlas-title' }, 'Every cluster, on one risk surface'),
        h(
          'p',
          { class: 'atlas-description' },
          'Scan complaint volume against repeat rate. Select any row to inspect its evidence and prevention options.',
        ),
      ),
      h(
        'span',
        { class: 'atlas-benchmark-chip' },
        h('span', { class: 'signal', 'aria-hidden': 'true' }),
        `District baseline ${pct(districtRate)}`,
      ),
    ),
    controls,
    status,
    plot,
    h(
      'div',
      { class: 'atlas-legend' },
      h(
        'span',
        {},
        h('i', { class: 'legend-dot high', 'aria-hidden': 'true' }),
        'At or above district baseline',
      ),
      h(
        'span',
        {},
        h('i', { class: 'legend-dot low', 'aria-hidden': 'true' }),
        'Below district baseline',
      ),
      h('span', { class: 'atlas-size-key' }, 'Mark size reflects complaint volume'),
    ),
  );
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export { calm };

/** Animate numeric figures without delaying their accessible text alternative. */
export function countUp(root) {
  if (calm()) return;
  root.querySelectorAll('[data-count]').forEach((element) => {
    const target = element.dataset.count;
    const match = /^([\d.]+)(.*)$/.exec(target);
    if (!match) return;
    const end = Number.parseFloat(match[1]);
    const decimals = (match[1].split('.')[1] ?? '').length;
    const began = performance.now();
    element.textContent = `${(0).toFixed(decimals)}${match[2]}`;
    const tick = (now) => {
      const progress = Math.min((now - began) / 800, 1);
      element.textContent =
        progress < 1 ? `${(end * (1 - (1 - progress) ** 3)).toFixed(decimals)}${match[2]}` : target;
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
