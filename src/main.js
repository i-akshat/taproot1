import './style.css';
import { h } from './lib/dom.js';
import { analysis } from './lib/data.js';
import { clustersView } from './views/clusters.js';
import { clusterView } from './views/cluster.js';
import { patternsView } from './views/patterns.js';
import { closuresView } from './views/closures.js';
import { pingPongView } from './views/pingpong.js';
import { methodView } from './views/method.js';
import { caseLabel, countUp, openComplaint } from './ui.js';
import { hydrateReturnStrips } from './lib/return-strip.js';
import { setupComplaintSearch } from './search.js';
import { setupAppExperience } from './pwa.js';

const routes = {
  '': clustersView,
  patterns: patternsView,
  closures: closuresView,
  pingpong: pingPongView,
  method: methodView,
  cluster: clusterView,
};
const main = document.getElementById('main');
const app = document.getElementById('app');
const splash = document.getElementById('splash');
const enterButton = document.getElementById('enter');
const bootStatus = document.getElementById('splash-status');
const bootProgress = document.getElementById('boot-progress');
const bootPercent = document.getElementById('boot-percent');
const bootStages = [...document.querySelectorAll('[data-boot-stage]')];
const bootCaseCount = document.getElementById('boot-case-count');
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
          h(
            'p',
            { class: 'lede' },
            'The address may be out of date. Return to the recurring clusters to continue.',
          ),
          h('a', { href: '#/' }, 'Back to recurring clusters'),
        );
  } catch (error) {
    // One broken view must never leave a blank screen: say what happened and offer a way out.
    console.error(error);
    page = h(
      'section',
      {},
      caseLabel('ERROR', 'DISPLAY ERROR'),
      h('h1', {}, 'This page could not be shown'),
      h(
        'p',
        { class: 'lede' },
        'Something in the data for this view is malformed. The other pages still work.',
      ),
      h('a', { href: '#/' }, 'Back to clusters'),
    );
  }
  main.replaceChildren(page);
  const hydration = hydrateReturnStrips(main);
  if (!app.hidden) {
    countUp(main);
    watchForReveals();
  }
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
  return hydration;
}

function setBootStage(completed, message, ready = false) {
  const progress = Math.round((completed / bootStages.length) * 100);
  bootProgress.value = progress;
  bootProgress.setAttribute('aria-valuenow', String(progress));
  bootPercent.textContent = `${progress}%`;
  bootStatus.textContent = message;
  splash.classList.toggle('is-ready', ready);
  splash.classList.toggle('is-degraded', ready && completed < bootStages.length);
  bootStages.forEach((item, index) => {
    item.classList.toggle('is-complete', index < completed);
    item.classList.toggle('is-active', index === completed && completed < bootStages.length);
  });
}

async function startWorkspace() {
  splash.focus({ preventScroll: true });
  setBootStage(1, 'Analysis snapshot ready. Opening the district intelligence desk…');
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const hydration = render();
  setBootStage(
    2,
    main.querySelector('[data-return-cluster]')
      ? 'Tracing complaint returns to their earlier closures…'
      : 'Preparing the selected case-review tools…',
  );
  const timelineReady = await hydration;
  bootCaseCount.textContent = `${analysis.meta.complaints} synthetic case files`;
  setBootStage(
    timelineReady ? 3 : 2,
    timelineReady
      ? `${analysis.meta.complaints} case files and ${analysis.clusters.length} clusters are ready.`
      : 'Complaint timelines did not load. Open the computed evidence and try the records again later.',
    true,
  );
  enterButton.disabled = false;
  enterButton.firstChild.nodeValue = timelineReady
    ? 'Enter the workspace '
    : 'Open computed evidence ';
  enterButton.focus({ preventScroll: true });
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
document.querySelector('#environment-status span:last-child').textContent =
  `Synthetic · ${analysis.meta.complaints} cases · through ${analysis.meta.window.end}`;
document.getElementById('sidebar-snapshot').textContent =
  `${analysis.meta.complaints} cases · ${analysis.meta.window.start} — ${analysis.meta.window.end}`;

setupComplaintSearch(openComplaint);
setupAppExperience();

enterButton.addEventListener('click', () => {
  if (enterButton.disabled) return;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  enterButton.disabled = true;
  app.hidden = false;
  app.inert = false;
  app.removeAttribute('aria-hidden');
  app.classList.add('is-entering');
  countUp(main);
  splash.classList.add('is-leaving');

  let didFinishOpening = false;
  const finishOpening = () => {
    if (didFinishOpening) return;
    didFinishOpening = true;
    splash.hidden = true;
    if (reduceMotion) app.classList.remove('is-entering');
    else setTimeout(() => app.classList.remove('is-entering'), 680);
    main.focus({ preventScroll: true });
    watchForReveals();
  };
  if (reduceMotion) finishOpening();
  else {
    splash.addEventListener(
      'animationend',
      (event) => {
        if (event.target === splash) finishOpening();
      },
      { once: true },
    );
    setTimeout(finishOpening, 720);
  }
});

let revealObserver;
function watchForReveals() {
  if (!('IntersectionObserver' in window)) return;
  revealObserver?.disconnect();
  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
  );
  main
    .querySelectorAll(
      '.scroll, .stats, .return-register, .action-panel, .diagnosis-card, .pattern-insights, .brief-row, .method-alignment, .chart',
    )
    .forEach((item) => {
      item.classList.add('motion-reveal');
      revealObserver.observe(item);
    });
}

startWorkspace();
