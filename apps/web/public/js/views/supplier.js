import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { refreshMe } from '../app.js';
import { t, pick, money, when } from '../i18n.js';
import { partPhoto } from '../visuals.js';
import { busy, toast, fail, confirmBox } from '../ui.js';
import { empty, currentStep } from '../components.js';
const next = {
  placed: ['confirmed', 'declined'],
  confirmed: ['shipped', 'declined'],
  shipped: ['delivered', 'declined'],
};
export async function supplier({ reload }) {
  const token = new URLSearchParams(location.hash.slice(1)).get('invite');
  let notice = '';
  if (token) {
    history.replaceState(history.state, '', location.pathname); // keep the one-time token out of history
    try {
      await api.redeemInvite(token);
      await refreshMe();
      notice = html`<p class="notice good">${t.supplierJoined}</p>`;
    } catch (e) {
      if (e.code !== 'INVITE_UNAVAILABLE') throw e;
      notice = html`<p class="notice bad">${t.inviteDead}</p>`;
    }
  }
  if (!store.suppliers.length)
    return {
      title: t.supplierTitle,
      body: html`<div class="wrap narrow">${notice}${empty(t.supplierDenied, t.supplierDeniedBody, html`<a class="btn" href="/">${t.goHome}</a>`)}</div>`,
    };
  const list = await api.supplierOrders();
  return {
    title: t.supplierTitle,
    body: html`<div class="wrap stack"><p class="muted">${store.suppliers.map(s => s.name).join('، ')}</p><h1>${t.supplierTitle}</h1>${notice}
  ${
    list.length
      ? html`<ul class="rows partlist">${list.map(o => {
          const step = currentStep(o);
          return html`<li class="partrow" data-order="${o.id}" data-version="${o.version}">${partPhoto(o.kind)}<div><h3>${pick(o.name)} <span class="ltr">×${o.quantity}</span></h3><p class="small muted"><span class="ltr">${o.partNumber}</span>، ${t.condition[o.condition]}، ${when(o.createdAt)}</p>
   <p><strong>${o.fullName}</strong>، ${t.gov[o.governorate]}، ${o.address}</p>${o.note ? html`<p class="small">«${o.note}»</p>` : ''}<div class="foot"><strong>${t.step[step]}</strong><span class="price">${money(o.totalMinor)}</span></div>
   ${next[step] ? html`<div class="actions"><button class="btn sm" type="button" data-step="${next[step][0]}">${t.do[next[step][0]]}</button><a class="textlink" href="tel:${o.phone}">${t.call} <span class="ltr">${o.phone}</span></a><button class="textlink" type="button" data-step="declined">${t.do.declined}</button></div>` : ''}</div></li>`;
        })}</ul>`
      : html`<p>${t.supplierNone}</p>`
  }</div>`,
    mount(root) {
      const click = async e => {
        const b = e.target.closest('[data-step]');
        if (!b) return;
        const row = b.closest('[data-order]'),
          step = b.dataset.step;
        if (step === 'declined' && !(await confirmBox(t.declineSure, t.do.declined))) return;
        await busy(b, null, async () => {
          try {
            await api.advance(row.dataset.order, step, Number(row.dataset.version));
            toast(t.step[step]);
          } catch (x) {
            fail(x);
          }
        });
        reload();
      };
      root.addEventListener('click', click);
      const known = list.map(o => o.id + o.version).join();
      const poll = setInterval(async () => {
        if (document.hidden || document.querySelector('dialog')) return;
        const fresh = await api.supplierOrders().catch(() => null);
        if (fresh && fresh.map(o => o.id + o.version).join() !== known) reload();
      }, 20000);
      return () => {
        root.removeEventListener('click', click);
        clearInterval(poll);
      };
    },
  };
}
