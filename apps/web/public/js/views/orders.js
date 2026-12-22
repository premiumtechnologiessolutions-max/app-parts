import { html } from '../html.js';
import { api } from '../api.js';
import { t, pick, money, when } from '../i18n.js';
import { partPhoto } from '../visuals.js';
import { $, confirmBox, toast, fail, busy } from '../ui.js';
import { trip, empty, currentStep } from '../components.js';
export async function orders() {
  const list = await api.orders();
  return {
    title: t.orders,
    body: html`<div class="wrap narrow"><h1>${t.orders}</h1><br>${list.length ? html`<ul class="rows">${list.map(o => html`<li><a class="partrow" href="/orders/${o.id}">${partPhoto(o.kind)}<div><h3>${pick(o.name)}</h3><p class="small muted">${when(o.createdAt)}، ${o.supplier}</p><div class="foot"><strong>${t.step[currentStep(o)]}</strong><span class="price">${money(o.totalMinor)}</span></div></div></a></li>`)}</ul>` : empty(t.noOrders, t.noOrdersBody, html`<a class="btn" href="/parts">${t.findPart}</a>`)}</div>`,
  };
}
export async function orderPage({ params, reload }) {
  const o = await api.order(params.id),
    step = currentStep(o),
    dead = o.state === 'cancelled';
  return {
    title: t.orderDetails,
    body: html`<div class="wrap narrow stack"><h1>${t.step[step]}</h1><p class="muted">${t.stepNote[step]}</p>
  ${dead ? '' : trip(o)}
  <div class="receipt stack"><div class="brief">${partPhoto(o.kind)}<div><h2>${pick(o.name)}</h2><span class="ltr small muted">${o.partNumber}</span></div></div>
   <dl class="facts"><dt>${t.supplier}</dt><dd>${o.supplier}</dd><dt>${t.quantity}</dt><dd>${o.quantity}</dd><dt>${t.pay}</dt><dd><span class="price">${money(o.totalMinor)}</span> ${t.plusDelivery}</dd><dt>${t.deliverTo}</dt><dd>${o.fullName}<br>${t.gov[o.governorate]}، ${o.address}<br><span class="ltr">${o.phone}</span></dd></dl></div>
  <ol class="log rows">${o.events.map(e => html`<li><strong>${t.step[e.step]}</strong><time class="muted small" datetime="${e.at}">${when(e.at)} <span class="ltr">${new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></time></li>`)}</ol>
  ${o.state === 'processing' && !o.confirmed ? html`<button class="btn stop" type="button" data-cancel>${t.cancelOrder}</button>` : ''}${dead ? html`<a class="btn" href="/parts/${o.partId}">${t.pickOffer}</a>` : ''}</div>`,
    mount(root) {
      const b = $('[data-cancel]', root);
      b?.addEventListener('click', async () => {
        if (!(await confirmBox(t.cancelSure, t.cancelOrder))) return;
        await busy(b, null, async () => {
          try {
            await api.cancelOrder(o.id);
            toast(t.cancelled);
          } catch (e) {
            fail(e);
          }
        });
        reload();
      });
      if (!['processing', 'shipped'].includes(o.state)) return;
      // Follow the order while the screen is open and visible.
      const poll = setInterval(async () => {
        if (document.hidden || document.querySelector('dialog')) return;
        const next = await api.order(o.id).catch(() => null);
        if (next && next.version !== o.version) reload();
      }, 15000);
      return () => clearInterval(poll);
    },
  };
}
