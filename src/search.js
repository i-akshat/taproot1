import { analysis, loadComplaints } from './lib/data.js';
import { h } from './lib/dom.js';

const MIN_QUERY_LENGTH = 2;
const RESULT_LIMIT = 8;

function normalize(value) {
  return String(value ?? '').normalize('NFKC').toLocaleLowerCase();
}

function searchFields(complaint) {
  return [
    complaint.id,
    complaint.citizen_id,
    complaint.text,
    complaint.category,
    'Ward ' + complaint.ward,
    complaint.dept_filed,
    complaint.status,
    complaint.channel,
    complaint.filed_at,
    complaint.closed_at,
    complaint.closure_remark,
  ].map(normalize);
}

function score(complaint, query, terms) {
  const fields = searchFields(complaint);
  if (!terms.every((term) => fields.some((field) => field.includes(term)))) return -1;

  const id = normalize(complaint.id);
  let result = id === query ? 10000 : id.startsWith(query) ? 5000 : id.includes(query) ? 3000 : 0;
  for (const term of terms) {
    const index = fields.findIndex((field) => field.includes(term));
    result += Math.max(1, 100 - index * 5);
  }
  return result;
}

function resultItem(complaint, openComplaint, dialog) {
  const details = [
    complaint.category,
    'Ward ' + complaint.ward,
    complaint.dept_filed,
    typeof complaint.filed_at === 'string' ? complaint.filed_at.slice(0, 10) : '',
  ].filter(Boolean);

  return h(
    'li',
    {},
    h(
      'button',
      {
        class: 'search-result',
        type: 'button',
        onclick: () => {
          dialog.close();
          openComplaint(complaint.id);
        },
      },
      h(
        'span',
        { class: 'search-result-head' },
        h('strong', { class: 'mono' }, complaint.id),
        h('span', { class: 'chip' }, String(complaint.status ?? 'unknown').toUpperCase()),
      ),
      h('span', { class: 'search-result-meta' }, details.join(' · ')),
      h('span', { class: 'search-result-text' }, complaint.text),
    ),
  );
}

export function setupComplaintSearch(openComplaint) {
  const dialog = document.getElementById('search-dialog');
  const trigger = document.getElementById('search-trigger');
  const close = document.getElementById('search-close');
  const input = document.getElementById('complaint-search');
  const status = document.getElementById('search-status');
  const results = document.getElementById('search-results');
  let generation = 0;
  let timer;
  const prompt = 'Type at least 2 characters to search the ' + analysis.meta.complaints + ' synthetic complaint records.';
  status.textContent = prompt;

  function openSearch() {
    if (document.getElementById('app').hidden) return;
    if (!dialog.open) dialog.showModal();
    input.focus();
  }

  async function updateResults(request) {
    const query = normalize(input.value).trim();
    const terms = query.split(/\s+/).filter(Boolean);
    if (query.length < MIN_QUERY_LENGTH) {
      status.textContent = prompt;
      results.replaceChildren();
      return;
    }

    status.textContent = 'Searching complaint records…';
    results.replaceChildren();
    try {
      const complaints = await loadComplaints();
      if (request !== generation) return;
      const matches = [...complaints.values()]
        .map((complaint) => ({ complaint, score: score(complaint, query, terms) }))
        .filter((match) => match.score >= 0)
        .sort(
          (a, b) =>
            b.score - a.score ||
            String(b.complaint.filed_at).localeCompare(String(a.complaint.filed_at)) ||
            String(a.complaint.id).localeCompare(String(b.complaint.id)),
        );

      status.textContent = matches.length
        ? matches.length > RESULT_LIMIT
          ? 'Showing the top ' + RESULT_LIMIT + ' of ' + matches.length + ' matching complaints.'
          : matches.length + ' matching complaint' + (matches.length === 1 ? '' : 's') + '.'
        : 'No complaints match that search.';
      results.replaceChildren(
        ...matches.slice(0, RESULT_LIMIT).map(({ complaint }) => resultItem(complaint, openComplaint, dialog)),
      );
    } catch {
      if (request !== generation) return;
      status.textContent = 'Complaint records could not be loaded. Clear the search and try again.';
    }
  }

  trigger.addEventListener('click', openSearch);
  close.addEventListener('click', () => dialog.close());
  input.addEventListener('input', () => {
    const request = ++generation;
    clearTimeout(timer);
    timer = setTimeout(() => updateResults(request), 120);
  });
  document.addEventListener('keydown', (event) => {
    const target = event.target;
    const typing = target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]');
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k' && !typing) {
      event.preventDefault();
      openSearch();
    }
  });
}
