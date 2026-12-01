import { analysis, loadComplaints } from './data.js';

const SVG = 'http://www.w3.org/2000/svg';
const INDIA_OFFSET = 330 * 60 * 1000;
let returnAnimationPlayed = false;

function element(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  node.append(
    ...children
      .flat(Infinity)
      .filter((child) => child != null && child !== false)
      .map((child) => (child instanceof Node ? child : document.createTextNode(String(child)))),
  );
  return node;
}

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value != null) node.setAttribute(key, String(value));
  }
  node.append(...children.filter(Boolean));
  return node;
}

function monthBounds(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  return {
    start: Date.UTC(year, monthNumber - 1, 1) - INDIA_OFFSET,
    end: Date.UTC(year, monthNumber, 1) - INDIA_OFFSET,
  };
}

function monthLabel(month) {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  return new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, monthNumber - 1, 15)),
  );
}

function filedInCluster(cluster, complaint) {
  return (
    complaint.category === cluster.category &&
    (cluster.ward == null || complaint.ward === cluster.ward)
  );
}

function svgText(text, x, y, cls, anchor = 'start') {
  return svg('text', { x, y, class: cls, 'text-anchor': anchor }, document.createTextNode(text));
}

function makeChart(cluster, records, month) {
  const months = cluster.monthly.map((item) => item.month);
  const first = months[0];
  const last = months[months.length - 1];
  const fullRange = { start: monthBounds(first).start, end: monthBounds(last).end };
  const range = month === 'all' ? fullRange : monthBounds(month);
  const width = 1000;
  const height = 224;
  const left = 166;
  const right = 986;
  const baseline = 72;
  const scale = (time) =>
    left +
    Math.max(0, Math.min(1, (time - range.start) / (range.end - range.start))) * (right - left);
  const visibleRecords = records.filter((record) => {
    const filed = Date.parse(record.filed_at);
    return filed >= range.start && filed < range.end;
  });
  const visibleIds = new Set(visibleRecords.map((record) => record.id));
  const returns = analysis.false_closures.filter((item) => visibleIds.has(item.refiled_by));
  const returnedIds = new Set(returns.map((item) => item.refiled_by));
  const rowById = new Map(records.map((record) => [record.id, record]));
  const selectedPairs = cluster.pairs.filter((pair) => {
    const refiling = rowById.get(pair.refiled);
    return refiling && visibleIds.has(refiling.id);
  });
  const monthTicks = months.filter((item) => {
    if (month === 'all') return true;
    return item === month;
  });
  const children = [
    svg('title', {}, document.createTextNode(`Repeat complaint timeline for ${cluster.label}`)),
    svg(
      'desc',
      {},
      document.createTextNode(
        `${visibleRecords.length} synthetic complaints filed in ${month === 'all' ? 'the full analysis period' : monthLabel(month)}. ${returns.length} were re-filings of a previously closed complaint. ${selectedPairs.length} cited return links are drawn.`,
      ),
    ),
  ];

  for (const item of monthTicks) {
    const boundary = monthBounds(item).start;
    const x = scale(boundary);
    children.push(
      svg('line', { class: 'return-month-rule', x1: x, y1: 37, x2: x, y2: 174 }),
      svgText(monthLabel(item), x + 4, 25, 'return-month-label'),
    );
  }
  children.push(
    svg('line', { class: 'return-axis', x1: left, y1: baseline, x2: right, y2: baseline }),
    svgText('Filed', 12, baseline + 3, 'return-row-label'),
    svgText('Closed → re-filed', 12, 112, 'return-row-label'),
  );

  selectedPairs.forEach((pair, index) => {
    const closed = rowById.get(pair.closed);
    const refiled = rowById.get(pair.refiled);
    if (!closed || !refiled) return;
    const closedAt = Date.parse(closed.closed_at ?? closed.filed_at);
    const filedAgainAt = Date.parse(refiled.filed_at);
    const crossesRange = closedAt < range.start;
    const startX = scale(closedAt);
    const endX = scale(filedAgainAt);
    const laneY = 99 + (index % 7) * 9;
    children.push(
      svg('path', {
        class: `return-hook${crossesRange ? ' return-hook-earlier' : ''}`,
        d: `M ${startX} ${baseline} C ${startX} ${laneY}, ${endX} ${laneY}, ${endX} ${baseline}`,
        pathLength: 1,
        'data-return-link': `${pair.closed}:${pair.refiled}`,
      }),
    );
  });

  visibleRecords.forEach((record) => {
    const x = scale(Date.parse(record.filed_at));
    const label = `${record.id}, filed ${record.filed_at.slice(0, 10)}, ${record.status === 'open' ? 'open' : returnedIds.has(record.id) ? 're-filed after closure' : 'closed'}`;
    const mark = svg(
      'g',
      {
        class: `return-mark${record.status === 'open' ? ' is-open' : ''}${returnedIds.has(record.id) ? ' is-returned' : ''}`,
        role: 'button',
        tabindex: '0',
        'aria-haspopup': 'dialog',
        'aria-controls': 'complaint',
        'aria-label': `${label}. Open complaint record.`,
        'data-complaint-id': record.id,
      },
      svg('title', {}, document.createTextNode(label)),
      record.status === 'open'
        ? svg('circle', { cx: x, cy: baseline, r: 4 })
        : svg('line', { x1: x, y1: baseline - 6, x2: x, y2: baseline + 6 }),
    );
    children.push(mark);
  });

  return {
    svg: svg(
      'svg',
      {
        class: 'return-chart',
        viewBox: `0 0 ${width} ${height}`,
        role: 'group',
        'aria-label': `Timeline of ${cluster.label}`,
      },
      ...children,
    ),
    visibleRecords,
    returns,
    selectedPairs,
    crossRangePairs: selectedPairs.filter((pair) => {
      const closed = rowById.get(pair.closed);
      return closed && Date.parse(closed.closed_at ?? closed.filed_at) < range.start;
    }).length,
  };
}

