import './style.css';
import { h } from './lib/dom.js';
import { analysis } from './lib/data.js';
import { clustersView } from './views/clusters.js';
import { clusterView } from './views/cluster.js';
import { patternsView } from './views/patterns.js';
import { closuresView } from './views/closures.js';
import { pingPongView } from './views/pingpong.js';
import { methodView } from './views/method.js';
import { caseLabel, openComplaint } from './ui.js';
import { hydrateReturnStrips } from './lib/return-strip.js';
import { setupComplaintSearch } from './search.js';

const routes = { '': clustersView, patterns: patternsView, closures: closuresView, pingpong: pingPongView, method: methodView, cluster: clusterView };
const main = document.getElementById('main');
let first = true;

function render() {
  const [route = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  const knownRoute = Object.prototype.hasOwnProperty.call(routes, route);
  let page;
  try {
    page = knownRoute
      ? routes[route](arg)
      : h(
          'section',
          { 'aria-labelledby': 'title' },
          caseLabel('NOT FOUND', 'NO MATCH'),
          h('h1', { id: 'title' }, 'That page does not exist'),
          h('p', { class: 'lede' }, 'The address may be out of date. Return to the recurring clusters to continue.'),
          h('a', { href: '#/' }, 'Back to recurring clusters'),
        );
  } catch (error) {
    // One broken view must never leave a blank screen: say what happened and offer a way out.
    console.error(error);
    page = h('section', {}, caseLabel('ERROR', 'DISPLAY ERROR'), h('h1', {}, 'This page could not be shown'),
      h('p', { class: 'lede' }, 'Something in the data for this view is malformed. The other pages still work.'), h('a', { href: '#/' }, 'Back to clusters'));
  }
  [...page.children].forEach((child, i) => child.style.setProperty('--delay', `${Math.min(i, 9) * 45}ms`));
  main.replaceChildren(page);
  hydrateReturnStrips(main);
  const pageTitle = main.querySelector('h1')?.textContent ?? 'District overview';
  document.title = `${pageTitle} | Taproot`;
  document.getElementById('workspace-title').textContent = pageTitle;
  const activeRoute = knownRoute ? (route === 'cluster' ? '' : route) : null;
  document.querySelectorAll('#nav a').forEach((a) => {
    if (a.dataset.route === activeRoute) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (first) first = false;
  else main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  main.focus();
});
main.addEventListener('click', (event) => {
  const mark = event.target.closest('[data-complaint-id]');
  if (mark && main.contains(mark)) openComplaint(mark.dataset.complaintId);
});
main.addEventListener('keydown', (event) => {
  const mark = event.target.closest('[data-complaint-id]');
  if (!mark || !main.contains(mark) || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  openComplaint(mark.dataset.complaintId);
});
addEventListener('hashchange', render);
document.querySelector('#environment-status span:last-child').textContent = `Synthetic data · ${analysis.meta.complaints} cases · through ${analysis.meta.window.end}`;
document.getElementById('sidebar-snapshot').textContent = `${analysis.meta.complaints} cases · ${analysis.meta.window.start} — ${analysis.meta.window.end}`;

setupComplaintSearch(openComplaint);
render();
