import { html } from './html.js';
import { api } from './api.js';
import { store } from './store.js';
import { t, errorText } from './i18n.js';
import { icon, logo } from './visuals.js';
import { $ } from './ui.js';
import { empty, skeleton } from './components.js';
import { home } from './views/home.js';
import { partsList, partPage, checkout } from './views/shop.js';
import { orders, orderPage } from './views/orders.js';
import { garage, addCar, carHistory } from './views/garage.js';
import { roadside } from './views/roadside.js';
import { supplier } from './views/supplier.js';

const routes = [
  ['/', home, 'home', 'home'],
  ['/parts', partsList, 'parts', 'list'],
  ['/parts/:id', partPage, 'parts', 'part'],
  ['/order/:offer', checkout, 'parts', 'form'],
  ['/orders', orders, 'orders', 'list'],
  ['/orders/:id', orderPage, 'orders', 'part'],
  ['/garage', garage, 'garage', 'list'],
  ['/garage/add', addCar, 'garage', 'form'],
  ['/garage/:id', carHistory, 'garage', 'form'],
  ['/roadside', roadside, '', 'form'],
  ['/supplier', supplier, '', 'list'],
  // Loaded only when asked for: customers never download it.
  ['/library', async ctx => (await import('./views/library.js')).library(ctx), '', 'list'],
].map(([p, view, tab, shape]) => ({
  view,
  shape,
  tab,
  re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '/?$'),
}));
const tabs = [
  ['home', '/'],
  ['parts', '/parts'],
  ['orders', '/orders'],
  ['garage', '/garage'],
];
let turn = 0,
  leave;

function chrome(tab) {
  const en = store.lang === 'en';
  Object.assign(document.documentElement, { lang: store.lang, dir: en ? 'ltr' : 'rtl' });
  $('.skip').textContent = t.skip;
  const links = withIcon =>
    tabs.map(
      ([k, href]) =>
        html`<a href="${href}" ${k === tab ? html`aria-current="page"` : ''}>${withIcon ? icon(k) : ''}${t[k]}</a>`,
    );
  $('.top').innerHTML =
    html`<a class="home-link" href="/">${logo}</a><nav>${links(false)}</nav><button class="lang" type="button" lang="${en ? 'ar' : 'en'}">${t.language}</button><a class="stuck" href="/roadside">${icon('triangle')}${t.roadside}</a>`.s;
  $('.tabs').innerHTML = links(true).join('');
  const demo = $('.demo');
  demo.hidden = !store.demo;
  demo.textContent = t.demo;
}
export async function refreshMe() {
  Object.assign(store, await api.me());
}

async function render({ keepScroll = false } = {}) {
  const mine = ++turn;
  leave?.();
  leave = null;
  const path = location.pathname,
    hit = routes.map(r => [r, r.re.exec(path)]).find(r => r[1]);
  chrome(hit?.[0].tab);
  const main = $('#main');
  let page;
  const slow = setTimeout(() => {
    if (mine !== turn) return;
    // A refresh keeps what is on screen; a new screen shows its own outline instead of the old page.
    if (keepScroll) main.insertAdjacentHTML('beforeend', '<div class="wait"></div>');
    else {
      main.innerHTML = skeleton(hit?.[0].shape ?? 'list').s;
      scrollTo(0, 0);
    }
  }, 180);
  try {
    await booted();
    chrome(hit?.[0].tab);
    page = hit
      ? await hit[0].view({
          params: { ...hit[1].groups },
          query: new URLSearchParams(location.search),
          go,
          reload: () => render({ keepScroll: true }),
        })
      : {
          title: t.notFound,
          body: html`<div class="wrap">${empty(t.notFound, t.notFoundBody, html`<a class="btn" href="/">${t.goHome}</a>`)}</div>`,
        };
  } catch (e) {
    if (!e.code) console.error(e);
    const missing = e.status === 404;
    page = {
      title: missing ? t.notFound : 'App Parts',
      body: html`<div class="wrap" role="alert">${empty(missing ? t.notFound : errorText(e), missing ? t.notFoundBody : '', missing ? html`<a class="btn" href="/">${t.goHome}</a>` : html`<button class="btn" data-retry type="button">${t.retry}</button>`)}</div>`,
    };
  } finally {
    clearTimeout(slow);
  }
  if (mine !== turn) return; // a newer navigation won
  main.classList.toggle('enter', started && !keepScroll);
  main.innerHTML = page.body.s;
  document.title = page.title === 'App Parts' ? page.title : page.title + ' | App Parts';
  leave = page.mount?.(main) ?? null;
  if (!keepScroll) {
    scrollTo(0, 0);
    if (started) main.focus({ preventScroll: true });
  }
  started = true;
}
let started = false,
  boot;
const booted = () =>
  (boot ??= api
    .config()
    .then(c => {
      store.demo = c.demo;
      return refreshMe();
    })
    .catch(e => {
      boot = null;
      throw e;
    }));
export function go(to, { replace = false } = {}) {
  $('.live').textContent = '';
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  return render();
}

document.addEventListener('click', e => {
  if (e.target.closest('.lang')) {
    store.lang = store.lang === 'en' ? 'ar' : 'en';
    render({ keepScroll: true });
    return;
  }
  const jump = e.target.closest('[data-focus]');
  if (jump) {
    document.getElementById(jump.dataset.focus)?.focus();
    return;
  }
  if (e.target.closest('[data-retry]')) {
    render();
    return;
  }
  const a = e.target.closest('a[href]');
  const href = a?.getAttribute('href');
  if (
    !href?.startsWith('/') ||
    e.defaultPrevented ||
    e.button ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey
  )
    return;
  e.preventDefault();
  go(href);
});
addEventListener('popstate', () => render());
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
