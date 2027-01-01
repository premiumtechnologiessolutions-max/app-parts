import { brand, brandIn } from './brand.js';
import { html } from './html.js';
import { api } from './api.js';
import { store } from './store.js';
import { t } from './i18n.js';
import { icon, logo } from './visuals.js';
import { $, fail } from './ui.js';
import { newKey, keepPage, restorePage } from './memory.js';
import { empty, broken, skeleton } from './components.js';
import { home } from './views/home.js';
import { roadside } from './views/roadside.js';
import { pushSync } from './push.js';
import { watchErrors } from './oops.js';
import { countLate } from './install.js';

// The fourth word names the outline shown while the screen is on its way; see `outlines` in components.js. The fifth,
// `alone`, marks a screen that opens without the server: it is needed most where there is no signal.
const catalogueShape = q => (q.has('kind') || q.has('q') ? 'cards' : q.has('zone') ? 'finds' : 'tiles');
const wizardShape = q => (q.has('year') ? 'form' : 'wizard');
/** @typedef {{params:Record<string,string>,query:URLSearchParams,go:typeof go,refresh:typeof refresh,reload:()=>Promise<void>,staffNote?:string,initialized:typeof booted}} ScreenContext
 * @type {Array<[string, (context:ScreenContext)=>Promise<{title:string,body:ReturnType<typeof html>,failed?:boolean,offline?:boolean}|void>,string,string|((params:URLSearchParams)=>string),string?]>} */
