import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick, money, when } from '../i18n.js';
import { spokenPhone } from '../domain/phone.mjs';
import { partPhoto, icon } from '../visuals.js';
import { $, confirmBox, toast, fail, busy } from '../ui.js';
import {
  carText,
  trip,
  empty,
  steps,
  currentStep,
  priceLines,
  reach,
  partNo,
  proofPanel,
  proofTag,
} from '../components.js';
import { mountPhoneProof } from '../phone-proof.js';
import { pushState, pushOn } from '../push.js';
export async function orders() {
  const list = await api.orders();
  return {
    title: t.orders,
    body: html`<div class="wrap narrow"><h1>${t.orders}</h1><br>${list.length ? html`<ul class="rows">${list.map(o => html`<li><a class="partrow" href="/orders/${o.id}">${partPhoto(o.kind)}<div><h3>${pick(o.name)}</h3><p class="small muted">${when(o.createdAt)}${t.comma}${o.supplier}</p><div class="foot"><strong>${t.step[currentStep(o)]}</strong><span class="price">${money(o.dueMinor)}</span></div></div></a></li>`)}</ul>` : empty(t.noOrders, t.noOrdersBody, html`<a class="btn" href="/parts">${t.findPart}</a>`, 'oil_filter')}</div>`,
  };
}
/** The step each order was on when it was last on screen, so that news is seen to happen. */
const seen = new Map();
// Similar model years, engines and nicknames never identify a particular vehicle.
const carOf = order => order.vehicleId && store.garage.find(c => c.id === order.vehicleId);
const itemSummary = (
  o,
  vehicle,
) => html`<div class="brief" data-order-item>${partPhoto(o.kind)}<div><h2>${pick(o.name)}</h2>
 <span class="small muted">${t.condition[o.condition]} · ${partNo(o)}</span>
 ${o.car ? html`<p class="small" data-order-car>${carText(o.car, vehicle?.nickname)}</p>` : ''}</div></div>`;