export function returnStrip(cluster, { compact = false } = {}) {
  const root = element('div', {
    class: `return-strip-card${compact ? ' is-compact' : ''}`,
    'data-return-cluster': cluster.id,
  });
  if (!compact) {
    const label = element(
      'label',
      { class: 'return-month-control', for: `return-month-${cluster.id}` },
      element('span', {}, 'Filed in'),
      element(
        'select',
        { id: `return-month-${cluster.id}`, 'data-return-month': true },
        element('option', { value: 'all' }, 'All months'),
        cluster.monthly.map((item) =>
          element('option', { value: item.month }, monthLabel(item.month)),
        ),
      ),
    );
    root.append(label);
  }
  root.append(
    element(
      'figure',
      { class: 'return-figure' },
      element(
        'div',
        {
          class: 'return-visual',
          'aria-busy': 'true',
          role: 'region',
          tabindex: '0',
          'aria-label': `Complaint return timeline for ${cluster.label}`,
        },
        element(
          'p',
          { class: 'return-loading', role: 'status' },
          'Preparing the complaint timeline…',
        ),
      ),
      element(
        'figcaption',
        { class: 'return-legend' },
        element('span', { class: 'legend-filed' }, 'Filed ticket'),
        element('span', { class: 'legend-open' }, 'Still open'),
        element('span', { class: 'legend-returned' }, 'Re-filed after closure'),
        element('span', { class: 'legend-hook' }, 'Selected return link'),
      ),
    ),
    element(
      'p',
      { class: 'return-summary', role: 'status', 'aria-live': 'polite' },
      'Loading synthetic complaint records.',
    ),
  );
  return root;
}

export async function hydrateReturnStrips(container) {
  const roots = [...container.querySelectorAll('[data-return-cluster]')];
  if (!roots.length) return true;
  try {
    const index = await loadComplaints();
    const animate =
      !returnAnimationPlayed && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animate) roots.forEach((root) => root.classList.add('play-return-hooks'));
    for (const root of roots) {
      if (!root.isConnected) continue;
      const cluster = analysis.clusters.find((item) => item.id === root.dataset.returnCluster);
      if (!cluster) continue;
      const records = [...index.values()].filter((record) => filedInCluster(cluster, record));
      const visual = root.querySelector('.return-visual');
      const summary = root.querySelector('.return-summary');
      const select = root.querySelector('[data-return-month]');
      const update = () => {
        const chart = makeChart(cluster, records, select?.value ?? 'all');
        visual.removeAttribute('aria-busy');
        visual.replaceChildren(chart.svg);
        const period =
          select?.value && select.value !== 'all'
            ? monthLabel(select.value)
            : 'the full analysis period';
        const boundaryNote = chart.crossRangePairs
          ? ` ${chart.crossRangePairs} selected links begin before ${period} and start at its left edge.`
          : '';
        summary.textContent = `${chart.visibleRecords.length} synthetic complaints filed in ${period}; ${chart.returns.length} re-filings marked and ${chart.selectedPairs.length} cited links shown.${boundaryNote}`;
      };
      select?.addEventListener('change', update);
      update();
    }
    returnAnimationPlayed = true;
    if (animate)
      setTimeout(() => roots.forEach((root) => root.classList.remove('play-return-hooks')), 720);
    return true;
  } catch {
    for (const root of roots) {
      if (!root.isConnected) continue;
      root
        .querySelector('.return-visual')
        ?.replaceChildren(
          element(
            'p',
            { class: 'return-loading', role: 'status' },
            'The complaint timeline could not load. The computed cluster evidence and linked records remain available below.',
          ),
        );
      const summary = root.querySelector('.return-summary');
      if (summary)
        summary.textContent = 'Timeline unavailable; the evidence tables remain available.';
    }
    return false;
  }
}