const screens = [
  ['/', home, 'home', 'home'],
  ['/parts', async ctx => (await import('./views/catalogue.js')).catalogue(ctx), 'parts', catalogueShape],
  ['/requests', async ctx => (await import('./views/requests.js')).requests(ctx, false), 'parts', 'form'],
  [
    '/supplier/requests',
    async ctx => (await import('./views/requests.js')).requests(ctx, true),
    'shop',
    'rows',
  ],
  ['/parts/:id', async ctx => (await import('./views/shop.js')).partPage(ctx), 'parts', 'part'],
  ['/order/:offer', async ctx => (await import('./views/checkout.js')).checkout(ctx), 'parts', 'form'],
  ['/orders', async () => (await import('./views/orders.js')).orders(), 'orders', 'rows'],
  ['/orders/:id', async ctx => (await import('./views/orders.js')).orderPage(ctx), 'orders', 'order'],
  ['/garage', async ctx => (await import('./views/garage.js')).garage(ctx), 'garage', 'cars'],
  [
    '/garage/:id/expenses',
    async ctx => (await import('./views/expenses.js')).expenses(ctx),
    'garage',
    'rows',
  ],
  ['/garage/add', async ctx => (await import('./views/garage.js')).addCar(ctx), 'garage', wizardShape],
  ['/garage/:id', async ctx => (await import('./views/book.js')).book(ctx), 'garage', 'form'],
  // A long press on the app's picture opens the book of the car in use, whichever that is.
  [
    '/book',
    async ctx =>
      store.car
        ? ctx.go('/garage/' + store.car.id, { replace: true })
        : (await import('./views/garage.js')).addCar(ctx),
    'garage',
    'form',
  ],
  ['/car/:token', async ctx => (await import('./views/car-history.js')).carHistory(ctx), '', 'rows'],
  ['/photos', async ctx => (await import('./views/credits.js')).photoPage(ctx), 'garage', 'rows'],
  ['/insurance', async ctx => (await import('./views/insurance.js')).insurancePage(ctx), 'services', 'rows'],
  ['/services', async ctx => (await import('./views/services.js')).servicesPage(ctx), 'services', 'rows'],
  [
    '/services/suggest',
    async ctx => (await import('./views/services.js')).suggestPage(ctx),
    'services',
    'form',
  ],
  ['/lights', async () => (await import('./views/lights.js')).lightsPage(), 'services', 'rows', 'alone'],
  ['/roadside', roadside, '', 'form', 'alone'],
  // Loaded only when asked for: customers never download these.
  ['/supplier', async ctx => (await import('./views/supplier.js')).supplier(ctx), 'shop', 'order'],
  ['/supplier/shop', async ctx => (await import('./views/supplier.js')).supplierShop(ctx), 'shop', 'form'],
  [
    '/supplier/parts',
    async ctx => (await import('./views/supplier-parts.js')).supplierParts(ctx),
    'shop',
    'rows',
  ],
  [
    '/supplier/parts/add',
    async ctx => (await import('./views/supplier-parts.js')).addPart(ctx),
    'shop',
    'form',
  ],
  [
    '/supplier/parts/:id',
    async ctx => (await import('./views/supplier-parts.js')).editPart(ctx),
    'shop',
    'form',
  ],
  [
    '/admin/operations',
    async ctx => (await import('./views/operations.js')).operations(ctx),
    'admin',
    'form',
  ],
  ['/admin/finance', async ctx => (await import('./views/finance.js')).finance(ctx), 'admin', 'rows'],
  ['/admin', async ctx => (await import('./views/admin.js')).admin(ctx), 'admin', 'rows'],
  ['/admin/orders', async ctx => (await import('./views/admin.js')).adminOrders(ctx), 'admin', 'order'],
  ['/admin/searches', async ctx => (await import('./views/admin.js')).adminSearches(ctx), 'admin', 'rows'],
  ['/admin/errors', async ctx => (await import('./views/admin.js')).adminErrors(ctx), 'admin', 'rows'],
  ['/admin/log', async ctx => (await import('./views/admin.js')).adminLog(ctx), 'admin', 'rows'],
  ['/admin/parts', async ctx => (await import('./views/admin-parts.js')).adminParts(ctx), 'admin', 'finds'],
  [
    '/admin/parts/:id',
    async ctx => (await import('./views/admin-parts.js')).adminPartPage(ctx),
    'admin',
    'form',
  ],
  [
    '/admin/suppliers',
    async () => (await import('./views/admin-suppliers.js')).adminSuppliers(),
    'admin',
    'rows',
  ],
  [
    '/admin/suppliers/add',
    async ctx => (await import('./views/admin-suppliers.js')).addSupplier(ctx),
    'admin',
    'form',
  ],
  [
    '/admin/suppliers/:id',
    async ctx => (await import('./views/admin-suppliers.js')).supplierPage(ctx),
    'admin',
    'form',
  ],
  ['/admin/places', async () => (await import('./views/admin-places.js')).adminPlaces(), 'admin', 'rows'],
  [
    '/admin/places/add',
    async ctx => (await import('./views/admin-places.js')).adminPlace({ ...ctx, params: {} }),
    'admin',
    'form',
  ],
  [
    '/admin/places/:id',
    async ctx => (await import('./views/admin-places.js')).adminPlace(ctx),
    'admin',
    'form',
  ],
  ['/library', async () => (await import('./views/library.js')).library(), '', 'tiles'],
];
const routes = screens.map(([p, view, tab, shape, alone]) => ({
  name: p.replace(/{?:\w+/g, ':id'),
  view,
  alone: !!alone,
  shape,
  tab,
  re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '/?$'),
}));
const tabs = [
  ['home', '/'],
  ['parts', '/parts'],
  ['services', '/services'],
  ['orders', '/orders'],
  ['garage', '/garage'],
];
/** A device that belongs to a shop, or to an admin, always has the way back to it. The shop's says how many wait. */
const myTabs = () => [
  // Six is what fits a phone. A shop's or an admin's device finds the services on its home screen.
  ...(store.suppliers.length && store.admin ? tabs.filter(([k]) => k !== 'services') : tabs),
  ...(store.suppliers.length ? [['shop', '/supplier']] : []),
  ...(store.admin ? [['admin', '/admin']] : []),
];
const count = k => (k === 'shop' && store.waiting ? html`<b class="count">${store.waiting}</b>` : '');
/** The kind of screen that is open, without the id in its address. */
const tellError = watchErrors(() => routes.find(r => r.re.test(location.pathname))?.name ?? '/unknown');
let turn = 0,
  leave,
  here, // the history step on screen
  shown = false, // true while a real screen, not an error, is up
  settled = false; // false while a page is still loading, when there is nothing worth keeping

