import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { refreshMe } from '../app.js';
import { t } from '../i18n.js';
import { a } from '../admin-words.js';
import { busy, toast, fail, confirmBox } from '../ui.js';
import { empty, notice } from '../components.js';
import {
  adminTabs,
  choiceChips,
  waitCards,
  weekFigures,
  adminOrder,
  searchLine,
  errorLine,
  logLine,
  accessLine,
} from '../admin-components.js';

/** What every other device sees. The server answers it with the same 404 as an address that does not exist. */
export const gate = (note = '') => ({
  title: t.admin,
  body: html`<div class="wrap narrow stack">${note}${empty(a.denied, a.deniedBody, '', 'battery')}</div>`,
});
/** The frame of every admin screen. `body` is a list of sections. */
export const page = (tab, title, body, mount, more = '') => ({
  title,
  body: html`<div class="wrap">
    <p class="muted">${t.admin}</p>
    <div class="head"><h1>${title}</h1>${more}</div>
    ${adminTabs(tab)}
    <div class="stack">${body}</div>
  </div>`,
  mount(root) {
    root.querySelector('.desktabs [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    return mount?.(root);
  },
});
/** Runs one change from a button: asks first when there is something to ask, says what happened, shows the result. */
export async function act(button, { ask, yes, stop = true, work, said, reload }) {
  if (ask && !(await confirmBox(ask, yes, { stop }))) return;
  await busy(button, async () => {
    try {
      await work();
      toast(said);
    } catch (e) {
      fail(e);
      if (e.status !== 409 && e.status !== 404) return;
    }
    await reload();
  });
}

export async function admin(ctx) {
  const token = new URLSearchParams(location.hash.slice(1)).get('invite');
  let note = '';
  if (token) {
    history.replaceState(history.state, '', location.pathname); // keep the one-time token out of history
    try {
      const { name } = await api.adminIn(token);
      await refreshMe();
      note = notice('good', a.joined(name));
    } catch (e) {
      if (e.code !== 'INVITE_UNAVAILABLE') throw e;
      note = notice('bad', t.inviteDead);
    }
  }
  if (!store.admin) return gate(note);
  const [{ waiting, week }, queue, permit] = await Promise.all([
    api.admin(),
    api.caseQueue().catch(() => null),
    api.operations('access').catch(() => null),
  ]);
  const calm = !Object.entries(waiting).some(([k, n]) => k !== 'suppliers' && n);
  return page(
    'home',
    a.hello,
    [
      note,
      permit?.owner
        ? html`<a class="btn" href="/admin/operations">${store.lang === 'ar' ? 'إدارة الأسعار والمخزون والسيارات والتأمين' : 'Manage prices, inventory, vehicles and insurance'}</a><a class="btn plain" href="/admin/finance">${store.lang === 'ar' ? 'التحصيل والمرتجعات' : 'Collections and refunds'}</a>`
        : '',
      queue?.items.length ? html`<a class="btn plain" href="/admin/orders">${t.support.queue}</a>` : '',
      calm && queue && !queue.items.length ? notice('good', a.calm) : '',
      waitCards(waiting),
      waiting.suppliers
        ? ''
        : notice('', html`${a.noSuppliers}. <a href="/admin/suppliers/add">${a.addSupplier}</a>`),
      html`<section class="section"><h2>${a.week}</h2>${weekFigures(week)}</section>`,
    ],
    () => {
      // The day changes while the page is open.
      const poll = setInterval(() => document.hidden || ctx.refresh(), 60000);
      return () => clearInterval(poll);
    },
  );
}

export async function adminOrders(ctx) {
  if (!store.admin) return gate();
  const show = Object.hasOwn(a.show, ctx.query.get('show') ?? '') ? ctx.query.get('show') : 'late',
    [list, queue] = await Promise.all([
      api.adminOrders(show),
      api.caseQueue(ctx.query.get('cases')).catch(() => null),
    ]),
    help = t.support;
  const link = page => '/admin/orders?show=' + show + '&cases=' + page;
  return page(
    'orders',
    a.tab.orders,
    [
      html`<section class="stack"><h2>${help.queue}</h2>
      ${
        queue
          ? html`${
              queue.items.length
                ? queue.items.map(
                    c => html`<article class="panel stack" data-support="${c.id}"><h3>${help[c.kind]} · ${c.supplier}</h3>
      <span class="small muted"><bdi>${c.orderId}</bdi> · ${help[c.stage]}</span>
      <div class="actions">${(c.stage === 'open' ? ['review'] : ['contact_supplier', 'outside_terms', 'resolved']).map(k => html`<button type="button" class="btn plain sm" data-decision="${k}">${k === 'review' ? help.start : help[k]}</button>`)}</div></article>`,
                  )
                : html`<p class="muted">${help.empty}</p>`
            }
      ${queue.page > 1 ? html`<a class="textlink" href="${link(queue.page - 1)}">${help.prev}</a>` : ''}${queue.more ? html`<a class="textlink" href="${link(queue.page + 1)}">${help.next}</a>` : ''}`
          : html`<button class="textlink" data-retry>${t.retry}</button>`
      }</section>`,
      choiceChips(a.show, show, k => (k === 'late' ? '/admin/orders' : '/admin/orders?show=' + k)),
      list.length
        ? html`<ul class="desklist">${list.map(adminOrder)}</ul>`
        : empty(...(show === 'late' ? [a.noLate, a.noLateBody] : [a.noOrders, '']), '', 'brake_disc'),
      html`<p class="small muted">${a.privacy}</p>`,
    ],
    root => {
      for (const b of root.querySelectorAll('[data-decision]')) {
        b.onclick = () =>
          act(b, {
            ask: help.confirm + ' ' + help.noMoney,
            yes: b.textContent,
            stop: false,
            work: () => api.decideCase(b.closest('[data-support]').dataset.support, b.dataset.decision),
            said: b.dataset.decision === 'review' ? help.review : help.closed,
            reload: ctx.reload,
          });
      }
      root.querySelectorAll('[data-close]').forEach(b => {
        const o = list.find(x => x.id === b.closest('[data-order]').dataset.order);
        b.addEventListener('click', () =>
          act(b, {
            ask: a.closeSure,
            yes: a.close,
            work: () => api.closeOrder(o.id, o.version),
            said: a.closed,
            reload: ctx.reload,
          }),
        );
      });
    },
  );
}

export async function adminSearches(ctx) {
  if (!store.admin) return gate();
  const list = await api.missedSearches();
  return page(
    'home',
    a.missed,
    list.length
      ? [
          html`<p class="muted">${a.missedHint}</p>`,
          html`<ul class="rows lines2">${list.map(searchLine)}</ul>`,
        ]
      : empty(a.missedNone, a.missedNoneBody, '', 'oil_filter'),
    root => {
      root.querySelectorAll('[data-handled]').forEach(b =>
        b.addEventListener('click', () =>
          act(b, {
            work: () => api.forgetSearch(b.closest('[data-term]').dataset.term),
            said: a.handled,
            reload: ctx.reload,
          }),
        ),
      );
    },
  );
}

export async function adminErrors(ctx) {
  if (!store.admin) return gate();
  const list = await api.phoneErrors();
  return page(
    'home',
    a.errors.title,
    list.length
      ? [
          html`<p class="muted">${a.errors.hint}</p>`,
          html`<ul class="rows lines2">${list.map(errorLine)}</ul>`,
        ]
      : empty(a.errors.none, a.errors.noneBody, '', 'battery'),
    root => {
      root.querySelectorAll('[data-settle]').forEach(b =>
        b.addEventListener('click', () =>
          act(b, {
            work: () => api.settleError(b.dataset.settle),
            said: a.errors.settled,
            reload: ctx.reload,
          }),
        ),
      );
    },
  );
}

export async function adminLog(ctx) {
  if (!store.admin) return gate();
  const [log, access] = await Promise.all([api.adminLog(), api.adminAccess()]);
  return page(
    'log',
    a.log,
    [
      html`<p class="muted">${a.logNote}</p>`,
      html`<ul class="rows lines2">${log.map(logLine)}</ul>`,
      html`<section class="section"><h2>${a.access}</h2><p class="muted">${a.accessHint}</p><ul class="rows lines2">${access.map(accessLine)}</ul></section>`,
    ],
    root => {
      root.querySelectorAll('[data-revoke]').forEach(b => {
        const mine = 'mine' in b.dataset;
        b.addEventListener('click', () =>
          act(b, {
            ask: mine ? a.revokeMine : a.revokeSure(b.dataset.name),
            yes: a.revoke,
            work: async () => {
              await api.adminOut(b.dataset.revoke);
              if (mine) await refreshMe();
            },
            said: a.revoked,
            reload: ctx.reload,
          }),
        );
      });
    },
  );
}