export async function orderPage({ params, go, reload, refresh }) {
  const [o, cases] = await Promise.all([api.order(params.id), api.cases(params.id).catch(() => null)]),
    vehicle = carOf(o),
    help = t.support,
    step = currentStep(o),
    dead = o.state === 'cancelled',
    open = ['processing', 'shipped'].includes(o.state),
    asked = step === 'confirmed', // the supplier has named the total and the driver has not answered
    alerts = open ? await pushState() : '',
    at = steps.indexOf(step === 'agreed' ? 'confirmed' : step),
    from = seen.get(o.id),
    asks = o.state === 'processing' && o.proof && o.proof !== 'proved';
  seen.set(o.id, at);
  return {
    title: t.orderDetails,
    body: html`<div class="wrap narrow stack"><h1>${step === 'agreed' && o.deliveryMinor === '0' ? t.freeShipping : t.step[step]}</h1><p class="muted">${t.stepNote[step]}</p>
  ${dead ? '' : trip(o, from)}
  ${
    asked
      ? html`<section class="panel stack">${itemSummary(o, vehicle)}<h2>${t.agreeTitle}</h2>${priceLines(o.totalMinor, o.deliveryMinor)}
    <button class="btn wide" type="button" data-agree>${t.agree(money(o.dueMinor))}</button>
    <button class="textlink" type="button" data-cancel>${t.refuse}</button></section>`
      : ''
  }
  ${asks ? proofPanel(o.proof, { phone: o.phone, again: o.codeAgain ?? 0, second: asked }) : ''}
  ${o.supplierPhone && open ? html`<section><h2>${t.callSupplier}</h2>${reach(o.supplierPhone)}</section>` : ''}
  <div class="receipt stack">${asked ? '' : itemSummary(o, vehicle)}
   <dl class="facts"><dt>${t.supplier}</dt><dd>${o.supplier}</dd><dt>${t.quantity}</dt><dd>${o.quantity}</dd>${dead ? '' : html`<dt>${t.pay}</dt><dd><span class="price">${money(o.dueMinor)}</span> ${o.deliveryMinor === null ? t.plusDelivery : t.withDelivery}</dd>`}<dt>${t.deliverTo}</dt><dd>${o.fullName}<br>${t.gov[o.governorate]}${t.comma}${o.address}<br><span class="ltr">${spokenPhone(o.phone)}</span>${o.proof === 'proved' ? html`<br>${proofTag(true)}` : ''}</dd></dl></div>
  <ol class="log rows">${o.events.map(e => html`<li><strong>${t.step[e.step]}</strong><time class="muted small" datetime="${e.at}">${when(e.at)} <span class="ltr">${new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></time></li>`)}</ol>
  ${
    step === 'delivered'
      ? html`<section class="panel stack">
   <h2>${o.installation ? t.installed : t.installTitle}</h2>
   ${
     vehicle
       ? html`<p>${carText(vehicle, vehicle.nickname)}</p>
   ${
     o.installation
       ? html`<p data-installed><time datetime="${o.installation.on}">${when(o.installation.on + 'T12:00:00')}</time>${o.installation.costMinor === null ? '' : html` · <bdi dir="ltr">${money(o.installation.costMinor)}</bdi>`}</p>
       <a class="textlink" href="/garage/${vehicle.id}">${t.history}${icon('next')}</a>`
       : html`<p class="small muted">${t.installHint}</p>
       <button class="btn" type="button" data-book>${icon('pen')}${t.toBook}</button>`
   }`
       : html`<p data-book-unlinked>${t.unlinkedBook}</p><a class="textlink" href="/garage">${t.garage}</a>`
   }
  </section>`
      : ''
  }
  ${alerts === 'off' ? html`<button class="btn plain" type="button" data-tell>${icon('bell')}${t.tellMe}</button>` : ''}
  ${step === 'placed' ? html`<button class="btn stop" type="button" data-cancel>${t.cancelOrder}</button>` : ''}${dead ? html`<a class="btn" href="/parts/${o.partId}">${t.pickOffer}</a>` : ''}
 <section class="panel stack"><h2>${help.title}</h2><p class="small muted">${help.note}</p>
 ${
   cases
     ? ['complaint', ...(step === 'delivered' ? ['return', 'warranty'] : [])].map(kind => {
         const x = cases.find(c => c.kind === kind);
         return x
           ? html`<p data-case-state="${x.stage}">${help[kind]} · <b>${help[x.stage]}</b> ${x.outcome ? help[x.outcome] : ''}</p>`
           : html`<button type="button" class="btn plain" data-case="${kind}">${kind === 'complaint' && step === 'delivered' ? t.deliveryIssue : help[kind]}</button>`;
       })
     : html`<button class="textlink" data-retry>${t.retry}</button>`
 }</section></div>`,
    mount(root) {
      for (const button of root.querySelectorAll('[data-case]'))
        button.onclick = async () => {
          const kind = button.dataset.case;
          if (!(await confirmBox(help.note, help[kind]))) return;
          await busy(button, async () => {
            try {
              await api.openCase(o.id, kind);
              toast(help.saved);
              await reload();
            } catch (err) {
              fail(err);
            }
          });
        };
      const book = $('[data-book]', root);
      book?.addEventListener('click', () =>
        busy(book, async () => {
          const [{ startWriting }, { topicOfKind }] = await Promise.all([
            import('./book.js'),
            import('../domain/car-book.mjs'),
          ]);
          startWriting(vehicle.id, {
            orderId: o.id,
            topic: topicOfKind(o.kind),
            label: pick(o.name),
            cost: o.dueMinor,
            note: [pick(o.name), o.manufacturer, o.partNumber].filter(Boolean).join(' '),
          });
          await go('/garage/' + vehicle.id);
        }),
      );
      const b = $('[data-cancel]', root);
      b?.addEventListener('click', async () => {
        if (!(await confirmBox(t.cancelSure, t.cancelOrder))) return;
        await busy(b, async () => {
          try {
            await api.cancelOrder(o.id);
            toast(t.cancelled);
          } catch (e) {
            fail(e);
          }
        });
        reload();
      });
      const agree = $('[data-agree]', root);
      agree?.addEventListener('click', async () => {
        await busy(agree, async () => {
          try {
            await api.agree(o.id, o.version);
            toast(t.agreed);
          } catch (e) {
            fail(e);
          }
        });
        reload();
      });
      const tell = $('[data-tell]', root);
      tell?.addEventListener('click', () =>
        busy(tell, async () => {
          try {
            if ((await pushOn()) === 'on') {
              tell.remove();
              toast(t.tellMeOn);
            } else toast(t.desk.alertsIs.denied, true);
          } catch (e) {
            fail(e);
          }
        }),
      );
      const stopProof = asks && mountPhoneProof(root, o, { second: asked, reload });
      if (!open) return;
      // Follow the order while the screen is open and visible.
      const poll = setInterval(async () => {
        // Someone typing a code or a number is not interrupted; the next look is soon enough.
        if (document.hidden || document.querySelector('dialog, [data-proof] :focus')) return;
        const next = await api.order(o.id).catch(() => null);
        if (next && next.version !== o.version) refresh();
      }, 15000);
      return () => {
        clearInterval(poll);
        if (stopProof) stopProof();
      };
    },
  };
}