function chrome(tab) {
  document.documentElement.classList.toggle('large-type', store.large);
  const active = document.activeElement;
  const previous = active?.closest('.top,.tabs');
  const en = store.lang === 'en';
  Object.assign(document.documentElement, { lang: store.lang, dir: en ? 'ltr' : 'rtl' });
  $('.skip').textContent = t.skip;
  const links = withIcon =>
    myTabs().map(
      ([k, href]) =>
        html`<a href="${href}" ${k === tab ? html`aria-current="page"` : ''}>${withIcon ? icon(k) : ''}${t[k]}${count(k)}</a>`,
    );
  $('.top').innerHTML =
    html`<a class="home-link" href="/">${logo}</a><nav aria-label="${t.mainNav}">${links(false)}</nav><button class="lang" type="button" lang="${en ? 'ar' : 'en'}">${icon('world')}${t.language}</button><a class="stuck" href="/roadside">${icon('road')}${t.roadside}</a>`.s;
  $('.tabs').setAttribute('aria-label', t.mainNav);
  $('.tabs').innerHTML = links(true).join('');
  $('.tabs').className = 'tabs ' + ({ 5: 'five', 6: 'six' }[myTabs().length] ?? '');
  // A supplier poll may update badges while a keyboard user is in the navigation.
  if (previous) {
    const same = [...previous.querySelectorAll('a,button')].find(
      el => el.tagName === active.tagName && el.getAttribute('href') === active.getAttribute('href'),
    );
    if (same instanceof HTMLElement) same.focus({ preventScroll: true });
  }
  // Added to a home screen from here, the app opens on the shop instead of the garage.
  $('link[rel=manifest]').href = tab === 'shop' ? '/shop.webmanifest' : '/app.webmanifest';
  const demo = $('.demo');
  demo.hidden = !store.demo;
  demo.textContent = t.demo;
}
export async function refreshMe() {
  Object.assign(store, await api.me());
}

/**
 * A page that could not open promises to open by itself. The phone's own "online" is not enough for that: with a weak
 * signal it never went offline. So ask quietly, less and less often, and draw the page once somebody answers.
 */
let probe,
  moduleMissing = false;
// Browsers cache a failed dynamic import for the lifetime of a document.
// Use one fresh document after connectivity returns. Never loop if the file
// is missing from the release, and retain manual retry.
function retryScreen() {
  if (!moduleMissing) return render();
  history.replaceState(
    { ...history.state, moduleRetry: true },
    '',
    location.pathname + location.search + location.hash,
  );
  location.reload();
}
function awaitSignal(wait = 3000) {
  clearTimeout(probe);
  probe = setTimeout(async () => {
    const mine = turn;
    const back =
      !document.hidden &&
      (await fetch('/health/live', { signal: AbortSignal.timeout(8000) }).then(
        r => r.ok,
        () => false,
      ));
    if (shown || mine !== turn) return;
    back ? retryScreen() : awaitSignal(Math.min(wait * 1.5, 15000));
  }, wait);
}
const keepHere = () => settled && keepPage(here, $('#main'));
function arrive() {
  here = history.state?.key ?? newKey();
  history.replaceState({ ...history.state, key: here }, '');
}

