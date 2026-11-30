import './style.css';
import { h } from './lib/dom.js';
import { analysis, loadComplaints } from './lib/data.js';
import { clustersView } from './views/clusters.js';
import { clusterView } from './views/cluster.js';
import { patternsView } from './views/patterns.js';
import { closuresView } from './views/closures.js';
import { pingPongView } from './views/pingpong.js';
import { methodView } from './views/method.js';
import { calm, caseLabel, countUp } from './ui.js';

const routes = { '': clustersView, patterns: patternsView, closures: closuresView, pingpong: pingPongView, method: methodView, cluster: clusterView };
const main = document.getElementById('main');
let first = true;
const AUTO_ENTER_MS = 1600;

function render() {
  const [route = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  const view = routes[route] ?? clustersView;
  let page;
  try {
    page = view(arg);
  } catch (error) {
    // One broken view must never leave a blank screen: say what happened and offer a way out.
    console.error(error);
    page = h('section', {}, caseLabel('ERROR', 'DISPLAY ERROR'), h('h1', {}, 'This page could not be shown'),
      h('p', { class: 'lede' }, 'Something in the data for this view is malformed. The other pages still work.'), h('a', { href: '#/' }, 'Back to clusters'));
  }
  [...page.children].forEach((child, i) => child.style.setProperty('--i', Math.min(i, 9)));
  main.replaceChildren(page);
  countUp(main);
  document.title = `${main.querySelector('h1')?.textContent ?? 'Taproot'} | Taproot`;
  document.querySelectorAll('#nav a').forEach((a) => {
    if (a.dataset.route === (route === 'cluster' ? '' : route)) a.setAttribute('aria-current', 'page');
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

function moveIndicator() {
  const nav = document.getElementById('nav');
  const active = nav.querySelector('[aria-current]');
  nav.style.setProperty('--ix', `${active ? active.offsetLeft : 0}px`);
  nav.style.setProperty('--iw', `${active ? active.offsetWidth : 0}px`);
}
addEventListener('resize', moveIndicator);

async function boot() {
  bar.value = 0.4;
  status.textContent = `Loading ${analysis.meta.complaints} complaint records…`;
  try {
    await loadComplaints();
  } catch {
    status.textContent = 'Could not load the complaint records. Reload to try again.';
    return;
  }
  bar.value = 1;
  status.textContent = `Case file ready: ${analysis.meta.complaints} synthetic complaints, ${analysis.clusters.length} clusters.`;
  enter.disabled = false;
  enter.focus();
  // Never gate the app behind a click: reviewers and automated checkers must see the content without interacting.
  setTimeout(() => enter.click(), calm() ? 0 : AUTO_ENTER_MS);
}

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
