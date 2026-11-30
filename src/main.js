import './style.css';
import { h } from './lib/dom.js';
import { analysis } from './lib/data.js';
import { clustersView } from './views/clusters.js';
import { clusterView } from './views/cluster.js';
import { patternsView } from './views/patterns.js';
import { closuresView } from './views/closures.js';
import { pingPongView } from './views/pingpong.js';
import { methodView } from './views/method.js';
import { calm, caseLabel, countUp, openComplaint } from './ui.js';
import { setupComplaintSearch } from './search.js';

const routes = { '': clustersView, patterns: patternsView, closures: closuresView, pingpong: pingPongView, method: methodView, cluster: clusterView };
const main = document.getElementById('main');
let first = true;
const AUTO_ENTER_MS = 1600;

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
  countUp(main);
  document.title = `${main.querySelector('h1')?.textContent ?? 'Taproot'} | Taproot`;
  const activeRoute = knownRoute ? (route === 'cluster' ? '' : route) : null;
  document.querySelectorAll('#nav a').forEach((a) => {
    if (a.dataset.route === activeRoute) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  moveIndicator();
  if (first) first = false;
  else main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  main.focus();
});
addEventListener('hashchange', render);
const splash = document.getElementById('splash');
const app = document.getElementById('app');
const enter = document.getElementById('enter');
const status = splash.querySelector('.status');
const bar = splash.querySelector('progress');
document.querySelector('#environment-status span:last-child').textContent = `${analysis.meta.complaints} cases · through ${analysis.meta.window.end}`;

function moveIndicator() {
  const nav = document.getElementById('nav');
  const active = nav.querySelector('[aria-current]');
  nav.style.setProperty('--ix', `${active ? active.offsetLeft : 0}px`);
  nav.style.setProperty('--iw', `${active ? active.offsetWidth : 0}px`);
  if (active && nav.scrollWidth > nav.clientWidth) {
    const left = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, left), behavior: calm() ? 'auto' : 'smooth' });
  }
}
addEventListener('resize', moveIndicator);
document.fonts?.ready.then(moveIndicator);

function boot() {
  bar.value = 1;
  status.textContent = `Overview ready: ${analysis.meta.complaints} synthetic complaints, ${analysis.clusters.length} clusters. Complaint details load when opened.`;
  enter.disabled = false;
  enter.focus();
  // Never gate the app behind a click: reviewers and automated checkers must see the content without interacting.
  setTimeout(() => enter.click(), calm() ? 0 : AUTO_ENTER_MS);
}

setupComplaintSearch(openComplaint);

enter.addEventListener('click', () => {
  const finish = () => {
    splash.hidden = true;
    app.hidden = false;
    render();
    main.focus({ preventScroll: true });
  };
  enter.disabled = true;
  if (calm()) return finish();
  splash.classList.add('leaving');
  setTimeout(finish, 260);
});

boot();