/** `keepScroll` refreshes the page in place; `restore` also returns to what was typed and seen there before. */
async function render({ keepScroll = false, restore = false, recheckStaff = true } = {}) {
  const mine = ++turn;
  moduleMissing = false;
  settled = false;
  clearTimeout(probe);
  const depart = () => {
    leave?.();
    leave = null;
  };
  if (!keepScroll) depart(); // a page that is only being refreshed goes on working until its new self arrives
  const path = location.pathname,
    hit = routes.map(r => /** @type {const} */ ([r, r.re.exec(path)])).find(r => r[1]);
  chrome(hit?.[0].tab);
  const main = $('#main');
  let page,
    waited = false; // the outline is up, and the page itself should not be kept waiting for a show
  const slow = setTimeout(() => {
    if (mine !== turn) return;
    waited = true;
    main.setAttribute('aria-busy', 'true');
    // A refresh keeps what is on screen; a new screen shows its own outline instead of the old page.
    if (keepScroll) main.insertAdjacentHTML('beforeend', '<div class="wait"></div>');
    else {
      const shape = hit?.[0].shape ?? 'rows';
      main.innerHTML = skeleton(
        typeof shape === 'string' ? shape : shape(new URLSearchParams(location.search)),
      ).s;
      scrollTo(0, 0);
    }
  }, 180);
  try {
    if (hit?.[0].alone) {
      booted()
        .then(() => {
          if (mine === turn) chrome(hit[0].tab);
        })
        .catch(() => {});
    } else await booted();
    if (mine !== turn) return;
    let staffNote = '';
    if (hit?.[0].tab === 'admin') {
      const staff = await import('./staff.js');
      if (mine !== turn) return;
      const invite =
        hit[0].name === '/admin' ? new URLSearchParams(location.hash.slice(1)).get('invite') : null;
      staffNote = await staff.redeemStaffInvite(invite, refreshMe);
      if (mine !== turn) return;
      if (store.admin) {
        const session = await api.staffSession();
        if (mine !== turn) return;
        page = staff.checkStaffSession(session, path, staffNote, () => {
          if (mine === turn) return render();
        });
      }
    }
    chrome(hit?.[0].tab);
    page ??= hit
      ? await hit[0].view({
          initialized: booted,
          params: { ...hit[1].groups },
          query: new URLSearchParams(location.search),
          staffNote,
          go,
          reload: () => render({ keepScroll: true }),
          refresh,
        })
      : {
          title: t.notFound,
          body: html`<div class="wrap">${empty(t.notFound, t.notFoundBody, html`<a class="btn" href="/">${t.goHome}</a>`, 'side_mirror')}</div>`,
        };
  } catch (error) {
    let e = error;
    if (mine !== turn) return;
    // The elevated session can expire between the status check and a protected read.
    if (hit?.[0].tab === 'admin' && recheckStaff && e.code === 'STAFF_CODE_REQUIRED') {
      clearTimeout(slow);
      return render({ recheckStaff: false });
    }
    if (
      e instanceof TypeError &&
      /dynamically imported module|importing a module script|module script failed/i.test(e.message)
    ) {
      moduleMissing = true;
      e = { code: 'OFFLINE' };
    }
    if (!e.code) {
      console.error(e);
      tellError(e);
    }
    // A refresh that fails takes nothing away: the page stays, and says why it is not newer.
    if (keepScroll && shown && e.status !== 404) {
      if (mine !== turn) return;
      $('.wait', main)?.remove();
      settled = true;
      return fail(e);
    }
    page = {
      title: e.status === 404 ? t.notFound : brand,
      failed: true,
      offline: e.code === 'OFFLINE',
      body: html`<div class="wrap" role="alert">${broken(e)}</div>`,
    };
  } finally {
    clearTimeout(slow);
    if (mine === turn) main.removeAttribute('aria-busy');
  }
  if (mine !== turn) return; // a newer navigation won
  depart();
  if (!page) return;
  shown = !page.failed;
  if (shown && history.state?.moduleRetry) {
    const state = { ...history.state };
    delete state.moduleRetry;
    history.replaceState(state, '', location.pathname + location.search + location.hash);
  }
  if (page.offline && !(moduleMissing && history.state?.moduleRetry)) awaitSignal();
  // One screen turns into the next where the phone can do that; everywhere else the new one just arrives.
  const turnsInto = started && !keepScroll && !waited && canTurn();
  if (!turnsInto) return paint();
  const change = document.startViewTransition(() => {
    paint();
    if (tapped) named(main.querySelector('.stage img, .bookhead .car'));
  });
  change.ready.catch(() => {}); // the phone may skip the show; the page is there all the same
  change.finished.catch(() => {}).finally(() => named(null));
  return change.updateCallbackDone;

  function paint() {
    if (mine !== turn) return;
    main.classList.toggle('enter', started && !keepScroll && !turnsInto);
    main.innerHTML = page.body.s;
    title = page.title === brand ? brand : `${page.title} | ${brandIn}`;
    nameTab();
    leave = page.mount?.(main) ?? null;
    const y = restore ? restorePage(here, main) : 0;
    settled = true;
    if (!keepScroll) {
      scrollTo(0, y);
      const target = !restore && page.focusOnArrival && main.querySelector(page.focusOnArrival);
      if (target) target.focus();
      else if (started) main.focus({ preventScroll: true });
    }
    started = true;
    idle(warm);
  }
}
/** The photograph that was tapped grows into the one on the next screen. */
let tapped = null;
const canTurn = () =>
  !!document.startViewTransition &&
  !document.hidden &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches;
function named(photo) {
  tapped?.style.removeProperty('view-transition-name');
  tapped = photo;
  photo?.style.setProperty('view-transition-name', 'photo');
}
/** What a driver needs when something breaks is fetched before it does: afterwards there may be no signal. */
const warm = () =>
  Promise.all([import('./views/lights.js'), import('./service-components.js')]).catch(() => {});
const idle = work => (window.requestIdleCallback ?? setTimeout)(work);
/** Brings the page up to date without losing what is half typed on it. */
async function refresh() {
  if (!settled) return;
  const at = document.activeElement?.id;
  keepHere();
  await render({ keepScroll: true, restore: true });
  if (at) document.getElementById(at)?.focus({ preventScroll: true });
}
let title = brand;
const nameTab = () => {
  document.title = (store.waiting ? `(${store.waiting}) ` : '') + title;
};
let started = false,
  boot;
const booted = () =>
  (boot ??= api
    .config()
    .then(c => {
      Object.assign(store, { demo: c.demo, pushKey: c.pushKey }, c.me);
    })
    .then(() => {
      pushSync().catch(() => {}); // a lost subscription is repaired quietly, or asked for again in the shop
      countLate().catch(() => {});
      if (store.suppliers.length) import('./supplier-watch.js').then(w => w.startWatch());
    })
    .catch(e => {
      boot = null;
      throw e;
    }));
export function go(to, { replace = false } = {}) {
  $('.live').textContent = '';
  if (!replace) keepHere();
  here = newKey();
  history[replace ? 'replaceState' : 'pushState'](
    { key: here, inApp: !replace || history.state?.inApp },
    '',
    to,
  );
  return render();
}

// Browsers sometimes stop scrolling as soon as a control is partly in view.
// Allow room for sticky actions, including when the keyboard follows an error link.
document.addEventListener('focusin', ({ target }) => {
  if (
    !(target instanceof Element) ||
    !target.closest('main') ||
    target.matches('main') ||
    target.closest('.buybar')
  )
    return;
  requestAnimationFrame(() => {
    if (document.activeElement !== target || !target.matches(':focus-visible')) return;
    const box = target.closest('.segment,.offer') ?? target;
    const rect = box.getBoundingClientRect();
    const top = Math.max(0, $('.top').getBoundingClientRect().bottom);
    let bottom = innerHeight;
    for (const bar of [$('.tabs'), $('.buybar')]) {
      if (bar?.offsetHeight && ['sticky', 'fixed'].includes(getComputedStyle(bar).position))
        bottom = Math.min(bottom, bar.getBoundingClientRect().top);
    }
    if (rect.top < top + 4 || rect.bottom > bottom - 4)
      box.scrollIntoView({ block: 'center', inline: 'nearest' });
  });
});

document.addEventListener('click', e => {
  if (!(e.target instanceof Element)) return;
  if (e.target.closest('[data-type]')) {
    store.large = !store.large;
    document.documentElement.classList.toggle('large-type', store.large);
    const button = e.target.closest('[data-type]');
    button.setAttribute('aria-pressed', String(store.large));
    window.dispatchEvent(new Event('resize'));
    return;
  }
  if (e.target.closest('.lang')) {
    keepHere();
    store.lang = store.lang === 'en' ? 'ar' : 'en';
    const change = render({ keepScroll: true, restore: true });
    const current = turn;
    change.then(() => {
      if (current === turn && document.activeElement === document.body)
        $('.lang').focus({ preventScroll: true });
    });
    return;
  }
  const jump = e.target.closest('[data-focus]');
  if (jump instanceof HTMLElement) {
    document.getElementById(jump.dataset.focus)?.focus();
    return;
  }
  if (e.target.closest('[data-retry]')) {
    retryScreen();
    return;
  }
  const a = e.target.closest('a');
  const href = a?.getAttribute('href');
  if (
    !href?.startsWith('/') ||
    e.defaultPrevented ||
    e.button ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey ||
    a.target
  )
    return;
  e.preventDefault();
  if (canTurn())
    named(
      a.querySelector('.partcard > .shot img, .shot img, .car') ??
        a.closest('.carcard')?.querySelector('.car'),
    );
  go(href);
});
addEventListener('popstate', () => {
  $('.live').textContent = '';
  keepHere(); // the old page is still on screen here
  arrive();
  render({ restore: true });
});
// The connection is back: a page that could not open tries again by itself.
addEventListener('online', () => settled && !shown && retryScreen());
addEventListener('pagehide', keepHere);
addEventListener('shop', () => {
  chrome(routes.find(r => r.re.test(location.pathname))?.tab);
  nameTab();
});
// A tapped notification: sw.js asks the page that is already open to go there.
navigator.serviceWorker?.addEventListener('message', e => {
  const to = e.data?.go;
  if (typeof to !== 'string' || !/^\/(?!\/)/.test(to)) return;
  to === location.pathname ? refresh() : go(to);
});
history.scrollRestoration = 'manual';
arrive();
render({ restore: true });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
